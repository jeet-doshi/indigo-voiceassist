// Turns a raw Bolna call record into the clean record the dashboard shows.
// Outcomes come from what the airline API actually returned, never from what the agent said.

const EXPECTED = new Set(['BOOKING_NOT_FOUND', 'OPTION_FULL', 'OPTION_NOT_FOUND']);
const ENDED_BADLY = new Set(['failed', 'error', 'busy', 'no-answer', 'canceled', 'balance-low', 'stopped']);
const TOOLS = new Set(['get_booking', 'get_alternative_flights', 'rebook_flight', 'refund_booking', 'transfer_call']);

export const maskPhone = (p) => (p ? `${'•'.repeat(6)}${String(p).slice(-4)}` : null);
const scrub = (t) => (t ? String(t).replace(/\+\d{8,15}/g, (m) => maskPhone(m)).replace(/Bearer\s+\S+/g, 'Bearer [hidden]') : t);

function parseLoose(data) {
  if (data && typeof data === 'object') return data;
  const s = String(data ?? '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start < 0 || end < start) return null;
  try { return JSON.parse(s.slice(start, end + 1)); } catch { return null; }
}

export function readToolCalls(logs) {
  const calls = [];
  for (const row of logs || []) {
    if (row.component !== 'function_call') continue;
    const body = parseLoose(row.data);
    const name = (row.tool_name || 'unknown').replace(/^custom_task_/, ''); // Bolna adds this prefix
    if (row.type === 'request') {
      calls.push({ tool: name, at: row.created_at, result: 'no response', latencyMs: null, response: null });
    } else {
      let call = calls.findLast((c) => c.response === null && (!row.tool_name || c.tool === name));
      if (!call) calls.push(call = { tool: name, at: row.created_at, latencyMs: null });
      call.response = body ?? {};
      const waited = Date.parse(row.created_at) - Date.parse(call.at);
      call.latencyMs = row.latency != null ? Math.round(row.latency * 1000) : waited > 0 ? waited : null;
      const code = typeof body?.error === 'string' ? body.error : null;
      call.error = code;
      if (code) call.result = EXPECTED.has(code) ? 'handled' : 'failure';
      else call.result = body || call.tool === 'transfer_call' ? 'ok' : 'unreadable';
    }
  }
  return calls.filter((c) => TOOLS.has(c.tool));
}

function extracted(data, name) {
  for (const group of Object.values(data || {})) {
    const hit = group && typeof group === 'object' ? group[name] : null;
    if (hit == null) continue;
    const value = typeof hit === 'object' ? hit.objective ?? hit.subjective : hit;
    if (value == null) return null;
    const s = String(Array.isArray(value) ? value[0] : value).trim();
    return s && !/^(none|null|n\/a)\.?$/i.test(s) ? s : null;
  }
  return null;
}

// Speech-to-text + first words from the LLM + first audio, for each turn.
export function turnLatencies(lat) {
  if (!lat) return [];
  const by = (part, pick) => new Map((lat[part]?.turns || []).map((t) => [t.turn, pick(t)]));
  const stt = by('transcriber', (t) => t.turn_latency?.at(-1)?.audio_to_text_latency);
  const tts = by('synthesizer', (t) => t.time_to_first_token);
  return (lat.llm?.turns || []).flatMap((t) => {
    if (t.time_to_first_token == null) return [];
    const parts = { stt: stt.get(t.turn) ?? null, llm: t.time_to_first_token, tts: tts.get(t.turn) ?? null };
    if (parts.stt == null || parts.tts == null) return [];
    return [{ turn: t.turn, ...parts, total: Math.round(parts.stt + parts.llm + parts.tts) }];
  });
}

export function analyzeCall(ex, logs) {
  const tools = readToolCalls(logs);
  const find = (tool, test) => tools.find((t) => t.tool === tool && t.result === 'ok' && test(t.response));
  const booking = find('get_booking', (r) => r.pnr)?.response;
  const rebook = find('rebook_flight', (r) => r.rebooked === true)?.response;
  const refund = find('refund_booking', (r) => r.refunded === true)?.response;
  const transferred = ex.termination_reason === 'call_transferred' || tools.some((t) => t.tool === 'transfer_call');
  const x = ex.extracted_data;
  const escalation = extracted(x, 'Escalation Reason');
  const callbackTime = extracted(x, 'Callback Time');

  const onPhone = Boolean(ex.telephony_data?.call_type) && ex.telephony_data.provider !== 'web-call';

  let outcome = 'in_progress';
  if (rebook && refund) outcome = 'rule_violation';
  else if (rebook) outcome = 'rebooked';
  else if (refund) outcome = 'refunded';
  else if (transferred) outcome = 'escalated';
  else if (ENDED_BADLY.has(ex.status)) outcome = 'failed';
  else if (callbackTime) outcome = 'callback';
  else if (ex.status === 'completed' && escalation && escalation !== 'none') outcome = 'escalated'; // asked for or needed a person, no live transfer
  else if (ex.status === 'completed') outcome = 'unresolved';

  return {
    id: ex.id,
    startedAt: ex.created_at ?? null,
    status: ex.status ?? 'unknown',
    endReason: ex.termination_reason ?? null,
    errorMessage: scrub(ex.error_message) || null,
    channel: onPhone ? 'phone' : 'web',
    phone: maskPhone(ex.telephony_data?.to_number || ex.user_number),
    durationSec: ex.conversation_duration ?? null,
    costCents: ex.total_cost ?? null,
    outcome,
    escalated: transferred || Boolean(escalation && escalation !== 'none'),
    transferred,
    escalationReason: escalation,
    passenger: booking ? { name: booking.passenger_name, pnr: booking.pnr, flight: booking.flight?.number, route: `${booking.flight?.from_city ?? booking.flight?.from} to ${booking.flight?.to_city ?? booking.flight?.to}`, date: booking.flight?.date ?? null, departure: booking.flight?.departure ?? null } : null,
    result: rebook ? { flight: rebook.new_flight, date: rebook.date, departure: rebook.departure, seat: rebook.seat }
      : refund ? { refundId: refund.refund_id, amount: refund.amount_inr } : null,
    language: extracted(x, 'Language'),
    sentiment: extracted(x, 'Sentiment'),
    complaint: scrub(extracted(x, 'Main Complaint')),
    brief: scrub(extracted(x, 'Handoff Brief')),
    summary: scrub(ex.summary) || null,
    callback: callbackTime ? { requestedTime: callbackTime, scheduledAt: (onPhone && ex.rescheduled_at) || null } : null, // Bolna also books web calls, but there is no number to ring
    transcript: scrub(ex.transcript) || null,
    tools: tools.map(({ tool, at, result, error, latencyMs, response }) => ({ tool, at, result, error: error ?? null, latencyMs, message: scrub(response?.message) ?? null })),
    hasRecording: Boolean(ex.telephony_data?.recording_url),
    logsAvailable: Array.isArray(logs),
    latency: turnLatencies(ex.latency_data),
  };
}

export function median(list) {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  const m = s.length >> 1;
  return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2);
}

