// Vercel entry point. Never trusted: visitors can view and start a limited number of calls, but not change settings.
import { handle } from '../lib/app.js';

export default (req, res) => handle(req, res, { trusted: false, origin: `https://${req.headers.host}` });
