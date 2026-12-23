# Indigo VoiceAssist

A voice agent that calls passengers whose flight was cancelled, verifies them, and rebooks or refunds them. It speaks English and Hindi. A dashboard shows what happened on every call, and a mobile page lets anyone with the link talk to it.

Student project for Mesa School, using a mock API and mock data. Not affiliated with or endorsed by IndiGo.

| What | Where |
|---|---|
| Agent prompt | [agent/system-prompt.md](agent/system-prompt.md), [Hindi style](agent/hindi-style.md) |
| Voice, model and timing settings | [agent/config.js](agent/config.js) |
| Tool JSON | [agent/tools](agent/tools) |
| Architecture diagram and known limits | [docs/architecture.md](docs/architecture.md) |
| Product requirements | [PRD.md](PRD.md) |
| Eval set and test log | [tests/eval-set.md](tests/eval-set.md), [tests/test-log.md](tests/test-log.md) |

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer. There is nothing to install.

1. Copy `.env.example` to `.env` and fill in the keys. Never commit `.env`.
2. Create the agent in Bolna. Run this again after changing anything in `agent/`:
   ```
   npm run setup-agent
   ```
3. Start it, then open http://localhost:3000 for the dashboard and http://localhost:3000/call to talk to the agent:
   ```
   npm start
   ```

## Put it online with Vercel

1. In Vercel, add these settings for Production: `MESA_API_KEY`, `MESA_BASE_URL`, `BOLNA_API_KEY`, `BOLNA_AGENT_ID`, `MAX_CALLS_PER_DAY`.
2. Deploy:
   ```
   npx vercel deploy --prod
   ```

Anyone with the link can view the dashboard and make a web call. They can also ask for a call on a +91 mobile, but a Bolna trial account only rings numbers verified in it. `MAX_CALLS_PER_DAY` (60) and `MAX_PHONE_CALLS_PER_DAY` (10) limit calls. Changing settings works only on the local version.

## Check it

- `npm test` checks the airline API, agent setup, dashboard calculations and access rules.
- `npm run call-report` compares the latest call with the first one: speaking time, repeats, delays.

Voice behaviour is tested with real calls and recorded in the test log.
