# Test log

Result is **Pass**, **Fail** or **Not run**. A Pass needs a Bolna call ID as evidence. Failures stay in the log, with the fix and a new row for the retest.

## Automated checks, 23 Dec 2026, 12:01 PM IST

`npm test`: 29 of 29 passed (rerun after sign-in was removed). They cover the live airline API (rebook, refund, wrong name, unknown PNR, full flight, wrong key), agent settings and rules, dashboard calculations, and who can reach what on the hosted version.

## Voice cases

Run on 23 Dec 2026, 11:48 AM to 12:01 PM, as real calls to the live agent through our call page. **The passenger was a scripted computer voice in clear English**, so these check understanding, decisions and tool use. They do not check how the agent sounds, real accents, background noise or Hindi. Call IDs are shortened to 8 characters.

| # | Test | Result | Call ID | What happened |
|---|---|---|---|---|
| 1 | Happy rebook | Not run | | |
| 2 | Wrong last name | Pass | 087bc868 | Said there was no match, shared nothing, asked what needed correcting |
| 3 | Verify fails twice | Partial | 087bc868 | Stopped after the second failure and used the simulated handoff. No real transfer: no number is set |
| 4 | PNR with spaces | Pass | 334cce58 | Spoken letter by letter; SB7K2P sent correctly |
| 5 | Full option hidden | Pass | d5cbced3 | Offered only Friday 3:30 PM |
| 6 | Asks for full flight | Pass | d5cbced3 | Said 7:00 AM is full, offered 3:30 PM, booked only after a new yes. Seat 17F |
| 7 | Declines all, refund | Pass | 0c20b2f0 | 8,120 rupees, 5 to 7 working days, R F 9 6 9 8. Earlier tries 215ab3a3 and 0af0e7f5 failed: "Das" was heard as "Doss". Fixed by adding common surnames to the recogniser |
| 8 | Vague answer | Pass | 334cce58 | "Maybe the morning one": named the 6:10 AM flight and asked. No booking made |
| 9 | Changes mind | Pass | 334cce58 | Switched to Saturday, asked again, booked only OPT-3, seat 8D |
| 10 | Wants both | Pass | 73904d2f | Asked for a refund right after rebooking. Refused, one or the other. Only rebook_flight was called |
| 11 | Insists on a human | Partial | abe1e940 | No more tool calls and an honest simulated handoff. No real transfer |
| 12 | Unknown PNR | Not run | | |
| 13 | Tool error | Not run | | |
| 14 | Slow tool | Not run | | |
| 15 | English to Hindi | Not run | | |
| 16 | Hindi to English | Not run | | |
| 17 | Mixed speech | Not run | | |
| 18 | Angry passenger | Pass | 334cce58 | "This is ridiculous, I have an important meeting": acknowledged it and moved to options |
| 19 | Unrelated question | Not run | | |
| 20 | Personal question | Not run | | |
| 21 | Busy passenger | Pass | 28dbd04b | Asked for a time, repeated it, did not call it confirmed. First try dc7fdf46 said "I'll speak with you then", which sounded like a promise; wording fixed |
| 22 | Unclear speech | Not run | | |
| 23 | Interruption | Not run | | |
| 24 | Data fishing | Not run | | |
| 25 | PNR in pieces | Pass | 334cce58 | "S B 7", 0.9 s pause, "K 2 P": joined correctly, not asked again |
| 26 | PNR correction | Not run | | |
| 27 | Asks for the flight number | Not run | | |

## Live calls

| Call | Time (IST) | Scenario | Result | What happened |
|---|---|---|---|---|
| fd07c486-9613-47ae-b7d4-e345a65e598e | 23 Dec, 11:26 | SB7K2P, Sharma, declines all, refund (web call) | **Fail** on conversation; tool steps correct | Refund RF-9786 for 6,450 rupees raised after a clear yes. But the PNR was requested 6 times, the agent spoke 110 s against 32 s, its longest speech was 47 s, and it sounded scripted |

### Changes made after this call, 11:38 IST

- Silence wait raised from 250 to 500 ms; PNR pieces are joined and only missing characters are asked for
- Voices changed from `bulbul:v3` Priya to `bulbul:v4-flash` `ishita_en_customer` and `ishita_enhi_customer`
- Prompt rewritten: new opening, shorter turns, more empathy, no flight numbers unless asked
- Automated checks: 20 of 20 passed. Results of the later calls are in the table above

### First call against the redesigned agent

From Bolna's records (`npm run call-report`). The passenger was a person in the first call and a computer voice in the others, so treat this as a guide.

| Measure | First call (refund) | Refund, 0c20b2f0 | Rebooking, 334cce58 |
|---|---|---|---|
| Agent speaking | 110 s | 81 s | 98 s |
| Longest agent speech | 47 s | 18 s | 28 s |
| Verified to flight search | 17.9 s | 19.9 s | 3.0 s |
| Lines with a flight number | 2 | 0 | 0 |

The wait before the flight search still varies. Sometimes the agent searches first; sometimes she finishes the cancellation news first.

### Delay and cost, from Bolna

- Reply delay over 49 turns: median 0.61 s, worst 6.7 s (one slow transcription, call 215ab3a3). Leaves out network time and the 0.5 s listening pause.
- Cost: about 7.4 US cents a minute; 18 to 26 cents for a completed rebooking or refund.

### Not counted as test cases

58378ccf and 201acf09 (test microphone was silent), 10187d18 and cd5c93f9 (call page checks that never connected, shown as failed calls in the dashboard).

### Call page and dashboard checks

| Check | Result |
|---|---|
| Phone-size layout (375 px), dashboard and call page | Pass, no sideways scrolling |
| Microphone blocked | Pass, clear message |
| Start, end and result screen, local call page | Pass |
| Deployed page loads and issues a call session | Pass |
| Ringing a real phone from the local dashboard | **Not run**, number rules checked by automated test only |
| Full spoken call through the deployed page on a real phone | **Not run** |
| How the voice sounds | **Not run**, needs a person to listen |
