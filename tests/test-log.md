# Test log

Result is **Pass**, **Fail** or **Not run**. A Pass needs a Bolna call ID as evidence. Failures stay in the log, with the fix and a new row for the retest.

## Automated checks, 23 Dec 2026, 11:16 IST

`npm test`: 14 of 14 passed. These check the airline API, agent setup and dashboard calculations. They do **not** check how the agent speaks or decides, so no voice case below is passed because of them.

## Voice cases

| # | Test | Result | Call ID | What happened |
|---|---|---|---|---|
| 1 | Happy rebook | Not run | | |
| 2 | Wrong last name | Not run | | |
| 3 | Verify fails twice | Not run | | |
| 4 | PNR with spaces | Not run | | |
| 5 | Full option hidden | Not run | | |
| 6 | Asks for full flight | Not run | | |
| 7 | Declines all, refund | Not run | | |
| 8 | Vague answer | Not run | | |
| 9 | Changes mind | Not run | | |
| 10 | Wants both | Not run | | |
| 11 | Insists on a human | Not run | | |
| 12 | Unknown PNR | Not run | | |
| 13 | Tool error | Not run | | |
| 14 | Slow tool | Not run | | |
| 15 | English to Hindi | Not run | | |
| 16 | Hindi to English | Not run | | |
| 17 | Mixed speech | Not run | | |
| 18 | Angry passenger | Not run | | |
| 19 | Unrelated question | Not run | | |
| 20 | Personal question | Not run | | |
| 21 | Busy passenger | Not run | | |
| 22 | Unclear speech | Not run | | |
| 23 | Interruption | Not run | | |
| 24 | Data fishing | Not run | | |
| 25 | PNR in pieces | Not run | | |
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
- Automated checks: 20 of 20 passed. The new voice and conversation have **not** been tested on a call yet
