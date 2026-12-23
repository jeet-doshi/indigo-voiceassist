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
