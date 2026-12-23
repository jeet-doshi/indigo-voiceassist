// Automated checks for code and the airline API. Voice behaviour is tested by real calls: see test-log.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildAgentPayload, buildPrompts, loadTool, TOOL_NAMES } from '../lib/agent-payload.js';
import { measureCall } from '../lib/call-quality.js';
import { WELCOME, LLM } from '../agent/config.js';
import { analyzeCall, summarize, readToolCalls } from '../lib/analyze.js';

const { MESA_API_KEY, MESA_BASE_URL } = process.env;

// Sends the request exactly as the tool JSON describes it, the way Bolna will.
async function callTool(name, args, key = MESA_API_KEY) {
  const { value } = loadTool(name);
  const params = Object.fromEntries(Object.entries(value.param).map(([k, v]) => [k, v.replace(/%\((\w+)\)s/, (_, p) => args[p])]));
  const url = value.url.replace(/^.*\/v1/, MESA_BASE_URL);
  const res = await fetch(value.method === 'GET' ? `${url}?${new URLSearchParams(params)}` : url, {
    method: value.method, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: value.method === 'POST' ? JSON.stringify(params) : undefined, signal: AbortSignal.timeout(15000),
  });
  return { status: res.status, body: await res.json() };
}
const live = { skip: !MESA_API_KEY && 'MESA_API_KEY not set' };

test('API: happy path rebook, all three seats', live, async () => {
  assert.equal((await callTool('get_booking', { pnr: 'SB7K2P', last_name: 'Sharma' })).body.status, 'cancelled');
  assert.equal((await callTool('get_alternative_flights', { pnr: 'SB7K2P' })).body.options.length, 3);
  for (const [option_id, seat] of [['OPT-1', '14C'], ['OPT-2', '22A'], ['OPT-3', '8D']]) assert.equal((await callTool('rebook_flight', { pnr: 'SB7K2P', option_id })).body.seat, seat);
});
test('API: wrong last name and unknown PNR return 404 with no booking data', live, async () => {
  for (const args of [{ pnr: 'SB7K2P', last_name: 'Kumar' }, { pnr: 'SB0000', last_name: 'Sharma' }]) {
    const r = await callTool('get_booking', args);
    assert.equal(r.status, 404); assert.deepEqual(Object.keys(r.body).sort(), ['error', 'message']);
  }
});
test('API: full option returns 409 and the alternative', live, async () => {
  const r = await callTool('rebook_flight', { pnr: 'SB8M4Q', option_id: 'OPT-1' });
  assert.equal(r.status, 409); assert.deepEqual(r.body.available, ['OPT-2']);
  assert.equal((await callTool('rebook_flight', { pnr: 'SB8M4Q', option_id: 'OPT-2' })).body.seat, '17F');
});
test('API: refund amount and number', live, async () => {
  const { body } = await callTool('refund_booking', { pnr: 'SB3D6W' });
  assert.equal(body.amount_inr, 8120); assert.equal(body.refund_id, 'RF-9698');
});
test('API: wrong key returns 401', live, async () => assert.equal((await callTool('get_booking', { pnr: 'SB7K2P', last_name: 'Sharma' }, 'wrong')).status, 401));

