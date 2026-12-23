// Small JSON file for things only the dashboard knows: the outbound switch and handled callbacks.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../data/', import.meta.url);
const file = new URL('dashboard.json', dir);
const defaults = { outboundEnabled: true, handledCallbacks: {} };
const state = existsSync(file) ? { ...defaults, ...JSON.parse(readFileSync(file, 'utf8')) } : defaults;

export const getState = () => state;
export function updateState(change) {
  Object.assign(state, change);
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify(state, null, 2));
}
