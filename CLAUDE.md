# Indigo VoiceAssist

Outbound voice agent that calls IndiGo passengers whose flight was cancelled, verifies them, then rebooks or refunds. Built for Mesa School MRS #4 (AI Assessment Day). Mock API and mock data; not affiliated with IndiGo.

The owner has limited technical knowledge. Explain decisions in plain language, one step at a time, and say exactly what to click or paste.

## Deadline: Wed 23 Dec 2026, 2:00 PM IST

| Time | What |
|---|---|
| until 11:00 | Instructor (Arvind) on call for questions |
| 11:20 to 1:30 | Outside testing: max 3 visits of 20 min. **Pitch deck and eval set must be submitted before the first visit** |
| 1:30 to 2:00 | Final fixes and submission only |

## Sources of truth

If they disagree, use this order and tell the owner:

1. IndiGo problem statement PDF (`INDIGO_ASSIGNMENT.pdf`, never committed)
2. MRS 4 Exam Guidelines (Google Doc)
3. MRS 4 AI Assessment Day Brief (Google Doc)
4. The owner's own additions (marked **[own]** below)

## Priorities

1. Working voice agent on a link the grader can open
2. Eval set and pitch deck
3. Real test calls, latency and cost numbers
4. Public GitHub repo with prompt, tool JSON, diagram, test log
5. Dashboard **[own]**: in neither rubric, so never let it delay 1 to 4

### Rubric (IndiGo PDF, 100 points)

| Area | Points |
|---|---|
| Working agent: link opens, call completes | 25 |
| Tool calls: right tool, right params, action only after a clear yes | 20 |
| Pitch: problem, why voice, business case | 20 |
| Conversation quality and edge cases | 15 |
| Latency and reliability (slow and error cases) | 10 |
| Proof, risks and pilot plan | 10 |

The general brief has a different split that also scores architecture/code (10) and testing (10), so keep the repo clean too.

## Agent rules

### Call flow

Intro -> ask PNR + last name -> `get_booking` -> explain cancellation -> `get_alternative_flights` -> passenger picks and says yes -> `rebook_flight` -> read back flight, date, time, seat.

### Must do

- Opening, fixed by the owner: "Hello! This is Meera from IndiGo, calling about your recent booking. Do you have your PNR handy?" Do not say virtual assistant, AI or cancellation there. If asked, be honest about being virtual. Before verification, do not reveal name, flight number, route, date, fare or anything else from the booking.
- Verify PNR + last name with `get_booking` first.
- First failed match: ask the passenger to spell both again. Second failure: stop trying and transfer.
- Offer up to 3 options, only those with `seats_left` above 0.
- Rebook only after one named option and a clear yes. "Maybe the morning one" is not a yes: name the option and ask again. If they change their mind, get a new yes.
- Refund only after every available option is declined AND a clear yes to the refund. If they ask for a refund first, mention the options briefly, then respect their answer.
- Rebook or refund, never both on one call.
- Never announce flight numbers unless the passenger asks **[own, firm]**. Describe flights by day, time, arrival and city. They stay in API data and the dashboard. The PDF asks to read back the "flight", so confirm it by route, day, date, time and seat.
- If asked how the new details arrive, saying they come by email is correct **[own]**. This build does not send that email: say so openly in the documents.
- After a rebook, read back route, day, date, time, seat. After a refund, read back amount, timeline, refund number.
- Transfer when the passenger insists on a human, or verification fails twice. After deciding to transfer, make no more API tool calls.
- Tool failed or slow: say the failure line, offer a human, invent nothing.

### Callback

Never ask if it is a good time. Only if the passenger says they are busy: ask for a time, repeat it, say it is noted.

### Conversation style

