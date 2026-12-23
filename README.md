# Indigo VoiceAssist

A voice agent that calls passengers whose flight was cancelled, verifies them, and rebooks or refunds them. It speaks English and Hindi. A dashboard shows what happened on every call.

Student project for Mesa School, using a mock API and mock data. Not affiliated with or endorsed by IndiGo.

| What | Where |
|---|---|
| Agent prompt | [agent/system-prompt.md](agent/system-prompt.md), [Hindi style](agent/hindi-style.md) |
| Tool JSON | [agent/tools](agent/tools) |
| Architecture diagram and known limits | [docs/architecture.md](docs/architecture.md) |
| Eval set | [tests/eval-set.md](tests/eval-set.md) |
| Test log | [tests/test-log.md](tests/test-log.md) |
| Requirements | [PRD.md](PRD.md) |

## Run it

You need [Node.js](https://nodejs.org) 22 or newer. There is nothing to install.

1. Copy `.env.example` to `.env` and fill in the keys. Never commit `.env`.
2. Create the agent in Bolna. Run this again after changing anything in `agent/`:
   ```
   npm run setup-agent
   ```
3. Start the dashboard, then open http://localhost:3000:
   ```
   npm start
   ```

Run the automated checks with `npm test`. They cover the airline API, the agent setup and the dashboard's calculations. Voice behaviour is tested with real calls and recorded in the test log.
