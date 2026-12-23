const $ = (id) => document.getElementById(id);
// Builds elements with text only, so nothing a passenger says can run as code.
function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k != null));
  return node;
}
const LABEL = {
  rebooked: 'Rebooked', refunded: 'Refunded', escalated: 'Needs a person', callback: 'Callback asked', failed: 'Call failed', unresolved: 'Not resolved',
  in_progress: 'In progress', rule_violation: 'Rebooked and refunded', english: 'English', hindi: 'Hindi', mixed: 'Hindi and English', asked_for_human: 'Asked for person',
  verification_failed: 'Not verified', system_error: 'System error', outside_scope: 'Outside scope',
  get_booking: 'Find booking', get_alternative_flights: 'Find other flights', rebook_flight: 'Rebook', refund_booking: 'Refund', transfer_call: 'Transfer to human',
};
const nice = (s) => LABEL[s] || (s ? String(s).replace(/[_-]/g, ' ').replace(/^./, (c) => c.toUpperCase()) : 'Not available');
const TONE = { rebooked: 'good', refunded: 'good', failed: 'bad', rule_violation: 'bad', escalated: 'warn', callback: 'warn' };
const secs = (n) => (n == null ? 'Not available' : `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, '0')}`);
const ms = (n) => (n == null ? 'Not available' : `${(n / 1000).toFixed(2)} s`);
const time = (s) => (s ? new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Not available');
const day = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : 'Not available');
const flightTime = (t) => (t ? new Date(`2026-01-01T${t}:00`).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '');
const pct = (n) => (n == null ? 'No calls' : `${n}%`);
const PROMPT = 'Select a call to see its recording, transcript, airline system activity and handoff brief.';

let demo = false;
let data = null;
let selected = null;

let testCall = null; // the phone call started from this page, to show how it is going
function showCall() {
  const c = !demo && testCall && data.calls.find((x) => x.id === testCall);
  if (c) $('call-result').textContent = `Test call: ${nice(c.status)}${c.outcome === 'in_progress' ? '' : `, ${nice(c.outcome)}`}`;
}

async function api(path, body) {
  const res = await fetch(path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'Something went wrong');
  return json;
}

function chart(title, rows, note, format = String) {
  const max = Math.max(...rows.map((r) => r[1]), 1);
  return el('div', { className: 'card' }, el('h3', { textContent: title }),
    ...(rows.length ? rows.map(([name, value]) => {
      const bar = el('i'); bar.style.width = `${(value / max) * 100}%`;
      return el('div', { className: 'bar', title: `${name}: ${format(value)}` }, el('span', { textContent: name }), el('span', {}, bar), el('span', { className: 'num', textContent: format(value) }));
    }) : [el('p', { className: 'muted', textContent: 'No data yet' })]),
    note && el('p', { className: 'muted', textContent: note }));
}
const rows = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => [nice(k), v]);
const list = (id, items, empty) => $(id).replaceChildren(...(items.length ? items : [el('li', { className: 'muted', textContent: empty })]));

