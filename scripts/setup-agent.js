// Creates the Bolna agent, or updates it if BOLNA_AGENT_ID is already set.
//   npm run setup-agent                              create or update
//   npm run check-agent                              build only, send nothing
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { bolna } from '../lib/bolna.js';
import { buildAgentPayload } from '../lib/agent-payload.js';
import { EXTRACTIONS } from '../agent/config.js';

const root = new URL('../', import.meta.url);
const envFile = new URL('.env', root);
const stateFile = new URL('data/agent-state.json', root);
const args = process.argv.slice(2);

const saveEnv = (key, value) => {
  const env = existsSync(envFile) ? readFileSync(envFile, 'utf8') : '';
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, 'm');
  writeFileSync(envFile, re.test(env) ? env.replace(re, () => line) : `${env.trimEnd()}\n${line}\n`);
};
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : {};
const saveState = () => { mkdirSync(new URL('data/', root), { recursive: true }); writeFileSync(stateFile, JSON.stringify(state, null, 2)); };

async function main() {
  const { MESA_API_KEY, MESA_BASE_URL, TRANSFER_PHONE_NUMBER, BOLNA_AGENT_ID } = process.env;
  const payload = buildAgentPayload({ mesaKey: MESA_API_KEY, mesaBaseUrl: MESA_BASE_URL, transferNumber: TRANSFER_PHONE_NUMBER });
  const tools = payload.agent_config.tasks[0].tools_config.api_tools.tools.map((t) => t.name);
  console.log(`Tools: ${tools.join(', ')}`);
  if (!TRANSFER_PHONE_NUMBER) console.warn('WARNING: TRANSFER_PHONE_NUMBER is empty, so there is no live transfer. The assignment requires it.');
  if (args.includes('--dry-run')) return console.log('Dry run only. Nothing was sent to Bolna.');

  let id = BOLNA_AGENT_ID;
  if (id) {
    await bolna(`/v2/agent/${id}`, { method: 'PUT', body: payload });
    console.log(`Updated agent ${id}`);
  } else {
    id = (await bolna('/v2/agent', { method: 'POST', body: payload })).agent_id;
    saveEnv('BOLNA_AGENT_ID', id);
    console.log(`Created agent ${id} (saved to .env)`);
  }

  if (state.agentId !== id) Object.assign(state, { agentId: id, extractions: [] });
  for (const extraction of EXTRACTIONS) {
    if (state.extractions.includes(extraction.name)) continue;
    await bolna('/dispositions/', { method: 'POST', body: { ...extraction, agent_id: id, category: 'Passenger Insights' } });
    state.extractions.push(extraction.name);
    saveState();
    console.log(`Added post-call question: ${extraction.name}`);
  }
}
main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exitCode = 1; });