const tally = (list) => list.reduce((o, k) => ({ ...o, [k]: (o[k] || 0) + 1 }), {});

export function summarize(calls) {
  const count = (f) => calls.filter(f).length;
  const turns = calls.flatMap((c) => c.latency);
  const totals = turns.map((t) => t.total);
  const durations = calls.map((c) => c.durationSec).filter((n) => n > 0);
  const costs = calls.map((c) => c.costCents).filter((n) => n > 0);
  const toolCalls = calls.flatMap((c) => c.tools);
  const successful = count((c) => ['rebooked', 'refunded'].includes(c.outcome));
  const finished = count((c) => c.outcome !== 'in_progress');
  const rate = (n) => (finished ? Math.round((n / finished) * 100) : null);
  return {
    total: calls.length,
    finished,
    successful,
    successRate: rate(successful),
    escalationRate: rate(count((c) => c.escalated && c.outcome !== 'in_progress')),
    rebooked: count((c) => c.outcome === 'rebooked'),
    refunded: count((c) => c.outcome === 'refunded'),
    escalated: count((c) => c.escalated),
    callbacks: count((c) => c.callback),
    failed: count((c) => c.outcome === 'failed'),
    violations: count((c) => c.outcome === 'rule_violation'),
    outcomes: tally(calls.map((c) => c.outcome)),
    languages: tally(calls.map((c) => c.language).filter(Boolean)),
    sentiments: tally(calls.map((c) => c.sentiment).filter(Boolean)),
    escalationReasons: tally(calls.map((c) => c.escalationReason).filter(Boolean)),
    duration: { average: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null, median: median(durations), longest: durations.length ? Math.max(...durations) : null, buckets: tally(durations.map((d) => (d < 60 ? 'under 1 min' : d < 120 ? '1 to 2 min' : d < 180 ? '2 to 3 min' : 'over 3 min'))) },
    latency: {
      turns: totals.length, median: median(totals), worst: totals.length ? Math.max(...totals) : null,
      stt: median(turns.map((t) => t.stt)), llm: median(turns.map((t) => t.llm)), tts: median(turns.map((t) => t.tts)),
    },
    api: {
      total: toolCalls.filter((t) => t.tool !== 'transfer_call').length,
      failures: toolCalls.filter((t) => ['failure', 'no response', 'unreadable'].includes(t.result)).length,
      handled: toolCalls.filter((t) => t.result === 'handled').length,
    },
    medianCostCents: costs.length ? median(costs.map((c) => c * 100)) / 100 : null,
  };
}
