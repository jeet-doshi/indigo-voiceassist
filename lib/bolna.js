const BASE = 'https://api.bolna.ai';

export async function bolna(path, { method = 'GET', body } = {}) {
  const key = process.env.BOLNA_API_KEY;
  if (!key) throw new Error('BOLNA_API_KEY is missing from .env');
  const res = await fetch(BASE + path, {
    method,
    headers: { Authorization: `Bearer ${key}`, ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const raw = await res.text();
  let data;
  try { data = JSON.parse(raw); } catch { data = { message: raw.slice(0, 300) }; }
  if (!res.ok) {
    const err = new Error(`Bolna ${res.status}: ${typeof data.message === 'string' ? data.message : JSON.stringify(data)}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// Call recordings. The key is only ever sent to Bolna's own address.
export function bolnaFetch(url, range) {
  if (!String(url).startsWith(`${BASE}/`)) throw new Error('Unexpected recording address');
  return fetch(url, { headers: { Authorization: `Bearer ${process.env.BOLNA_API_KEY}`, ...(range && { Range: range }) }, signal: AbortSignal.timeout(50000) });
}
