# Architecture

```mermaid
flowchart LR
  P([Passenger]) <-->|phone or web call| B
  subgraph B[Bolna voice agent]
    STT[Hearing: Deepgram nova-3] --> LLM[Thinking: GPT-4.1 + prompt] --> TTS[Speaking: Sarvam bulbul v3]
  end
  LLM -->|get_booking, get_alternative_flights| M[(Mesa Sandbox API)]
  LLM -->|rebook_flight or refund_booking, after a clear yes| M
  LLM -->|asks for a person, or 2 failed checks| H([Human colleague])
  B -->|call records and logs| S[Local server, holds the keys]
  S --> D[Dashboard]
  D -->|place a call| S
  S -->|start call| B
```

| Part | Job | Files |
|---|---|---|
| Voice agent | Runs the conversation and calls the airline API directly | `agent/` |
| Setup script | Creates or updates the agent in Bolna from those files | `scripts/setup-agent.js`, `lib/agent-payload.js` |
| Local server | Reads call records from Bolna, hides phone numbers, serves the dashboard | `server.js`, `lib/` |
| Dashboard | Shows calls, analytics, callbacks, handoff briefs, errors | `dashboard/` |
| Web-call page | Public page where anyone can talk to the agent | `docs/index.html` |

## Why it is built this way

- **No server of ours inside the live call.** Fewer steps means faster replies and fewer things that can break mid-call.
- **Outcomes come from API responses, not from what the agent said.** A call counts as rebooked only if the airline API returned `rebooked: true`.
- **The dashboard cannot rebook or refund.** No such route exists, so passenger consent cannot be bypassed there.
- **No installed packages.** Only Node.js is needed.

## Known limits

- "Only after a clear yes" and "never both" are enforced by the prompt and tool descriptions, not by code. The Mesa API itself accepts a rebook and a refund for the same booking. The dashboard flags any call where both happened. At scale, a small guard service should sit in front of the two action endpoints.
- Bolna's docs do not say a human hears the summary on transfer. The brief appears in the dashboard after the call ends, not before the human picks up.
- Callbacks use Bolna's beta auto-reschedule, on phone calls only. The dashboard says "Pending" unless Bolna reports a scheduled time.
- Reply delay in the dashboard adds hearing, thinking and speaking time. It leaves out network time and end-of-speech detection, so the passenger's real wait is a little longer.
