// Local dashboard server. It keeps the API keys; the browser never sees them.
// It has no route that can rebook or refund: only the voice agent can, after the passenger says yes.
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { bolna } from './lib/bolna.js';
import { analyzeCall, summarize } from './lib/analyze.js';
import { getState, updateState } from './lib/store.js';

const PORT = Number(process.env.PORT) || 3000;
const here = (p) => new URL(p, import.meta.url);
const FILES = {
  '/': ['dashboard/index.html', 'text/html'],
  '/app.js': ['dashboard/app.js', 'text/javascript'],
  '/styles.css': ['dashboard/styles.css', 'text/css'],
  '/call': ['docs/index.html', 'text/html'],
  '/call-config.js': ['docs/call-config.js', 'text/javascript'],
};
const FINAL = new Set(['completed', 'no-answer', 'busy', 'failed', 'canceled', 'stopped', 'error', 'balance-low']);
const LIVE_TTL = 8000;
const logCache = new Map();
let live = { at: 0, promise: null };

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
  const agent = process.env.BOLNA_AGENT_ID;
  const to = new Date(Date.now() + 60000);
  const from = new Date(to - 6.9 * 86400000);
  const list = [];
  for (let page = 1; page <= 10; page++) {
    const q = new URLSearchParams({ page_number: page, page_size: 50, from: from.toISOString(), to: to.toISOString() });
    const res = await bolna(`/v2/agent/${agent}/executions?${q}`);
    list.push(...(res.data || []));
    if (!res.has_more) break;
  }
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

const demoCalls = () => JSON.parse(readFileSync(here('dashboard/demo-calls.json'), 'utf8')).map(({ execution, logs }) => analyzeCall(execution, logs));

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

const connected = () => Boolean(process.env.BOLNA_API_KEY && process.env.BOLNA_AGENT_ID);
class BadRequest extends Error {}

const routes = {
  'GET /api/dashboard': async (_, url) => {
    const demo = url.searchParams.get('demo') === '1';
    const state = getState();
    let calls = [];
    let error = null;
    if (demo) calls = demoCalls();
    else if (connected()) { try { calls = await liveCalls(); } catch (e) { error = e.message; } }
    return {
      source: demo ? 'demo' : 'live', connected: connected(), error, updatedAt: new Date().toISOString(),
      outboundEnabled: state.outboundEnabled, webCallReady: existsSync(here('docs/call-config.js')),
      calls: calls.map((c) => (c.callback ? { ...c, callback: { ...c.callback, handled: Boolean(state.handledCallbacks[c.id]) } } : c)),
      stats: summarize(calls),
    };
  },
  'GET /api/health': async () => ({ airline: await airlineHealth(), voice: { ok: connected() } }),
  'POST /api/outbound': async ({ enabled }) => {
    if (typeof enabled !== 'boolean') throw new BadRequest('enabled must be true or false');
    updateState({ outboundEnabled: enabled });
    return { enabled };
  },
  'POST /api/callbacks': async ({ id, handled }) => {
    if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id)) throw new BadRequest('Unknown callback');
    const handledCallbacks = { ...getState().handledCallbacks };
    if (handled) handledCallbacks[id] = new Date().toISOString(); else delete handledCallbacks[id];
    updateState({ handledCallbacks });
    return { ok: true };
  },
  'POST /api/calls': async ({ phone }) => {
    if (!connected()) throw new BadRequest('Bolna is not connected yet. Run the setup step first.');
    if (!getState().outboundEnabled) throw new BadRequest('Outbound calling is switched off.');
    const number = String(phone || '').replace(/[\s()-]/g, '');
    if (!/^\+[1-9]\d{7,14}$/.test(number)) throw new BadRequest('Enter the number with its country code, for example +91 98765 43210.');
    const res = await bolna('/call', { method: 'POST', body: { agent_id: process.env.BOLNA_AGENT_ID, recipient_phone_number: number } });
    live.at = 0;
    return { status: res.status, id: res.execution_id };
  },
};

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 10000) throw new BadRequest('Request too large'); }
  try { return JSON.parse(raw || '{}') ?? {}; } catch { throw new BadRequest('Invalid JSON'); }
}

export const server = createServer(async (req, res) => {
  const send = (code, body, type = 'application/json') => {
    res.writeHead(code, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  try {
    // Only this computer may use the server, and only from its own page.
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) return send(403, { error: 'Local access only' });
    if (req.method === 'POST' && req.headers.origin !== `http://${req.headers.host}`) return send(403, { error: 'Wrong origin' });
    const url = new URL(req.url, `http://${req.headers.host}`);
    const route = routes[`${req.method} ${url.pathname}`];
    if (route) return send(200, await route(req.method === 'POST' ? await readJson(req) : null, url));
    const file = req.method === 'GET' && FILES[url.pathname];
    if (file && existsSync(here(file[0]))) return send(200, readFileSync(here(file[0])), file[1]);
    send(404, { error: 'Not found' });
  } catch (e) {
    if (!(e instanceof BadRequest)) console.error(e.message);
    send(e instanceof BadRequest ? 400 : 502, { error: e.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Indigo VoiceAssist dashboard: http://localhost:${PORT}`);
  if (!connected()) console.log('Bolna is not connected yet. Live data will appear after: npm run setup-agent');
});
