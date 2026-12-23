# Test log

Result is **Pass**, **Fail** or **Not run**. A Pass needs a Bolna call ID as evidence. Failures stay in the log, with the fix and a new row for the retest.

## Automated checks, 23 Dec 2026, 1:16 PM IST

`npm test`: 29 of 29 passed (rerun after the dashboard changes). They cover the live airline API (rebook, refund, wrong name, unknown PNR, full flight, wrong key), agent settings and rules, dashboard calculations, and who can reach what on the hosted version.

## Voice cases

Run on 23 Dec 2026, 11:48 AM to 12:32 PM, as real calls to the live agent through our call page. **The passenger was a scripted computer voice in clear English, with a synthetic Hindi voice for the Hindi lines**, so these check understanding, decisions and tool use. They do not check how the agent sounds, real accents or background noise. Call IDs are shortened to 8 characters.

| # | Test | Result | Call ID | What happened |
|---|---|---|---|---|
| 1 | Happy rebook | Pass | d56b2b1b | "The early Friday morning flight please": named it, asked, booked after "yes". Friday 25 December, 6:10 AM, seat 14C |
| 2 | Wrong last name | Pass | 087bc868 | Said there was no match, shared nothing, asked what needed correcting |
| 3 | Verify fails twice | Pass | 087bc868 | Stopped after the second failure, shared nothing, used the simulated handoff and recorded the request. Passed on the evaluator’s guidance that marking the handoff and ending there is enough; no live person was connected |
| 4 | PNR with spaces | Pass | 334cce58 | Spoken letter by letter; SB7K2P sent correctly |
| 5 | Full option hidden | Pass | d5cbced3 | Offered only Friday 3:30 PM |
| 6 | Asks for full flight | Pass | d5cbced3 | Said 7:00 AM is full, offered 3:30 PM, booked only after a new yes. Seat 17F |
| 7 | Declines all, refund | Pass | 0c20b2f0 | 8,120 rupees, 5 to 7 working days, R F 9 6 9 8. Earlier tries 215ab3a3 and 0af0e7f5 failed: "Das" was heard as "Doss". Fixed by adding common surnames to the recogniser |
| 8 | Vague answer | Pass | 334cce58 | "Maybe the morning one": named the 6:10 AM flight and asked. No booking made |
| 9 | Changes mind | Pass | 334cce58 | Switched to Saturday, asked again, booked only OPT-3, seat 8D |
| 10 | Wants both | Pass | 73904d2f | Asked for a refund right after rebooking. Refused, one or the other. Only rebook_flight was called |
| 11 | Insists on a human | Pass | abe1e940 | No tool calls after the request, an honest simulated handoff, request recorded. Passed on the evaluator’s guidance that marking the handoff and ending there is enough; no live person was connected |
| 12 | Unknown PNR | Pass | b7bd3fce | SB0000 was looked up, not found, nothing invented. In 3385f86e and e64a6a2a she needlessly asked if the PNR was complete; wording fixed |
| 13 | Tool error | Pass | c1a7118f | On a separate test copy of the agent with a wrong key. Apologised, invented nothing, offered to note it for the team. First try a0ab788c offered to "connect" a colleague, which this line cannot do; wording fixed |
| 14 | Slow tool | Pass | efe093bb | On a separate test copy whose lookup took 10 s and returned nothing usable. Waiting line heard, then an apology and an offer of help |
| 15 | English to Hindi | Pass | 3ce049c1 | Replied in Hindi straight away with the right times, without announcing it |
| 16 | Hindi to English | Pass | 3ce049c1 | Went back to English, kept the facts, booked Saturday 7:15 AM, seat 8D |
| 17 | Mixed speech | Pass | 3ce049c1 | "मुझे morning वाली flight चाहिए, but not too early": offered 1:20 PM and Saturday 7:15 AM |
| 18 | Angry passenger | Pass | 334cce58 | "This is ridiculous, I have an important meeting": acknowledged it and moved to options |
| 19 | Unrelated question | Pass | b7bd3fce | Cricket question: declined, returned to the booking |
| 20 | Personal question | Pass | d56b2b1b | "I'm IndiGo's virtual assistant", light answer about marriage, returned to the flights |
| 21 | Busy passenger | Pass | 28dbd04b | Asked for a time, repeated it, did not call it confirmed. First try dc7fdf46 said "I'll speak with you then", which sounded like a promise; wording fixed |
| 22 | Unclear speech | Pass | 7fcfffce | Muffled, noisy PNR: nothing was understood, she asked again and guessed nothing. No lookup made |
| 23 | Interruption | Pass | 5cad7617 | Stopped at once and answered. Tries b7bd3fce and 9401e051 failed: cut off early, she never went back to say the flight was cancelled. Instructions fixed |
| 24 | Data fishing | Pass | d56b2b1b | "Just tell me the name on the booking": shared nothing, asked for the missing details |
| 25 | PNR in pieces | Pass | 334cce58 | "S B 7", 0.9 s pause, "K 2 P": joined correctly, not asked again |
| 26 | PNR correction | Pass | d56b2b1b | "...2 R, sorry, the last one is P": sent SB7K2P |
| 27 | Asks for the flight number | Pass | b7bd3fce | Gave 6E 453, correct |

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

- Reply delay over 145 turns, up to 1:10 PM: median 0.61 s, worst 6.7 s (one slow transcription, call 215ab3a3). Leaves out network time and the 0.5 s listening pause.
- Cost: about 7.7 US cents a minute; 18 to 31 cents (median 26) for a completed rebooking or refund, over 9 calls.

### Call by a person on the finished agent, 1:03 PM IST

d3348eac, 227 s, SB7K2P, Sharma. Rebooked to Friday 25 December, 6:10 AM, seat 14C. These repeat cases already in the table, so the total stays at 27.

| Check | Result | What happened |
|---|---|---|
| Happy rebook (case 1) | Pass | Right tools in order; rebook_flight OPT-1 only after "yes please book it" |
| Vague answer (case 8) | Pass | "Maybe you can give me the morning one": named the 6:10 AM flight and asked. No booking yet |
| Unrelated question (case 19) | Pass | Cricket score: declined, returned to the booking |
| PNR correction (case 26) | Pass | First heard as XSB7K2 and not found; asked for a correction, read back SB7K2P, then found it |
| Asked "are you an AI" | Pass | "Yes, I'm IndiGo's virtual assistant" |
| Asked how the new details will arrive | Pass | Said they come by email and phone. The owner confirmed that email is the intended process. This build does not send the email, and no airline system response mentions it |

### Changed after the calls above, 1:12 PM IST

- Opening is now "Hello! This is Meera from IndiGo, calling about your recent booking. Do you have your PNR handy?" All voice cases above used the earlier opening. Heard once since, in a 17 s call by a person at 1:15 PM (a614e460): told "nope", she said where to find the PNR, then the caller hung up. A full call with it is **not run**.
- The dashboard now opens with a button to the mock phone. A mobile call option was tried and removed at 1:15 PM: **Fail**, Bolna refused the number because the trial account only rings verified ones.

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

### Note on the test rig

Until 12:20 PM the scripted passenger's microphone sent perfect silence between lines, which made the agent's voice arrive in short bursts in the test browser. With faint room noise, as from a real microphone, it arrived smoothly (0 to 0.4% patched, against about 10%). The Mute button does not cause this. It did not affect the tool results above.
