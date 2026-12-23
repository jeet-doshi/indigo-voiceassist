// Vercel entry point. Never trusted: the dashboard needs a password and calls need the access code.
import { handle } from '../lib/app.js';

export default (req, res) => handle(req, res, { trusted: false, origin: `https://${req.headers.host}` });
