const $ = (id) => document.getElementById(id);
// Builds elements with text only, so nothing a passenger says can run as code.
function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.filter((k) => k != null));
  return node;
}
const LABEL = {
  rebooked: 'Rebooked', refunded: 'Refunded', escalated: 'Sent to human', callback: 'Callback asked', failed: 'Call failed', unresolved: 'Not resolved',
  in_progress: 'In progress', rule_violation: 'Rebooked and refunded', english: 'English', hindi: 'Hindi', mixed: 'Hindi and English', asked_for_human: 'Asked for person',
  verification_failed: 'Not verified', system_error: 'System error', outside_scope: 'Outside scope',
  get_booking: 'Find booking', get_alternative_flights: 'Find other flights', rebook_flight: 'Rebook', refund_booking: 'Refund', transfer_call: 'Transfer to human',
};
const nice = (s) => LABEL[s] || (s ? String(s).replace(/[_-]/g, ' ').replace(/^./, (c) => c.toUpperCase()) : 'Not available');
const TONE = { rebooked: 'good', refunded: 'good', failed: 'bad', rule_violation: 'bad', escalated: 'warn', callback: 'warn' };
const secs = (n) => (n == null ? 'Not available' : `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, '0')}`);
const ms = (n) => (n == null ? 'Not available' : `${(n / 1000).toFixed(2)} s`);
const time = (s) => (s ? new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'Not available');
const mid = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null);

let demo = false;
let data = null;
let selected = null;

async function api(path, body) {
  const res = await fetch(path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'Something went wrong');
  return json;
}

