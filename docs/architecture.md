# Architecture

```mermaid
flowchart LR
  P([Passenger]) -->|opens call page| W[Call page]
  W -->|asks for a call| A[Our server on Vercel, holds the keys]
  A -->|creates a short-lived call session| B
  P <-->|live voice, browser or phone| B
  subgraph B[Bolna voice agent]
    STT[Hearing: Deepgram nova-3] --> LLM[Thinking: GPT-4.1 + prompt] --> TTS[Speaking: Sarvam Ishita voices]
  end
  LLM -->|4 tools: find booking, find flights, rebook, refund| M[(Mesa Sandbox API)]
  LLM -.->|only if a transfer number is set| H([Human colleague])
  B -->|call records, logs, recordings| A
  A --> D[Operations dashboard]
```

| Part | Job | Files |
|---|---|---|
| Voice agent | Runs the conversation and calls the airline API directly | `agent/` |
| Setup script | Creates or updates the agent in Bolna from those files | `scripts/setup-agent.js`, `lib/agent-payload.js` |
| Server | Starts calls, reads call records, protects everything | `lib/app.js`, run by `scripts/local-server.js` locally and `api/index.js` on Vercel |
| Call page | Mobile-friendly page to talk to the agent | `web-call/index.html` |
| Dashboard | Calls, recordings, operations, analytics | `dashboard/` |

## Why it is built this way

- **Our server is not in the live conversation.** It only starts the call. Fewer steps means faster replies and less to break mid-call.
- **Outcomes come from API responses, not from what the agent said.** A call counts as rebooked only if the airline API returned `rebooked: true`.
- **The dashboard cannot rebook or refund.** No such route exists, so passenger consent cannot be bypassed there.
- **No installed packages.** Only Node.js is needed.

## Who can reach what (hosted version)

| Page or route | Protection |
|---|---|
| Dashboard, transcripts, recordings | Open to anyone with the link, view only. Phone numbers are masked. Test passengers only |
| Placing phone calls | +91 mobiles only, 10 a day when hosted. A Bolna trial rings verified numbers only |
| Changing settings | Refused when hosted; local version only |
| Starting a web call | Open, with a daily limit on calls (`MAX_CALLS_PER_DAY`) |
| API keys | Vercel settings only, never sent to the browser |
| Local version | Reachable only from the same computer |

## Known limits

- "Only after a clear yes" and "never both" are enforced by the prompt and tool descriptions, not by code. The Mesa API itself accepts a rebook and a refund for the same booking. The dashboard flags any call where both happened. At scale, a small guard service should sit in front of the two action endpoints.
- **Human handoff is simulated** until `TRANSFER_PHONE_NUMBER` is set. The agent says it cannot connect the call but has noted the request, and the dashboard lists it with a brief. No live transfer has been tested.
- **Callbacks** use Bolna's beta auto-reschedule, on phone calls only. A web call has no number to ring, so a callback asked for there stays "Pending" in the queue and someone must act on it.
- The hosted dashboard cannot save changes (handled callbacks, the calling switch), because Vercel has no lasting disk. Use the local dashboard for those.
- The web call is a browser call, not a phone call. Trial Bolna accounts can only phone verified numbers.
- Reply delay in the dashboard leaves out network time and the 0.5 second listening pause, so the passenger's real wait is longer.
