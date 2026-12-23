// Things only the dashboard knows: the outbound switch and handled callbacks.
// Saved in a small file on this computer. Vercel has no lasting disk, so there the values come from settings and cannot be changed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const canSave = !process.env.VERCEL;
const dir = new URL('../data/', import.meta.url);
const file = new URL('dashboard.json', dir);
const state = { outboundEnabled: process.env.OUTBOUND_ENABLED !== 'false', handledCallbacks: {} };
if (canSave && existsSync(file)) Object.assign(state, JSON.parse(readFileSync(file, 'utf8')));

export const getState = () => ({ ...state, canSave });
export function updateState(change) {
  if (!canSave) throw new Error('This can only be changed from the local dashboard');
  Object.assign(state, change);
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify(state, null, 2));
}