function chart(title, rows, note, format = String) {
  const max = Math.max(...rows.map((r) => r[1]), 1);
  return el('div', { className: 'chart' }, el('h3', { textContent: title }),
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
  if (!call) return;
  const add = (title, ...content) => [el('h3', { textContent: title }), ...content];
  const p = (t, className = '') => el('p', { textContent: t, className });
  box.replaceChildren(
    el('h2', { textContent: call.passenger?.name || 'Unverified passenger' }),
    p(nice(call.outcome), TONE[call.outcome] || ''),
    p(call.passenger ? `Booking ${call.passenger.pnr}, flight ${call.passenger.flight}, ${call.passenger.route}` : 'No booking details, because verification did not succeed on this call.'),
    ...(call.result?.flight ? [p(`New flight ${call.result.flight}, ${call.result.date} at ${call.result.departure}, seat ${call.result.seat}`)] : []),
    ...(call.result?.refundId ? [p(`Refund ${call.result.refundId}, ₹${call.result.amount.toLocaleString('en-IN')}`)] : []),
    p(`${call.channel === 'phone' ? `Phone ${call.phone || ''}` : 'Web call'} · Language: ${nice(call.language)} · Mood: ${nice(call.sentiment)}`, 'muted'),
    ...(call.summary ? add('Summary', p(call.summary)) : []),
    ...(call.brief ? add('Handoff brief', p(call.brief)) : []),
    ...add('Airline system activity', !call.logsAvailable ? p('Logs are not available for this call.', 'muted') : call.tools.length ? el('ul', { className: 'plain' }, ...call.tools.map((t) =>
      el('li', {}, el('span', { className: t.result === 'ok' ? 'good' : t.result === 'handled' ? 'warn' : 'bad', textContent: `${nice(t.tool)}: ${t.result === 'ok' ? 'done' : t.error ? nice(t.error.toLowerCase()) : t.result}` }), t.latencyMs != null ? ` in ${ms(t.latencyMs)}` : ''))) : p('No airline system requests on this call.', 'muted')),
    ...add('Transcript', call.transcript ? el('pre', { textContent: call.transcript.replace(/^assistant:/gm, 'Agent:').replace(/^user:/gm, 'Passenger:') }) : p('Not available', 'muted')),
  );
}

function render() {
  const { stats: s, calls } = data;
  $('show-live').setAttribute('aria-pressed', !demo);
  $('show-demo').setAttribute('aria-pressed', demo);
  $('freshness').textContent = demo ? 'Showing sample calls' : !data.connected ? 'Not connected to Bolna' : `Live from Bolna, last 7 days. Updated ${new Date(data.updatedAt).toLocaleTimeString('en-IN')}`;
  const banner = demo ? 'Demo data: these calls are made up to show how the dashboard works. None of them happened.'
    : data.error ? `Could not load calls. ${data.error}`
    : !data.connected ? 'Bolna is not connected yet, so there are no live calls. Add your key to .env, then run: npm run setup-agent' : '';
  $('banner').textContent = banner; $('banner').hidden = !banner;

  $('kpis').replaceChildren(...[['Total calls', s.total], ['Successful', s.successful], ['Rebooked', s.rebooked], ['Refunded', s.refunded], ['Needed a human', s.escalated], ['Callback requests', s.callbacks], ['Failed calls', s.failed]]
    .map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: data.error ? '–' : v }))));

  $('calls').replaceChildren(...(calls.length ? calls.map((c) => {
    const pick = () => { selected = c.id; render(); };
    return el('tr', { className: c.id === selected ? 'selected' : '', onclick: pick },
      el('td', {}, el('button', { textContent: time(c.startedAt) })), el('td', { textContent: c.passenger?.name || 'Unverified' }),
      el('td', { className: TONE[c.outcome] || '', textContent: nice(c.outcome) }), el('td', { textContent: nice(c.status) }),
      el('td', { className: 'num', textContent: secs(c.durationSec) }), el('td', { className: 'num', textContent: ms(mid(c.latency.map((t) => t.total))) }));
  }) : [el('tr', {}, el('td', { colSpan: 6, className: 'muted', textContent: 'No calls yet. Place a call below, or open the web call page.' }))]));
  showDetail(calls.find((c) => c.id === selected));

  const l = s.latency;
  $('charts').replaceChildren(
    chart('Rebooked or refunded', s.rebooked + s.refunded ? [['Rebooked', s.rebooked], ['Refunded', s.refunded]] : []),
    chart('All outcomes', rows(s.outcomes), s.violations ? `${s.violations} call broke the "never both" rule. Review it now.` : null),
    chart('Language', rows(s.languages)), chart('Passenger mood', rows(s.sentiments)),
    chart('Why a human was needed', rows(s.escalationReasons)),
    chart('Call length', ['under 1 min', '1 to 2 min', '2 to 3 min', 'over 3 min'].filter((k) => s.duration.buckets[k]).map((k) => [nice(k), s.duration.buckets[k]]), s.duration.median != null ? `Median ${secs(s.duration.median)}, longest ${secs(s.duration.longest)}` : null),
    chart('Reply delay per turn', l.turns ? [['Median', l.median], ['Worst', l.worst], ['Hearing', l.stt], ['Thinking', l.llm], ['Speaking', l.tts]] : [], l.turns ? `${l.turns} turns. Hearing, thinking and speaking are medians. Excludes network time and the pause before the agent decides you have finished.` : null, ms),
    chart('Airline system requests', s.api.total ? [['Worked', s.api.total - s.api.failures - s.api.handled], ['No match or full', s.api.handled], ['Failed', s.api.failures]] : []),
  );

  $('outbound').checked = data.outboundEnabled;
  list('callbacks', calls.filter((c) => c.callback).map((c) => el('li', {},
    el('strong', { textContent: c.callback.requestedTime }), el('br'), `${c.passenger?.name || 'Unverified'} ${c.phone || '(web call, no number)'}`, el('br'),
    el('span', { className: c.callback.handled || c.callback.scheduledAt ? 'good' : 'warn', textContent: c.callback.handled ? 'Handled ' : c.callback.scheduledAt ? `Scheduled by Bolna for ${time(c.callback.scheduledAt)} ` : 'Pending, not scheduled ' }),
    demo ? null : el('button', { textContent: c.callback.handled ? 'Reopen' : 'Mark handled', onclick: async () => { await api('/api/callbacks', { id: c.id, handled: !c.callback.handled }); load(); } }))), 'No callback requests');
  list('briefs', calls.filter((c) => c.escalated).map((c) => el('li', {}, el('strong', { textContent: `${nice(c.escalationReason)}${c.transferred ? ', transfer started' : ', not transferred'}` }), el('br'), c.brief || c.summary || 'Brief not available yet')), 'No handoffs');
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
  } catch { $('freshness').textContent = 'The dashboard server is not responding. Start it with: npm start'; }
}
async function health() {
  const item = (ok, name, text) => el('li', {}, el('span', { className: ok ? 'good' : 'bad', textContent: ok ? 'Working' : 'Problem' }), ` ${name}: ${text}`);
  try {
    const h = await api('/api/health');
    $('health').replaceChildren(item(h.airline.ok, 'Airline system', h.airline.ok ? `answered in ${ms(h.airline.ms)}` : h.airline.detail), item(h.voice.ok, 'Voice agent', h.voice.ok ? 'key and agent ID are set' : 'not connected yet'));
  } catch { $('health').replaceChildren(item(false, 'Dashboard server', 'not responding')); }
}
const setDemo = (on) => { demo = on; selected = null; $('detail').replaceChildren(el('h2', { textContent: 'Call details' }), el('p', { className: 'muted', textContent: 'Select a call to see its transcript, airline system activity and handoff brief.' })); load(); };
$('show-live').onclick = () => setDemo(false);
$('show-demo').onclick = () => setDemo(true);
$('outbound').onchange = async (e) => { try { await api('/api/outbound', { enabled: e.target.checked }); } finally { load(); } };
$('call-form').onsubmit = async (e) => {
  e.preventDefault();
  const button = e.target.querySelector('button'); button.disabled = true;
  try { await api('/api/calls', { phone: $('phone').value }); $('call-result').textContent = 'Call requested. It will appear in the list shortly.'; $('phone').value = ''; load(); }
  catch (err) { $('call-result').textContent = err.message; }
  button.disabled = false;
};
load(); health();
setInterval(() => { if (!demo && !document.hidden) load(); }, 15000);
