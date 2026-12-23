// The hosted version is on the public internet, so these check who can reach what.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

Object.assign(process.env, { DASHBOARD_PASSWORD: 'test-password', CALL_ACCESS_CODE: 'testcode' });
const { handle } = await import('../lib/app.js');
const server = createServer((req, res) => handle(req, res, { trusted: false, origin: 'https://app.test' }));
await new Promise((r) => server.listen(0, '127.0.0.1', r));
test.after(() => server.close());
const base = `http://127.0.0.1:${server.address().port}`;
const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { Origin: 'https://app.test', ...headers }, body: JSON.stringify(body) });

test('Hosted: dashboard data, recordings and calling need a sign-in', async () => {
  for (const path of ['/api/dashboard', '/api/dashboard?demo=1', '/api/health', '/api/agent', '/api/recording?id=x']) assert.equal((await fetch(base + path)).status, 401, path);
  for (const path of ['/api/calls', '/api/outbound', '/api/callbacks']) assert.equal((await post(path, {})).status, 401, path);
});
test('Hosted: wrong password is refused, right one opens the dashboard', async () => {
  assert.equal((await post('/api/login', { password: 'wrong' })).status, 401);
  assert.equal((await post('/api/login', {})).status, 401);
  const res = await post('/api/login', { password: 'test-password' });
  const cookie = res.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly; Secure; SameSite=Strict/);
  assert.equal((await fetch(`${base}/api/dashboard?demo=1`, { headers: { Cookie: cookie.split(';')[0] } })).status, 200);
});
test('Hosted: forged or expired sign-in cookies are refused', async () => {
  for (const c of [`${Date.now() + 1e6}.abc`, '1.abc', 'x', '']) assert.equal((await fetch(`${base}/api/dashboard`, { headers: { Cookie: `va_session=${c}` } })).status, 401);
});
test('Hosted: calls need the access code and the right website', async () => {
  for (const code of ['wrong', '', undefined, null, { a: 1 }]) assert.equal((await post('/api/call-session', { code })).status, 401);
  assert.equal((await post('/api/call-session', { code: 'testcode' }, { Origin: 'https://evil.test' })).status, 403);
  assert.equal((await post('/api/call-result', { code: 'wrong', id: 'x' })).status, 401);
});
test('Hosted: no route can rebook or refund, and private files are not served', async () => {
  for (const p of ['/api/rebook', '/api/refund']) assert.equal((await post(p, {})).status, 404);
  for (const p of ['/.env', '/lib/bolna.js', '/data/dashboard.json', '/agent/config.js']) assert.equal((await fetch(base + p)).status, 404);
});
test('Hosted: pages contain no secrets', async () => {
  for (const p of ['/', '/login', '/call', '/app.js']) {
    const text = await (await fetch(base + p)).text();
    for (const v of [process.env.BOLNA_API_KEY, process.env.MESA_API_KEY, 'test-password', 'testcode']) if (v) assert.ok(!text.includes(v), p);
  }
});
test('Hosted: with no password or code set, nobody gets in', async () => {
  const { DASHBOARD_PASSWORD, CALL_ACCESS_CODE } = process.env;
  delete process.env.DASHBOARD_PASSWORD; delete process.env.CALL_ACCESS_CODE;
  assert.equal((await post('/api/login', { password: '' })).status, 401);
  assert.equal((await post('/api/login', { password: 'undefined' })).status, 401);
  assert.equal((await post('/api/call-session', { code: '' })).status, 503);
  Object.assign(process.env, { DASHBOARD_PASSWORD, CALL_ACCESS_CODE });
});
