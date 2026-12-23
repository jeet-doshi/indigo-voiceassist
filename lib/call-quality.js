// Measures how a call went, from Bolna's own record and logs. It cannot judge how the voice sounds.
import { readToolCalls } from './analyze.js';

const secs = (ms) => (ms == null ? null : Math.round(ms / 100) / 10);

export function measureCall(ex, logs) {
  const tools = readToolCalls(logs);
  const talk = ex.latency_data?.interruption_stats ?? {};
  const lines = String(ex.transcript ?? '').split(/\n(?=(?:assistant|user):)/).map((l) => l.trim());
  const agent = lines.filter((l) => l.startsWith('assistant:')).map((l) => l.slice(10).trim());
  const verified = tools.find((t) => t.tool === 'get_booking' && t.result === 'ok');
  const verifiedAt = verified ? Date.parse(verified.at) + (verified.latencyMs ?? 0) : null;
  const lookup = tools.find((t) => t.tool === 'get_alternative_flights');

  // What the agent wrote before the first booking lookup that mentions the PNR. The first is the normal request.
  const firstLookup = tools.find((t) => t.tool === 'get_booking')?.at;
  const written = (logs ?? []).filter((r) => r.component === 'synthesizer' && r.type === 'request' && (!firstLookup || r.created_at < firstLookup));
  const asks = written.filter((r) => /PNR|booking reference|what comes after|and the rest/i.test(String(r.data))).length;

  return {
    'Tools, in order': tools.map((t) => `${t.tool} ${t.result}`).join(', ') || 'none',
    'PNR sent to the airline system': verified?.response?.pnr ?? 'not verified',
    'Requests for the PNR, including the first': asks + (/PNR|booking reference/i.test(agent[0] ?? '') ? 1 : 0),
    'Agent speaking (s)': secs(talk.agent_speaking_ms),
    'Passenger speaking (s)': secs(talk.user_speaking_ms),
    'Longest agent speech (s)': secs(talk.longest_agent_monologue_ms),
    'Passenger interrupted agent': talk.user_interrupted_agent_count ?? null,
    'Agent interrupted passenger (Bolna count)': talk.agent_interrupted_user_count ?? null,
    'Verified to flight search (s)': verifiedAt && lookup ? secs(Date.parse(lookup.at) - verifiedAt) : null,
    'Agent lines with a flight number': agent.filter((l) => /6\s*E[\s,]*\d/i.test(l)).length,
    'Agent lines opening with "Thank you"': agent.filter((l) => /^thank you/i.test(l)).length,
    'Silence before a pause ends the turn (ms)': ex.usage_breakdown?.endpointing ?? null,
    'Voice': [ex.usage_breakdown?.synthesizer_model, ex.usage_breakdown?.voice_id].filter(Boolean).join(' ') || null,
  };
}
