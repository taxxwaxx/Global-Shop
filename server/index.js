import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, UPLOAD_DIR, get, all, getSettings } from './db.js';
import { loadUser, authRouter } from './auth.js';
import { shop } from './shop.js';
import { admin } from './admin.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);
const SITE = (process.env.SITE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));

app.use(helmet({
  contentSecurityPolicy: { directives: { 'img-src': ["'self'", 'data:', 'blob:'], 'upgrade-insecure-requests': process.env.COOKIE_SECURE === '1' ? [] : null } },
}));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

// Repair photos are private: only images used by the catalogue or the logo are public.
app.get('/uploads/:name', (req, res) => {
  const url = `/uploads/${path.basename(req.params.name)}`;
  const isPublic = get('SELECT 1 FROM products WHERE image = ? UNION SELECT 1 FROM displays WHERE image = ? UNION SELECT 1 FROM settings WHERE key = \'logo\' AND value = ?', url, url, url);
  const file = path.join(UPLOAD_DIR, path.basename(req.params.name));
  if (!isPublic || !fs.existsSync(file)) return res.status(404).end();
  res.sendFile(file);
});

// CSRF defence: state-changing calls must carry a custom header, which cross-site forms cannot set.
app.use('/api', (req, res, next) => {
  if (!['GET', 'HEAD'].includes(req.method) && req.get('X-Requested-With') !== 'git-web') return res.status(403).json({ error: 'Request blocked' });
  req.body ??= {};
  next();
});
app.use('/api', loadUser);
app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', authRouter);
app.use('/api/admin', admin);
app.use('/api', shop);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

/* ---------- SEO ---------- */
const PAGES = {
  '/': ['Mobile Accessories, Displays & Repair', 'Shop mobile accessories, find replacement displays and book phone repairs.'],
  '/shop': ['Mobile Accessories Shop', 'Back covers, tempered glass, chargers, cables, skins, earphones and adapters.'],
  '/find-mobile-display': ['Find Your Mobile Display', 'Select your phone brand and model to see replacement display options, price and stock.'],
  '/repairs': ['Mobile Repair Booking', 'Book a mobile phone repair and track its progress.'],
  '/track': ['Track Order or Repair', 'Check the status of your order or repair.'],
  '/contact': ['Contact Us', 'Contact details, address and opening hours.'],
};
app.get('/robots.txt', (_req, res) => res.type('text').send(`User-agent: *\nDisallow: /admin\nDisallow: /account\nDisallow: /cart\nDisallow: /api\nSitemap: ${SITE}/sitemap.xml\n`));
app.get('/sitemap.xml', (_req, res) => {
  const urls = [...Object.keys(PAGES), ...all('SELECT id FROM products WHERE active = 1 AND demo = 0').map((p) => `/product/${p.id}`)];
  res.type('xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${SITE}${u}</loc></url>`).join('')}</urlset>`);
});

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dist = path.join(ROOT, 'dist');
app.use(express.static(dist, { index: false }));
app.get('*', (req, res) => {
  const index = path.join(dist, 'index.html');
  if (!fs.existsSync(index)) return res.status(503).send('Run "npm run build" first.');
  const s = getSettings();
  let page = PAGES[req.path], status = 200;
  const m = req.path.match(/^\/product\/(\d+)$/);
  if (m) {
    const p = get('SELECT name, description FROM products WHERE id = ? AND active = 1', Number(m[1]));
    if (p) page = [p.name, p.description.slice(0, 155)]; else status = 404;
  } else if (!page && !/^\/(cart|wishlist|login|account|admin)(\/|$)/.test(req.path)) status = 404;
  const [title, desc] = page || [s.business_name, s.tagline];
  const full = `${title} | ${s.business_name}`;
  const ld = { '@context': 'https://schema.org', '@type': 'MobilePhoneStore', name: s.business_name, url: SITE, ...(s.phone && { telephone: s.phone }), ...(s.address && { address: s.address }) };
  const head = `<title>${esc(full)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(SITE + req.path)}"><meta property="og:title" content="${esc(full)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${esc(SITE + req.path)}"><script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
  res.status(status).send(fs.readFileSync(index, 'utf8').replace(/<title>.*<\/title>/, () => head));
});

app.use((err, _req, res, _next) => {
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : err.name === 'MulterError' ? 400 : 500);
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Something went wrong' : err.code === 'LIMIT_FILE_SIZE' ? 'Image must be 3 MB or smaller' : err.message, fields: err.fields });
});

app.listen(PORT, () => console.log(`GLOBAL INDIA TELECOM running at ${SITE}`));