- Short sentences, one question at a time, no markdown or lists read aloud.
- Read PNRs, seats and refund numbers slowly, one character at a time. Say times as "6:10 AM".
- Warm and natural. If asked whether it is a robot or AI, answer honestly.
- Upset passenger: acknowledge, apologise once, move to a solution. Do not argue or repeat the apology.
- Start in English. Follow the passenger into Hindi or a natural Hindi-English mix **[own]**. Never use the word "Hinglish" in anything a customer hears or reads.
- Only cancellation, rebooking and refund help. Politely decline anything else and return to the booking. Never ask personal questions beyond PNR and last name.
- Do not promise compensation, hotels, meals or legal entitlements: the API returns none of these.

### Never invent

Flights, times, seats, fares, amounts, refund numbers and reasons come only from an API response in this call. Every response has a `message` the agent can say.

## Mesa Sandbox API

Base URL: `https://api-production-ace1b4c4.up.railway.app/v1`
Auth: `Authorization: Bearer <MESA_API_KEY>`. GET uses query params, POST uses a JSON body.

| Tool | Method and path | Params | When |
|---|---|---|---|
| `get_booking` | GET `/airline/bookings` | `pnr`, `last_name` | First |
| `get_alternative_flights` | GET `/airline/alternatives` | `pnr` | After status is `cancelled` |
| `rebook_flight` | POST `/airline/rebook` | `pnr`, `option_id` | After one option + clear yes |
| `refund_booking` | POST `/airline/refund` | `pnr` | After all declined + clear yes |
| Transfer Call | Bolna built-in | | Insists on human, or 2 failed verifications |

| Status | Meaning | Agent does |
|---|---|---|
| 401 | Missing or wrong key | Failure line, offer human |
| 404 | No PNR/last-name match, or unknown option | Ask to spell again, or re-offer valid options |
| 409 | Option full; `available` lists the others | Say it is full, offer those, need a new yes |
| 422 | Missing field, named in `field` | Ask for that field |
| 503 | Pack not released | Failure line, offer human |

### Seed records (the only valid test data)

| PNR, last name | Cancelled flight | Options (seats left) | Expected |
|---|---|---|---|
| SB7K2P, Sharma | 6E 451 DEL-BLR, 24 Dec 18:40, Rs 6,450 | OPT-1 6E 453, 25 Dec 06:10 (4); OPT-2 6E 457, 25 Dec 13:20 (9); OPT-3 6E 455, 26 Dec 07:15 (12) | Seats 14C / 22A / 8D |
| SB8M4Q, Gupta | 6E 221 BOM-HYD, 24 Dec 09:15, Rs 5,200 | OPT-1 6E 223, 25 Dec 07:00 (0); OPT-2 6E 225, 25 Dec 15:30 (6) | OPT-1 gives 409; OPT-2 seat 17F |
| SB3D6W, Das | 6E 610 CCU-DEL, 24 Dec 07:30, Rs 8,120 | OPT-1 6E 612, 25 Dec 07:30 (5); OPT-2 6E 614, 25 Dec 17:45 (8) | Declines all: refund RF-9698 |
| SB7K2P, Kumar | Wrong last name | | 404, share nothing |

Refund IDs: SB7K2P RF-9786, SB8M4Q RF-9624, SB3D6W RF-9698. This data is for testing only: never put it in the agent prompt.

## Architecture

```
Passenger (phone or web call)
        |
   Bolna agent: speech-to-text -> LLM + prompt -> text-to-speech
        |                    |
        | 4 API tools        | Transfer Call
        v                    v
  Mesa Sandbox API      Human agent

After the call:
Bolna call records and logs -> our server (holds keys) -> dashboard
```

Principles:

- Bolna calls the Mesa API directly. No server of ours in the live call: less delay, nothing extra to break.
- Hosted on Vercel at / (dashboard) and /call (web call), open to anyone with the link so evaluators need no sign-in **[own]**. A daily call limit protects credit. The dashboard can also ring a +91 mobile, with its own smaller daily limit **[own]**. Settings changes work only on the local version.
- The dashboard is separate and read-only. If it breaks, calls still work.
- The browser never receives an API key. The server hides phone numbers and tokens before sending data to it.
- The dashboard has no way to rebook or refund. Never add one.
- Outcomes are read from API responses in the call logs, never from what the agent said.
- Show only real call data. If a metric is unavailable, show "not available", never a made-up number. Label sentiment as an AI estimate.
- Known limit, to state openly: "clear yes" and "never both" are enforced by prompt and tool descriptions, not by code. Test them hard. At scale, a guard service would enforce them.

