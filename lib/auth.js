// Sign-in for the hosted dashboard and the access code for the public call page.
import { createHmac, timingSafeEqual } from 'node:crypto';

const DAY = 86400000;
const hash = (text, key = 'compare') => createHmac('sha256', key).update(String(text)).digest();
export const same = (a, b) => Boolean(b) && timingSafeEqual(hash(a), hash(b));

const sign = (expires) => hash(`dashboard:${expires}`, process.env.DASHBOARD_PASSWORD).toString('hex');
export function sessionCookie() {
  const expires = Date.now() + DAY;
  return `va_session=${expires}.${sign(expires)}; Path=/; Max-Age=${DAY / 1000}; HttpOnly; Secure; SameSite=Strict`;
}
export function signedIn(req) {
  if (!process.env.DASHBOARD_PASSWORD) return false; // no password set means nobody gets in
  const [expires, mac] = (/(?:^|;\s*)va_session=([^;]+)/.exec(req.headers.cookie || '')?.[1] ?? '').split('.');
  return Number(expires) > Date.now() && same(mac, sign(expires));
}
