// All pages and API routes, shared by the local server (scripts/local-server.js) and Vercel (api/index.js).
// It keeps the API keys; the browser never sees them.
// It has no route that can rebook or refund: only the voice agent can, after the passenger says yes.
import { existsSync, readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { bolna, bolnaFetch } from './bolna.js';
import { analyzeCall, summarize } from './analyze.js';
import { getState, updateState } from './store.js';

const root = new URL('../', import.meta.url);
const FILES = {
  '/': ['dashboard/index.html', 'text/html'],
  '/app.js': ['dashboard/app.js', 'text/javascript'],
  '/styles.css': ['dashboard/styles.css', 'text/css'],
  '/call': ['web-call/index.html', 'text/html'],
};
const FINAL = new Set(['completed', 'no-answer', 'busy', 'failed', 'canceled', 'stopped', 'error', 'balance-low']);
const LIVE_TTL = 8000;
const DAY = 86400000;
const logCache = new Map();
let live = { at: 0, promise: null };

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const connected = () => Boolean(process.env.BOLNA_API_KEY && process.env.BOLNA_AGENT_ID);
const validId = (id) => typeof id === 'string' && /^[\w-]{1,64}$/.test(id);

async function listExecutions(days) {
  const to = new Date(Date.now() + 60000);
  const from = new Date(Date.now() - days * DAY);
  const list = [];
  for (let page = 1; page <= 10; page++) {
    const q = new URLSearchParams({ page_number: page, page_size: 50, from: from.toISOString(), to: to.toISOString() });
    const res = await bolna(`/v2/agent/${process.env.BOLNA_AGENT_ID}/executions?${q}`);
    list.push(...(res.data || []));
    if (!res.has_more) break;
  }
  return list;
}
async function fetchLogs(ex) {
  if (logCache.has(ex.id)) return logCache.get(ex.id);
  try {
    const { data } = await bolna(`/executions/${ex.id}/log`);
    // Bolna finishes writing logs just after a call ends, so only cache settled calls.
    if (FINAL.has(ex.status) && Date.now() - Date.parse(ex.updated_at || 0) > 120000) logCache.set(ex.id, data);
    return data;
  } catch { return null; }
}
async function loadLive() {
  const list = (await listExecutions(6.9)).filter((ex) => ex.status !== 'scheduled'); // future callbacks have not happened yet
  const calls = [];
  for (let i = 0; i < list.length; i += 6) {
    calls.push(...await Promise.all(list.slice(i, i + 6).map(async (ex) => analyzeCall(ex, await fetchLogs(ex)))));
  }
  return calls.sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
}
function liveCalls() {
  if (!live.promise || Date.now() - live.at > LIVE_TTL) {
    live = { at: Date.now(), promise: loadLive() };
    live.promise.catch(() => { live.at = 0; });
  }
  return live.promise;
}
const demoCalls = () => JSON.parse(readFileSync(new URL('dashboard/demo-calls.json', root), 'utf8')).map(({ execution, logs }) => analyzeCall(execution, logs));

// Only calls made by our own agent may be opened by id.
async function ownExecution(id) {
  if (!validId(id)) throw new HttpError(400, 'Unknown call');
  const ex = await bolna(`/executions/${id}`).catch(() => null);
  if (!ex || ex.agent_id !== process.env.BOLNA_AGENT_ID) throw new HttpError(404, 'Call not found');
  return ex;
}

async function airlineHealth() {
  const started = Date.now();
  try {
    // A made-up reference: a healthy API answers "not found". No passenger data is read.
    const res = await fetch(`${process.env.MESA_BASE_URL}/airline/bookings?pnr=HEALTH&last_name=Check`, {
      headers: { Authorization: `Bearer ${process.env.MESA_API_KEY}` }, signal: AbortSignal.timeout(8000),
    });
    const { error } = await res.json();
    return { ok: res.status === 404 && error === 'BOOKING_NOT_FOUND', detail: error, ms: Date.now() - started };
  } catch (e) { return { ok: false, detail: e.name === 'TimeoutError' ? 'No answer in 8 seconds' : 'Cannot reach the API', ms: Date.now() - started }; }
}

// Settings read back from Bolna, without tokens, so the dashboard shows what is really live.
async function agentInfo() {
  const agent = await bolna(`/v2/agent/${process.env.BOLNA_AGENT_ID}`);
  const task = (agent.agent_config ?? agent).tasks[0];
  const { llm_agent, multilingual_config, api_tools } = task.tools_config;
  const tools = api_tools.tools.map((t) => t.name);
  return {
    id: process.env.BOLNA_AGENT_ID,
    model: llm_agent.llm_config.model, temperature: llm_agent.llm_config.temperature,
    languages: Object.entries(multilingual_config.languages).map(([code, l]) => ({
      code, voice: l.synthesizer.provider_config.voice_id, voiceModel: l.synthesizer.provider_config.model, endpointing: l.transcriber.endpointing,
    })),
    tools, liveTransfer: tools.includes('transfer_call'), autoCallback: Boolean(task.task_config.auto_reschedule),
  };
}

// Anyone with the link can view the dashboard and start a web call.
// "localOnly" routes change settings, so they are refused when hosted.
const isPhone = (ex) => ex.telephony_data?.provider !== 'web-call';
async function checkLimit({ phone = false } = {}) {
  const today = await listExecutions(1);
  const over = today.length >= (Number(process.env.MAX_CALLS_PER_DAY) || 60)
    || (phone && today.filter(isPhone).length >= (Number(process.env.MAX_PHONE_CALLS_PER_DAY) || 10));
  if (over) throw new HttpError(429, 'Today\'s test call limit has been reached.');
}
const routes = {
  // Starts one browser call. Stops at a daily limit so credit cannot be drained.
  'POST /api/call-session': { run: async () => {
    if (!connected()) throw new HttpError(503, 'The voice agent is not connected yet.');
    await checkLimit();
    return bolna('/web-call/session', { method: 'POST', body: { agent_id: process.env.BOLNA_AGENT_ID } });
  } },
  // Lets the call page show how the call ended. Returns the outcome only, no passenger details.
  'POST /api/call-result': { run: async ({ body }) => {
    const ex = await ownExecution(body.id);
    const { outcome } = analyzeCall(ex, await fetchLogs(ex));
    return { outcome };
  } },
  'GET /api/dashboard': { run: async ({ url, trusted }) => {
    const demo = url.searchParams.get('demo') === '1';
    const state = getState();
    let calls = [];
    let error = null;
    if (demo) calls = demoCalls();
    else if (connected()) { try { calls = await liveCalls(); } catch (e) { error = e.message; } }
    return {
      source: demo ? 'demo' : 'live', connected: connected(), error, updatedAt: new Date().toISOString(),
      outboundEnabled: trusted && state.outboundEnabled, canSave: state.canSave, hosted: !trusted,
      calls: calls.map((c) => (c.callback ? { ...c, callback: { ...c.callback, handled: Boolean(state.handledCallbacks[c.id]) } } : c)),
      stats: summarize(calls),
    };
  } },
  'GET /api/health': { run: async () => ({ airline: await airlineHealth(), voice: { ok: connected() } }) },
  'GET /api/agent': { run: async () => { if (!connected()) throw new HttpError(503, 'Bolna is not connected yet.'); return agentInfo(); } },
  'GET /api/recording': { run: async ({ url, req, res }) => {
    const ex = await ownExecution(url.searchParams.get('id'));
    if (!ex.telephony_data?.recording_url) throw new HttpError(404, 'No recording for this call');
    const audio = await bolnaFetch(ex.telephony_data.recording_url, req.headers.range);
    if (!audio.ok) throw new HttpError(502, 'The recording could not be loaded');
    const headers = { 'Cache-Control': 'private, max-age=600' };
    for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) if (audio.headers.get(h)) headers[h] = audio.headers.get(h);
    res.writeHead(audio.status, headers);
    Readable.fromWeb(audio.body).on('error', () => res.destroy()).pipe(res);
  } },
  'POST /api/outbound': { localOnly: true, run: async ({ body }) => {
    if (typeof body.enabled !== 'boolean') throw new HttpError(400, 'enabled must be true or false');
    updateState({ outboundEnabled: body.enabled });
    return { enabled: body.enabled };
  } },
  'POST /api/callbacks': { localOnly: true, run: async ({ body }) => {
    if (!validId(body.id)) throw new HttpError(400, 'Unknown callback');
    const handledCallbacks = { ...getState().handledCallbacks };
    if (body.handled) handledCallbacks[body.id] = new Date().toISOString(); else delete handledCallbacks[body.id];
    updateState({ handledCallbacks });
    return { ok: true };
  } },
  // Rings one Indian mobile. Hosted visitors share a small daily limit; locally the owner's switch decides.
  'POST /api/calls': { run: async ({ body, trusted }) => {
    if (!connected()) throw new HttpError(400, 'Bolna is not connected yet. Run the setup step first.');
    if (trusted && !getState().outboundEnabled) throw new HttpError(400, 'Outbound calling is switched off.');
    const digits = String(body.phone || '').replace(/[\s()-]/g, '').replace(/^(\+91|0)/, '');
    if (!/^[6-9]\d{9}$/.test(digits)) throw new HttpError(400, 'Enter a 10-digit Indian mobile number, for example 98765 43210.');
    const number = `+91${digits}`; // India only
    if (!trusted) await checkLimit({ phone: true });
    const made = await bolna('/call', { method: 'POST', body: { agent_id: process.env.BOLNA_AGENT_ID, recipient_phone_number: number } }).catch((e) => {
      console.error(e.message.replace(/\d{6,}/g, '[number]'));
      if (e.status >= 400 && e.status < 500) throw new HttpError(400, 'This number could not be called. Our trial phone line only rings numbers verified with it. Please use option 2, the browser call.');
      throw e;
    });
    live.at = 0;
    return { status: made.status, id: made.execution_id };
  } },
};