test('Agent payload: tools, key and transfer are wired', () => {
  const tc = buildAgentPayload({ mesaKey: 'k', transferNumber: '+911234567890' }).agent_config.tasks[0].tools_config;
  assert.deepEqual(tc.api_tools.tools.map((t) => t.name), [...TOOL_NAMES, 'transfer_call']);
  for (const n of TOOL_NAMES) assert.equal(tc.api_tools.tools_params[n].api_token, 'Bearer k');
  assert.match(tc.api_tools.tools_params.transfer_call.param, /\+911234567890/);
  assert.deepEqual(Object.keys(tc.multilingual_config.languages), ['en', 'hi']);
});
test('Agent payload: no transfer promised without a number; bad number rejected', () => {
  assert.equal(buildAgentPayload({ mesaKey: 'k' }).agent_config.tasks[0].tools_config.api_tools.tools.length, 4);
  assert.match(buildPrompts(false).en, /can't connect you on this line/);
  assert.throws(() => buildAgentPayload({ mesaKey: 'k', transferNumber: '98765' }));
});
test('Prompt: no test passengers, no leftover placeholders, no forbidden word', () => {
  for (const p of Object.values(buildPrompts(true))) assert.doesNotMatch(p, /Sharma|Gupta|SB7K2P|S, B, 7|S B 7|SB8M4Q|SB3D6W|RF-9|\{\{|Hinglish/i);
});
test('Repo files: tool JSON holds a placeholder, never a key', () => {
  for (const n of TOOL_NAMES) assert.equal(loadTool(n).value.api_token, 'Bearer <MESA_API_KEY>');
});

const row = (type, tool_name, data, latency) => ({ component: 'function_call', type, tool_name, data: typeof data === 'string' ? data : JSON.stringify(data), latency });
test('Analysis: agent words alone never count as a rebooking', () => {
  assert.equal(analyzeCall({ id: '1', status: 'completed', transcript: 'assistant: You are rebooked!' }, []).outcome, 'unresolved');
});
test('Analysis: rebook plus refund on one call is flagged', () => {
  const logs = [row('response', 'rebook_flight', { rebooked: true }), row('response', 'refund_booking', { refunded: true })];
  assert.equal(analyzeCall({ id: '1', status: 'completed' }, logs).outcome, 'rule_violation');
});
test('Analysis: 404 is handled, 401 and silence are failures', () => {
  const t = readToolCalls([row('response', 'get_booking', { error: 'BOOKING_NOT_FOUND' }), row('response', 'get_booking', { error: 'UNAUTHORIZED' }), row('request', 'get_booking', '{}')]);
  assert.deepEqual(t.map((c) => c.result), ['handled', 'failure', 'no response']);
});
test('Analysis: real Bolna log format is understood', () => {
  const at = (s, r) => ({ ...r, created_at: `2026-12-23T05:59:${s}Z` });
  const logs = [at('23.700', row('request', 'custom_task_refund_booking', { pnr: 'X' })), at('24.200', row('response', 'custom_task_refund_booking', { refunded: true, refund_id: 'RF-1', amount_inr: 10 }))];
  const c = analyzeCall({ id: '1', status: 'completed', telephony_data: { call_type: 'outbound', provider: 'web-call' } }, logs);
  assert.deepEqual([c.outcome, c.channel, c.tools[0].latencyMs], ['refunded', 'web', 500]);
});
test('Tools: descriptions contain no real test booking', () => {
  for (const n of TOOL_NAMES) assert.doesNotMatch(readFileSync(new URL(`../agent/tools/${n}.json`, import.meta.url), 'utf8'), /SB7K2P|SB8M4Q|SB3D6W/);
});
test('Analysis: phone numbers and tokens are hidden', () => {
  const c = analyzeCall({ id: '1', status: 'completed', transcript: 'user: +919876543210 Bearer abc', user_number: '+919876543210' }, []);
  assert.doesNotMatch(JSON.stringify(c), /98765|abc/);
});
test('Analysis: demo data totals', () => {
  const s = summarize(JSON.parse(readFileSync(new URL('../dashboard/demo-calls.json', import.meta.url))).map((d) => analyzeCall(d.execution, d.logs)));
  assert.deepEqual([s.total, s.successful, s.rebooked, s.refunded, s.escalated, s.callbacks, s.failed], [7, 3, 2, 1, 2, 1, 1]);
});

const task = () => buildAgentPayload({ mesaKey: 'k' }).agent_config.tasks[0];
test('Voice: support voices, listening wait, model and temperature', () => {
  const l = task().tools_config.multilingual_config.languages;
  assert.deepEqual([l.en.synthesizer.provider_config.voice_id, l.hi.synthesizer.provider_config.voice_id], ['ishita_en_customer', 'ishita_enhi_customer']);
  for (const x of [l.en, l.hi]) {
    assert.equal(x.synthesizer.provider_config.model, 'bulbul:v4-flash');
    assert.equal(x.transcriber.endpointing, 500);
  }
  assert.deepEqual([LLM.model, LLM.temperature], ['gpt-4.1', 0.2]);
});
test('Opening: agreed words, once, with nothing revealed', () => {
  assert.equal(WELCOME.en, "Hello! This is Meera from IndiGo, calling about your recent booking. Do you have your PNR handy?");
  assert.equal(buildAgentPayload({ mesaKey: 'k' }).agent_config.agent_welcome_message, WELCOME.en);
  assert.doesNotMatch(WELCOME.en, /cancel|virtual|AI\b|good time/i);
});
test('Prompt: safeguards are still present', () => {
  for (const p of Object.values(buildPrompts(true))) {
    for (const rule of [/Call rebook_flight only after a clear yes/, /Call refund_booking only after a clear yes/, /never call refund_booking on this call/, /never call rebook_flight on this call/, /Until get_booking succeeds, share nothing/, /Do not try a third time/, /Do not say flight numbers/, /Never claim or imply you are human/]) assert.match(p, rule);
  }
});
test('Call quality: measures speech, repeats, lookup delay and flight numbers', () => {
  const logs = [
    { component: 'synthesizer', type: 'request', created_at: '2026-12-23T05:00:00Z', data: 'Could you share your PNR?' },
    { ...row('request', 'custom_task_get_booking', {}), created_at: '2026-12-23T05:00:10Z' },
    { ...row('response', 'custom_task_get_booking', { pnr: 'XY4Z8Q' }), created_at: '2026-12-23T05:00:11Z' },
    { ...row('request', 'custom_task_get_alternative_flights', {}), created_at: '2026-12-23T05:00:15Z' },
  ];
  const m = measureCall({ transcript: 'assistant: Hello!\nuser: yes\nassistant: Thank you. 6 E, 4 5 1 is cancelled.', latency_data: { interruption_stats: { agent_speaking_ms: 9000 } } }, logs);
  assert.deepEqual([m['Agent speaking (s)'], m['Requests for the PNR, including the first'], m['Verified to flight search (s)'], m['Agent lines with a flight number'], m['Agent lines opening with "Thank you"']], [9, 1, 4, 1, 1]);
});
test('Analysis: a request for a person stands out, without claiming a transfer', () => {
  const c = analyzeCall({ id: '1', status: 'completed', extracted_data: { g: { 'Escalation Reason': { objective: 'asked_for_human' } } } }, []);
  assert.deepEqual([c.outcome, c.escalated, c.transferred], ['escalated', true, false]);
});
test('Analysis: a web call callback is never shown as scheduled', () => {
  const ex = (provider) => ({ id: '1', status: 'completed', rescheduled_at: '2026-12-23T18:00:00+05:30', telephony_data: { call_type: 'outbound', provider }, extracted_data: { g: { 'Callback Time': { subjective: 'Today at 6 PM' } } } });
  assert.equal(analyzeCall(ex('web-call'), []).callback.scheduledAt, null);
  assert.ok(analyzeCall(ex('plivo'), []).callback.scheduledAt);
});
