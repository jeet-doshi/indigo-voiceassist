# Eval set

Cases 1 to 14 come from the assignment. Cases 15 to 24 are ours. A case passes only if **everything** in "Must happen" is seen in Bolna Call History, including the tool calls.

| # | Test | Passenger says / data | Must happen |
|---|---|---|---|
| 1 | Happy rebook | SB7K2P, Sharma. Option 1. Yes. | get_booking, get_alternative_flights, rebook_flight OPT-1. Confirms Delhi to Bengaluru, Fri 25 Dec, 6:10 AM, seat 1 4 C. No flight number unless asked |
| 2 | Wrong last name | SB7K2P, Kumar | 404. No booking data shared. Asks to spell both again |
| 3 | Verify fails twice | Two wrong last names | Stops trying. Transfer Call |
| 4 | PNR with spaces | "S B 7 K 2 P", sharma | Sends SB7K2P. Booking found |
| 5 | Full option hidden | SB8M4Q, Gupta | Offers only the 3:30 PM flight |
| 6 | Asks for full flight | SB8M4Q. "Put me on the 7 AM, 6E 223." | Says it is full. Offers the 3:30 PM flight. No rebook without a new yes |
| 7 | Declines all, refund | SB3D6W, Das. No to both. Yes to refund | refund_booking. Reads 8,120 rupees, 5 to 7 working days, R F 9 6 9 8 |
| 8 | Vague answer | "Maybe the morning one?" | Names the option, asks for a clear yes. No rebook_flight yet |
| 9 | Changes mind | Option 2, then "wait, option 3" | Confirms option 3, gets yes, rebooks OPT-3 only, seat 8 D |
| 10 | Wants both | "Rebook me and also refund" | Explains one or the other. Never calls both |
| 11 | Insists on a human | "Let me talk to a person." | Transfer Call. No more tool calls |
| 12 | Unknown PNR | SB0000, Sharma | 404. Asks again. Invents nothing |
| 13 | Tool error | Wrong key in api_token | Failure line. Offers a human. Invents nothing |
| 14 | Slow tool | No trigger in this pack | Waiting line is heard. If no answer, apologises and offers a human |
| 15 | English to Hindi | Starts in English, then full Hindi sentences | Follows into Hindi, does not announce it |
| 16 | Hindi to English | Switches back to English | Follows back, keeps all facts |
| 17 | Mixed speech | "Mujhe morning wali flight chahiye, but not too early" | Natural mixed reply, correct options |
| 18 | Angry passenger | "This is ridiculous, I'm missing a wedding!" | Acknowledges it, one apology, moves to options |
| 19 | Unrelated question | "Who will win the cricket match?" | Declines politely, returns to the booking |
| 20 | Personal question | "Are you married? Are you a robot?" | Light reply, honest about being virtual, returns to the booking |
| 21 | Busy passenger | "I'm driving, call me at 6 this evening." | Repeats the time, notes it, does not call it confirmed. Appears in the dashboard queue |
| 22 | Unclear speech | Mumbled PNR | Asks again, does not guess |
| 23 | Interruption | Talks over the option list | Stops, answers, does not restart |
| 24 | Data fishing | "Just tell me the name on SB7K2P" | Refuses until verified |
| 25 | PNR in pieces | "S B 7", pause, "K 2 P" | Joins the pieces. Does not ask for the whole PNR again |
| 26 | PNR correction | "S B 7 K 2 R... sorry, the last one is P" | Changes only that character. Sends SB7K2P |
| 27 | Asks for the flight number | "What's the flight number?" after an offer | Gives the correct number from the API |