async function readJson(req) {
  let raw = '';
  if (req.body !== undefined) raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body); // Vercel may parse it first
  else for await (const chunk of req) { raw += chunk; if (raw.length > 10000) throw new HttpError(400, 'Request too large'); }
  try { return JSON.parse(raw || '{}') ?? {}; } catch { throw new HttpError(400, 'Invalid JSON'); }
}

// trusted is true only for the local server, which nobody else can reach.
export async function handle(req, res, { trusted = false, origin }) {
  const send = (code, body, type = 'application/json') => {
    res.writeHead(code, {
      'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex',
    });
    res.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  try {
    if (req.method === 'POST' && req.headers.origin !== origin) return send(403, { error: 'Wrong origin' });
    const url = new URL(req.url, origin);
    const route = routes[`${req.method} ${url.pathname}`];
    if (route) {
      if (route.localOnly && !trusted) return send(403, { error: 'This only works on the local dashboard.' });
      const result = await route.run({ body: req.method === 'POST' ? await readJson(req) : null, url, req, res, trusted });
      if (!res.headersSent) send(200, result);
      return;
    }
    const file = req.method === 'GET' && FILES[url.pathname];
    if (file && existsSync(new URL(file[0], root))) return send(200, readFileSync(new URL(file[0], root)), file[1]);
    send(404, { error: 'Not found' });
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e.message);
    if (!res.headersSent) send(e instanceof HttpError ? e.status : 502, { error: e instanceof HttpError || trusted ? e.message : 'The voice service did not answer. Please try again.' });
  }
}
