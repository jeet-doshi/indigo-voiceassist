// Vercel entry point. Never trusted: visitors can view and make web calls, but not ring phones or change settings.
import { handle } from '../lib/app.js';

export default (req, res) => handle(req, res, { trusted: false, origin: `https://${req.headers.host}` });