function showDetail(call) {
  const box = $('detail');
  if (!call) delete box.dataset.shown;
  if (!call) return box.replaceChildren(el('h2', { textContent: 'Call details' }), el('p', { className: 'muted', textContent: PROMPT }));
  if (box.dataset.shown === JSON.stringify(call)) return; // keeps a playing recording from restarting on refresh
  box.dataset.shown = JSON.stringify(call);
  const add = (title, ...content) => [el('h3', { textContent: title }), ...content];
  const p = (t, className = '') => el('p', { textContent: t, className });
  const f = call.passenger;
  const says = (line) => { const [, who, text] = /^(assistant|user):\s*([\s\S]*)$/.exec(line) || [null, '', line]; return el('p', { className: 'line' }, who && el('b', { textContent: who === 'user' ? 'Passenger: ' : 'Agent: ' }), text); };
  box.replaceChildren(
    el('h2', { textContent: f?.name || 'Unverified passenger' }), p(nice(call.outcome), TONE[call.outcome] || ''),
    p(f ? `PNR ${f.pnr}. ${f.route}, ${day(f.date)}, ${flightTime(f.departure)} (${f.flight})` : 'No booking details, because verification did not succeed on this call.'),
    ...(call.result?.flight ? [p(`New flight ${day(call.result.date)}, ${flightTime(call.result.departure)}, seat ${call.result.seat} (${call.result.flight})`)] : []),
    ...(call.result?.refundId ? [p(`Refund ${call.result.refundId}, ₹${call.result.amount.toLocaleString('en-IN')}`)] : []),
    p(`${call.channel === 'phone' ? `Phone ${call.phone || ''}` : 'Web call'}. Language: ${nice(call.language)}. Mood: ${nice(call.sentiment)}. Ended: ${nice(call.endReason)}.`, 'muted'),
    ...(call.escalated ? [p(`${nice(call.escalationReason)}. ${call.transferred ? 'Live transfer was started.' : 'No live transfer. The request was noted for the team.'}`, 'warn')] : []),
    ...(call.hasRecording && !demo ? add('Recording', el('audio', { controls: true, preload: 'none', src: `/api/recording?id=${encodeURIComponent(call.id)}` })) : []),
    ...(call.summary ? add('Summary', p(call.summary)) : []), ...(call.brief ? add('Handoff brief', p(call.brief)) : []),
    ...add('Airline system activity', !call.logsAvailable ? p('Logs are not available for this call.', 'muted') : call.tools.length ? el('ul', { className: 'plain' }, ...call.tools.map((t) =>
      el('li', {}, el('span', { className: t.result === 'ok' ? 'good' : t.result === 'handled' ? 'warn' : 'bad', textContent: `${nice(t.tool)}: ${t.result === 'ok' ? 'done' : t.error ? nice(t.error.toLowerCase()) : t.result}` }), t.latencyMs != null ? ` in ${ms(t.latencyMs)}` : ''))) : p('No airline system requests on this call.', 'muted')),
    ...add('Transcript', ...(call.transcript ? call.transcript.trim().split(/\n(?=(?:assistant|user):)/).map(says) : [p('Not available', 'muted')])),
  );
}

function callsOverTime(calls) {
  const hourly = new Set(calls.map((c) => new Date(c.startedAt).toDateString())).size <= 1;
  const count = new Map();
  for (const c of [...calls].reverse()) {
    const d = new Date(c.startedAt);
    const key = hourly ? d.toLocaleTimeString('en-IN', { hour: 'numeric' }) : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    count.set(key, (count.get(key) || 0) + 1);
  }
  return [...count];
}
const rateCard = (title, value, note) => el('div', { className: 'card' }, el('h3', { textContent: title }), el('p', { className: 'big', textContent: pct(value) }), el('p', { className: 'muted', textContent: note }));

