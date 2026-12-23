// Automated checks for code and the airline API. Voice behaviour is tested by real calls: see test-log.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildAgentPayload, buildPrompts, loadTool, TOOL_NAMES } from '../lib/agent-payload.js';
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
  for (const p of Object.values(buildPrompts(true))) assert.doesNotMatch(p, /Sharma|Gupta|SB8M4Q|SB3D6W|RF-9|\{\{|Hinglish/i);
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
test('Analysis: phone numbers and tokens are hidden', () => {
  const c = analyzeCall({ id: '1', status: 'completed', transcript: 'user: +919876543210 Bearer abc', user_number: '+919876543210' }, []);
  assert.doesNotMatch(JSON.stringify(c), /98765|abc/);
});
test('Analysis: demo data totals', () => {
  const s = summarize(JSON.parse(readFileSync(new URL('../dashboard/demo-calls.json', import.meta.url))).map((d) => analyzeCall(d.execution, d.logs)));
  assert.deepEqual([s.total, s.successful, s.rebooked, s.refunded, s.escalated, s.callbacks, s.failed], [7, 3, 2, 1, 2, 1, 1]);
});