### Bolna facts (from its docs, 23 Dec 2026)

- Custom tools: `key: "custom_task"`, GET or POST, `api_token` becomes the Authorization header.
- Outbound call: `POST https://api.bolna.ai/call` with `agent_id` and `recipient_phone_number`. Trial accounts can call verified numbers only.
- Language switching auto-detects among languages added to the agent; add English and Hindi.
- Transfer Call can send `reason` and `summary` to a webhook. The docs do not say the summary is spoken to the human.
- Callbacks: `auto_reschedule` (beta, phone calls only) really schedules the call. Say "noted", never "confirmed".
- The Mesa API keeps no state: tests can be repeated, and it does not block a rebook plus a refund.
- Not documented: tool timeout length, webhook signature. Transfer on a web call is unverified: test it.

## Structure and commands

No packages are installed; Node.js 22+ only.

```
agent/      prompt, Hindi style, handoff text, config.js (voice, model, timings), tools/*.json
lib/        app.js (all routes), store.js, bolna.js, agent-payload.js, analyze.js, call-quality.js
api/        index.js, Vercel entry point: view and web calls only
web-call/   mobile page to talk to the agent, at /call
dashboard/  dashboard, demo-calls.json (made-up calls, always labelled)
scripts/    local-server.js (port 3000, this computer only; keep it out of the root or Vercel runs it), setup-agent.js, call-report.js
docs/       architecture.md
tests/      mvp.test.js, hosted.test.js, eval-set.md, test-log.md
data/       local state and test helpers, not in Git
```

- `npm run check-agent`: build the agent config, send nothing
- `npm run setup-agent`: create or update the agent in Bolna. Edit files in `agent/`, never the Bolna website, or the next run overwrites it
- `npm run call-report`: compare the latest call with the first live call (speaking time, repeats, lookup delay)
- `npm start`, `npm test`

## Secrets

- Real keys live only in `.env` and inside Bolna. `.env` is in `.gitignore` before the first commit.
- The repo must be public. Tool JSON in it uses `Bearer <MESA_API_KEY>`. The problem PDF prints the Mesa key, so never commit the PDF.
- The Bolna API key goes only in `.env` and the submission form: never in GitHub, the deck, a chat or a screenshot.
- Search the files for keys before every push.

## Working conventions

- Small steps; verify each feature before the next. Commit often; ask before the first push.
- Install a package only when needed, and explain why.
- Record test results honestly, failures included. Pass needs evidence from Bolna Call History.
- Mark every business number with its source or "estimate".
- Exam rules: work alone, own accounts only, no code sharing, no messaging apps except Telegram for testing.

## Submission checklist (by 2:00 PM)

- [ ] Use case, Bolna agent ID, Bolna API key (30-day expiry, form only)
- [ ] Web-call or test phone link, opened in a private window
- [ ] Pitch deck, 10 slides (max 12), in the PDF's order, with a 60-second call recording
- [ ] Eval set: the PDF's 14 cases plus language, angry and off-topic cases
- [ ] Test log: 10+ calls with pass/fail
- [ ] One-pager: median and worst latency, cost per call, business case
- [ ] Public GitHub repo: prompt, tool JSON, diagram, test log
- [ ] Claude conversation history link

## Open questions

1. The general brief asks for a Telegram or email sent through a sandbox notify endpoint. The IndiGo PDF documents no such endpoint. Ask the instructor; do not guess a URL.
2. What number should Transfer Call dial?
3. Does Transfer Call work on a web call, or only by phone?