function render() {
  const { stats: s, calls } = data;
  $('show-live').setAttribute('aria-pressed', !demo);
  $('show-demo').setAttribute('aria-pressed', demo);
  $('freshness').textContent = demo ? 'Showing sample calls' : !data.connected ? 'Not connected to Bolna' : `Live from Bolna, last 7 days. Updated ${new Date(data.updatedAt).toLocaleTimeString('en-IN')}`;
  const banner = demo ? 'Demo data: these calls are made up to show how the dashboard works. None of them happened.'
    : data.error ? `Could not load calls. ${data.error}` : !data.connected ? 'Bolna is not connected yet, so there are no live calls.' : '';
  $('banner').textContent = banner; $('banner').hidden = !banner;

  $('kpis').replaceChildren(...[['Total calls', s.total], ['Successful calls', s.successful], ['Success rate', s.successRate == null ? '–' : `${s.successRate}%`], ['Rebookings', s.rebooked], ['Refunds', s.refunded], ['Human escalations', s.escalated], ['Failed calls', s.failed], ['Average length', s.duration.average == null ? '–' : secs(s.duration.average)]]
    .map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: data.error ? '–' : v }))));

  const chosen = $('filter').value;
  $('filter').replaceChildren(el('option', { value: '', textContent: 'All outcomes' }), ...Object.keys(s.outcomes).map((o) => el('option', { value: o, textContent: nice(o) })));
  $('filter').value = s.outcomes[chosen] ? chosen : '';
  const words = $('search').value.trim().toLowerCase();
  const shown = calls.filter((c) => (!$('filter').value || c.outcome === $('filter').value) && (!words || Object.values(c.passenger || {}).join(' ').toLowerCase().includes(words)));
  const cell = (c, props, ...kids) => { const td = el('td', props, ...kids); td.dataset.c = c; return td; };
  $('calls').replaceChildren(...(shown.length ? shown.map((c) => {
    const tr = el('tr', { className: c.id === selected ? 'selected' : '', onclick: () => { selected = c.id; render(); if (innerWidth <= 1150) $('detail').scrollIntoView({ block: 'start' }); } },
      cell('started', {}, el('button', { textContent: time(c.startedAt) })),
      cell('passenger', {}, c.passenger?.name || 'Unverified', c.passenger && el('small', { textContent: c.passenger.pnr })),
      cell('trip', {}, c.passenger ? c.passenger.route : 'Not shared', c.passenger && el('small', { textContent: `${day(c.passenger.date)}, ${flightTime(c.passenger.departure)}` })),
      cell('outcome', { className: TONE[c.outcome] || '', textContent: nice(c.outcome) }), cell('status', { textContent: nice(c.status) }), cell('length', { className: 'num', textContent: secs(c.durationSec) }));
    tr.dataset.id = c.id; return tr;
  }) : [el('tr', {}, el('td', { colSpan: 6, className: 'muted', textContent: calls.length ? 'No calls match. Clear the search or filter.' : 'No calls yet. Open the call page to make one.' }))]));
  showDetail(calls.find((c) => c.id === selected));

  const l = s.latency;
  $('charts').replaceChildren(
    rateCard('Success rate', s.successRate, `${s.successful} of ${s.finished} finished calls ended in a rebooking or refund`),
    rateCard('Escalation rate', s.escalationRate, `${s.escalated} calls needed a person`),
    chart('Calls over time', callsOverTime(calls)),
    chart('Rebooked or refunded', s.rebooked + s.refunded ? [['Rebooked', s.rebooked], ['Refunded', s.refunded]] : []),
    chart('All outcomes', rows(s.outcomes), s.violations ? `${s.violations} call broke the "never both" rule. Review it now.` : null),
    chart('Language', rows(s.languages)), chart('Passenger mood', rows(s.sentiments)), chart('Why a human was needed', rows(s.escalationReasons)),
    chart('Call length', ['under 1 min', '1 to 2 min', '2 to 3 min', 'over 3 min'].filter((k) => s.duration.buckets[k]).map((k) => [nice(k), s.duration.buckets[k]]), s.duration.average != null ? `Average ${secs(s.duration.average)}, median ${secs(s.duration.median)}, longest ${secs(s.duration.longest)}` : null),
    chart('Reply delay per turn', l.turns ? [['Median', l.median], ['Worst', l.worst], ['Hearing', l.stt], ['Thinking', l.llm], ['Speaking', l.tts]] : [], l.turns ? `${l.turns} turns. Leaves out network time and the pause before the agent decides you have finished.` : null, ms),
    chart('Airline system requests', s.api.total ? [['Worked', s.api.total - s.api.failures - s.api.handled], ['No match or full', s.api.handled], ['Failed', s.api.failures]] : []),
  );

  for (const n of $('call-form').querySelectorAll('input, button')) n.disabled = data.hosted;
  if (data.hosted) $('call-result').textContent = 'Phone calls can only be started from the owner\'s computer. Use Open call page to talk to the agent here.';
  else showCall();
  $('outbound').checked = data.outboundEnabled; $('outbound').disabled = !data.canSave;
  $('outbound-note').textContent = data.canSave ? 'This does not affect web calls or calls started inside Bolna.' : 'This setting can only be changed from the local dashboard.';
  const who = (c) => c.passenger?.name || 'Unverified passenger';
  const open = (c) => el('button', { textContent: 'Open call', onclick: () => { selected = c.id; render(); $('detail').scrollIntoView({ block: 'start' }); } });
  list('actions', calls.filter((c) => c.result).map((c) => el('li', {}, el('strong', { textContent: `${who(c)}, ${c.passenger?.pnr ?? ''}` }), el('br'),
    c.result.refundId ? `Refund ${c.result.refundId}, ₹${c.result.amount.toLocaleString('en-IN')}` : `Moved to ${day(c.result.date)}, ${flightTime(c.result.departure)}, seat ${c.result.seat}`, el('br'), open(c))), 'No rebookings or refunds yet');
  list('callbacks', calls.filter((c) => c.callback).map((c) => el('li', {}, el('strong', { textContent: c.callback.requestedTime }), el('br'), `${who(c)} ${c.phone || '(web call, no number)'}`, el('br'),
    el('span', { className: c.callback.handled || c.callback.scheduledAt ? 'good' : 'warn', textContent: c.callback.handled ? 'Handled ' : c.callback.scheduledAt ? `Scheduled by Bolna for ${time(c.callback.scheduledAt)} ` : 'Pending, not scheduled ' }), el('br'),
    demo || !data.canSave ? open(c) : el('button', { textContent: c.callback.handled ? 'Reopen' : 'Mark handled', onclick: async () => { await api('/api/callbacks', { id: c.id, handled: !c.callback.handled }); load(); } }))), 'No callback requests');
  list('briefs', calls.filter((c) => c.escalated).map((c) => el('li', {}, el('strong', { textContent: `${nice(c.escalationReason)}. ${c.transferred ? 'Transfer started' : 'Not transferred'}` }), el('br'), c.brief || c.summary || 'Brief not available yet', el('br'), open(c))), 'No escalations');
  list('errors', calls.flatMap((c) => [
    ...(c.outcome === 'failed' ? [[c, `Call ended: ${c.errorMessage || nice(c.endReason || c.status)}`]] : []),
    ...(c.outcome === 'rule_violation' ? [[c, 'Both a rebooking and a refund were made on one call']] : []),
    ...c.tools.filter((t) => ['failure', 'no response', 'unreadable'].includes(t.result)).map((t) => [c, `${nice(t.tool)}: ${t.message || t.result}`]),
  ]).map(([c, msg]) => el('li', {}, el('span', { className: 'bad', textContent: msg }), el('br'), el('span', { className: 'muted', textContent: time(c.startedAt) }))), 'No errors');
}

