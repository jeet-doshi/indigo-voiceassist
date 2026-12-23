# Product requirements: Indigo VoiceAssist

**Problem.** When a flight is cancelled, every passenger needs a new plan at once and contact-centre queues grow.
**Product.** A voice agent that calls those passengers, verifies them, and rebooks or refunds them, plus a dashboard for the operations team.
**Buyer.** Head of customer support. **Source of truth.** The IndiGo assignment PDF; detailed rules are in [CLAUDE.md](CLAUDE.md).

| Priority | Requirement | Done when |
|---|---|---|
| P0 | Outbound call; verify PNR and last name before sharing anything | Wrong name reveals no booking data |
| P0 | Offer up to 3 options with free seats; rebook only after a clear yes | Passenger hears flight, day, time and seat |
| P1 | Refund only after all options are declined and a clear yes; never both | Passenger hears amount, timeline and refund number |
| P1 | Second failed check, or a request for a person, leads to a transfer | Call reaches a human; no more tool calls |
| P1 | Tool failure handled with an honest line | Nothing invented |
| P2 | Start in English, follow the passenger into Hindi or a mix, without announcing it | Switch works both ways |
| P2 | Calm, brief empathy; decline unrelated and personal questions | Conversation returns to the booking |
| P2 | Callback only if the passenger says they are busy | Time captured and shown in the queue |
| P3 | Dashboard: calls, outcomes, language, mood, escalations, callbacks, delay, errors | Real data; demo data labelled |
| P3 | Handoff brief for the human colleague | Visible in the dashboard |

**Out of scope.** Compensation, hotels, seat choice, new bookings, payments, and any rebooking or refund from the dashboard.

**Open.** The general MRS brief asks for a Telegram or email through a sandbox notify endpoint. The IndiGo PDF lists no such endpoint, so it is not built.
