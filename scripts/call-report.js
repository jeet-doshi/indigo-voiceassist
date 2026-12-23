// Compares calls side by side. Usage: npm run call-report            (latest call against the first)
//                                     npm run call-report -- <id> <id>
import { bolna } from '../lib/bolna.js';
import { measureCall } from '../lib/call-quality.js';

const BASELINE = 'fd07c486-9613-47ae-b7d4-e345a65e598e'; // first live call, 23 Dec 2026
let ids = process.argv.slice(2);
if (!ids.length) {
  const day = 86400000;
  const iso = (t) => new Date(t).toISOString();
  const page = await bolna(`/v2/agent/${process.env.BOLNA_AGENT_ID}/executions?page_number=1&page_size=20&from=${iso(Date.now() - 6 * day)}&to=${iso(Date.now() + day / 2)}`);
  const latest = (page.data ?? []).filter((c) => c.status === 'completed').sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  ids = [...new Set([BASELINE, latest?.id].filter(Boolean))];
}
const reports = await Promise.all(ids.map(async (id) => measureCall(await bolna(`/executions/${id}`), (await bolna(`/executions/${id}/log`)).data)));
ids.forEach((id, i) => console.log(`Call ${i + 1}: ${id}`));
for (const key of Object.keys(reports[0])) console.log(`${key}: ${reports.map((r) => r[key] ?? 'not available').join('  |  ')}`);