async function load() {
  const asked = demo;
  try {
    const next = await api(`/api/dashboard${asked ? '?demo=1' : ''}`);
    if (asked !== demo) return;
    data = next; render();
  } catch { $('freshness').textContent = 'Could not reach the server. Trying again shortly.'; }
}
async function health() {
  const item = (ok, name, text) => el('li', {}, el('span', { className: ok ? 'good' : 'bad', textContent: ok ? 'Working' : 'Problem' }), ` ${name}: ${text}`);
  const [h, a] = await Promise.allSettled([api('/api/health'), api('/api/agent')]);
  const airline = h.value?.airline;
  $('health').replaceChildren(item(airline?.ok, 'Airline system', airline?.ok ? `answered in ${ms(airline.ms)}` : airline?.detail || 'not responding'), item(a.value, 'Voice agent', a.value ? 'set up in Bolna' : a.reason.message));
  if (!a.value) return;
  const { id, model, languages, tools, liveTransfer, autoCallback } = a.value;
  $('agent').replaceChildren(...[['Agent ID', id], ['Model', model], ...languages.map((l) => [{ en: 'English voice', hi: 'Hindi voice' }[l.code] || l.code, l.voice]), ['Listening pause', `${languages[0].endpointing / 1000} s`],
    ['Tools', tools.map(nice).join(', ')], ['Human handoff', liveTransfer ? 'Live transfer is on' : 'Simulated. Requests are recorded here for the team'], ['Callbacks', autoCallback ? 'Bolna can schedule them on phone calls only' : 'Queue only']]
    .flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]));
}
const setDemo = (on) => { demo = on; selected = null; delete $('detail').dataset.shown; load(); };
$('search').oninput = $('filter').onchange = () => data && render();
$('show-live').onclick = () => setDemo(false);
$('show-demo').onclick = () => setDemo(true);
$('outbound').onchange = async (e) => { try { await api('/api/outbound', { enabled: e.target.checked }); } finally { load(); } };
$('call-form').onsubmit = async (e) => {
  e.preventDefault();
  const button = e.target.querySelector('button'); button.disabled = true;
  try { testCall = (await api('/api/calls', { phone: $('phone').value })).id; $('call-result').textContent = 'Calling now. Answer the phone.'; load(); }
  catch (err) { $('call-result').textContent = err.message; }
  button.disabled = false;
};
load(); health();
setInterval(() => { if (!demo && !document.hidden) load(); }, 15000);
