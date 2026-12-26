import crypto from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { get, run, hashPassword, checkPassword } from './db.js';
import { validate, fail } from './util.js';

const COOKIE = 'git_session';
const TTL = 7 * 24 * 3600 * 1000;
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });
const DUMMY = hashPassword('not-a-real-password');

function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  run('DELETE FROM sessions WHERE expires_at < ?', Date.now());
  run('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)', sha(token), userId, Date.now() + TTL);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE === '1', maxAge: TTL });
}

export function loadUser(req, _res, next) {
  const t = req.cookies?.[COOKIE];
  if (t) req.user = get('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?', sha(t), Date.now());
  next();
}
export const requireUser = (req, _res, next) => (req.user ? next() : fail(401, 'Please sign in'));
export const requireAdmin = (req, _res, next) => (req.user?.role === 'admin' ? next() : fail(req.user ? 403 : 401, 'Administrator access required'));

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: Number(process.env.AUTH_LIMIT || 20), standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Try again in 15 minutes.' } });

export const authRouter = Router();
authRouter.get('/me', (req, res) => res.json({ user: req.user ? publicUser(req.user) : null }));

authRouter.post('/register', limiter, (req, res) => {
  const d = validate(req.body, {
    name: { required: true, max: 80 }, email: { type: 'email', required: true },
    phone: { type: 'phone' }, password: { required: true, min: 8, max: 100 },
  });
  if (get('SELECT 1 FROM users WHERE email = ?', d.email)) fail(409, 'An account with this email already exists', { email: 'Already registered' });
  const r = run('INSERT INTO users (name,email,phone,password_hash) VALUES (?,?,?,?)', d.name, d.email, d.phone, hashPassword(d.password));
  startSession(res, Number(r.lastInsertRowid));
  res.status(201).json({ user: publicUser(get('SELECT * FROM users WHERE id = ?', r.lastInsertRowid)) });
});

authRouter.post('/login', limiter, (req, res) => {
  const d = validate(req.body, { email: { type: 'email', required: true }, password: { required: true, max: 100 } });
  const u = get('SELECT * FROM users WHERE email = ?', d.email);
  const ok = checkPassword(d.password, u?.password_hash || DUMMY);
  if (!u || !ok) fail(401, 'Email or password is incorrect');
  startSession(res, u.id);
  res.json({ user: publicUser(u) });
});

authRouter.post('/logout', (req, res) => {
  const t = req.cookies?.[COOKIE];
  if (t) run('DELETE FROM sessions WHERE token_hash = ?', sha(t));
  res.clearCookie(COOKIE).json({ ok: true });
});

authRouter.post('/password', requireUser, limiter, (req, res) => {
  const d = validate(req.body, { current: { required: true, max: 100 }, password: { required: true, min: 8, max: 100 } });
  if (!checkPassword(d.current, req.user.password_hash)) fail(400, 'Current password is incorrect', { current: 'Incorrect' });
  run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(d.password), req.user.id);
  run('DELETE FROM sessions WHERE user_id = ?', req.user.id);
  startSession(res, req.user.id);
  res.json({ ok: true });
});
