// Local dashboard: npm start, then open http://localhost:3000. Only this computer can use it, so it can also place phone calls.
import { createServer } from 'node:http';
import { handle } from '../lib/app.js';

const PORT = Number(process.env.PORT) || 3000;
createServer((req, res) => {
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) { res.writeHead(403).end('Local access only'); return; }
  handle(req, res, { trusted: true, origin: `http://${req.headers.host}` });
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Indigo VoiceAssist dashboard: http://localhost:${PORT}`);
  if (!process.env.BOLNA_AGENT_ID) console.log('Bolna is not connected yet. Live data will appear after: npm run setup-agent');
});
