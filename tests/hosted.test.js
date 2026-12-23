// The hosted version is on the public internet, so these check who can reach what.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

const { handle } = await import('../lib/app.js');
const server = createServer((req, res) => handle(req, res, { trusted: false, origin: 'https://app.test' }));
await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => server.close());
const base = `http://127.0.0.1:${server.address().port}`;
const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { Origin: 'https://app.test', ...headers }, body: JSON.stringify(body) });

test('Hosted: anyone can open the dashboard and call page', async () => {
  for (const path of ['/', '/call', '/api/dashboard?demo=1']) assert.equal((await fetch(base + path)).status, 200, path);
  assert.equal((await fetch(`${base}/login`)).status, 404);
});
test('Hosted: visitors cannot change settings', async () => {
  for (const path of ['/api/outbound', '/api/callbacks']) assert.equal((await post(path, { phone: '+910000000000', enabled: true, id: 'x' })).status, 403, path);
});
test('Hosted: other websites cannot start calls', async () => {
  assert.equal((await post('/api/call-session', {}, { Origin: 'https://evil.test' })).status, 403);
});
test('Hosted: web and phone calls stop at their daily limits', async () => {
  const saved = { ...process.env }; const realFetch = globalThis.fetch; const asked = [];
  Object.assign(process.env, { BOLNA_API_KEY: 'k', BOLNA_AGENT_ID: 'a', MAX_CALLS_PER_DAY: '2' });
  globalThis.fetch = async (url, o) => { if (String(url).startsWith(base)) return realFetch(url, o); asked.push(String(url)); return Response.json({ data: [{ id: '1' }, { id: '2' }], has_more: false }); };
  try { assert.equal((await post('/api/call-session', {})).status, 429); assert.equal((await post('/api/calls', { phone: '9876543210' })).status, 429);
    Object.assign(process.env, { MAX_CALLS_PER_DAY: '60', MAX_PHONE_CALLS_PER_DAY: '2' });
    assert.equal((await post('/api/calls', { phone: '9876543210' })).status, 429);
    assert.ok(!asked.some((u) => u.includes('web-call') || u.endsWith('/call'))); }
  finally { globalThis.fetch = realFetch; for (const k of ['BOLNA_API_KEY', 'BOLNA_AGENT_ID', 'MAX_CALLS_PER_DAY', 'MAX_PHONE_CALLS_PER_DAY']) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
});
test('Hosted: no route can rebook or refund, and private files are not served', async () => {
  for (const p of ['/api/rebook', '/api/refund']) assert.equal((await post(p, {})).status, 404);
  for (const p of ['/.env', '/lib/bolna.js', '/data/dashboard.json', '/agent/config.js']) assert.equal((await fetch(base + p)).status, 404);
});
test('Hosted: pages contain no secrets', async () => {
  for (const p of ['/', '/call', '/app.js']) {
    const text = await (await fetch(base + p)).text();
    for (const v of [process.env.BOLNA_API_KEY, process.env.MESA_API_KEY]) if (v) assert.ok(!text.includes(v), p);
  }
});
for (const trusted of [true, false]) test(`${trusted ? 'Local' : 'Hosted'}: phone calls go to +91 Indian mobiles only`, async () => {
  const local = createServer((req, res) => handle(req, res, { trusted, origin: 'https://app.test' }));
  await new Promise((r) => local.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${local.address().port}/api/calls`;
  const saved = { ...process.env }; const realFetch = globalThis.fetch; const rung = [];
  Object.assign(process.env, { BOLNA_API_KEY: 'k', BOLNA_AGENT_ID: 'a' });
  globalThis.fetch = async (u, o) => { if (String(u).startsWith('http://127')) return realFetch(u, o); if (!o.body) return Response.json({ data: [], has_more: false }); if (JSON.parse(o.body).recipient_phone_number.endsWith('0000')) return Response.json({ message: 'not verified' }, { status: 403 }); rung.push(JSON.parse(o.body).recipient_phone_number); return Response.json({ status: 'queued', execution_id: 'e' }); };
  const ring = async (phone) => (await realFetch(url, { method: 'POST', headers: { Origin: 'https://app.test' }, body: JSON.stringify({ phone }) })).status;
  try {
    for (const bad of ['', '12345', '+14155550123', '1234567890', '98765432101']) assert.equal(await ring(bad), 400, bad);
    for (const good of ['98765 43210', '+91 98765 43210', '09876543210']) assert.equal(await ring(good), 200, good);
    assert.equal(await ring('9876500000'), 400); // Bolna refuses unverified numbers: a clear message, not a crash
    assert.deepEqual(rung, Array(3).fill('+919876543210'));
  } finally { globalThis.fetch = realFetch; local.close(); for (const k of ['BOLNA_API_KEY', 'BOLNA_AGENT_ID']) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
});
