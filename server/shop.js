import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { all, get, run, tx, getSettings } from './db.js';
import { validate, fail, code, upload, saveImage } from './util.js';
import { requireUser } from './auth.js';

export const shop = Router();
const formLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: Number(process.env.FORM_LIMIT || 30), standardHeaders: true, legacyHeaders: false, message: { error: 'Too many requests. Please try again later.' } });

const PRODUCT = `SELECT p.*, c.name AS category, c.slug AS category_slug FROM products p JOIN categories c ON c.id = p.category_id WHERE p.active = 1`;
const DISPLAY = `SELECT d.*, m.name AS model, b.name AS brand FROM displays d JOIN models m ON m.id = d.model_id JOIN brands b ON b.id = m.brand_id WHERE d.active = 1 AND m.active = 1 AND b.active = 1`;

shop.get('/settings', (_req, res) => res.json(getSettings()));
shop.get('/categories', (_req, res) => res.json(all('SELECT * FROM categories ORDER BY sort, name')));

shop.get('/products', (req, res) => {
  const where = [], p = [];
  const q = String(req.query.q || '').trim().slice(0, 80);
  if (req.query.category) { where.push('c.slug = ?'); p.push(String(req.query.category)); }
  if (q) { where.push('(p.name LIKE ? OR p.description LIKE ? OR p.compatibility LIKE ?)'); p.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (req.query.featured) where.push('p.featured = 1');
  if (req.query.instock) where.push('p.stock > 0');
  const order = { price_asc: 'p.price IS NULL, p.price ASC', price_desc: 'p.price DESC', name: 'p.name' }[req.query.sort] || 'p.id DESC';
  res.json(all(`${PRODUCT} ${where.map((w) => `AND ${w}`).join(' ')} ORDER BY ${order} LIMIT 200`, ...p));
});
shop.get('/products/:id', (req, res) => res.json(get(`${PRODUCT} AND p.id = ?`, Number(req.params.id) || 0) || fail(404, 'Product not found')));

shop.get('/brands', (_req, res) => res.json(all('SELECT id, name FROM brands WHERE active = 1 ORDER BY name')));
shop.get('/brands/:id/models', (req, res) => res.json(all('SELECT id, name FROM models WHERE brand_id = ? AND active = 1 ORDER BY name', Number(req.params.id) || 0)));
shop.get('/models/:id/displays', (req, res) => res.json(all(`${DISPLAY} AND d.model_id = ? ORDER BY d.price IS NULL, d.price`, Number(req.params.id) || 0)));
shop.get('/repair-services', (_req, res) => res.json(all('SELECT * FROM repair_services WHERE active = 1 ORDER BY id')));

// Many model names already start with the brand ("POCO X7"), so do not print it twice.
const phoneName = (brand, model) => (model.toLowerCase().startsWith(brand.toLowerCase()) ? model : `${brand} ${model}`);

// Covers and pouches with no "Compatible models" text are sold for the model the customer picks.
const needsModel = (p) => /cover|pouch/i.test(p.category_slug) && !p.compatibility;

/* ---------- Cart pricing: the server is the only source of price and stock ---------- */
function priceCart(items) {
  if (!Array.isArray(items) || items.length > 50) fail(400, 'Invalid cart');
  const merged = new Map();
  for (const it of items) {
    const d = validate(it, { kind: { type: 'enum', values: ['product', 'display'], required: true }, id: { type: 'int', min: 1, required: true }, qty: { type: 'int', min: 1, max: 20, required: true }, install: { type: 'bool' }, model_id: { type: 'int', min: 1, nullable: true } });
    const key = `${d.kind}:${d.id}:${d.install}:${d.model_id}`;
    if (merged.has(key)) merged.get(key).qty += d.qty; else merged.set(key, d);
  }
  const used = new Map(), lines = [];
  for (const it of merged.values()) {
    const row = it.kind === 'product' ? get(`${PRODUCT} AND p.id = ?`, it.id) : get(`${DISPLAY} AND d.id = ?`, it.id);
    const line = { ...it, available: 0, name: 'Unavailable item', price: null, install_fee: 0, warranty: '', image: '', problem: '' };
    if (!row) line.problem = 'No longer available';
    else {
      Object.assign(line, {
        name: it.kind === 'product' ? row.name : `${phoneName(row.brand, row.model)} display (${row.quality})`,
        price: row.price, warranty: row.warranty, image: row.image, available: row.stock,
      });
      const pickModel = it.kind === 'product' && needsModel(row);
      const phone = pickModel && get('SELECT b.name AS brand, m.name AS model FROM models m JOIN brands b ON b.id = m.brand_id WHERE m.id = ? AND m.active = 1 AND b.active = 1', it.model_id);
      if (phone) line.name += ` for ${phoneName(phone.brand, phone.model)}`;
      const k = `${it.kind}:${it.id}`;
      used.set(k, (used.get(k) || 0) + it.qty);
      if (row.price === null) line.problem = 'Price on request. Please enquire on WhatsApp.';
      else if (used.get(k) > row.stock) line.problem = row.stock ? `Only ${row.stock} in stock` : 'Out of stock';
      if (pickModel && !phone) line.problem = 'Remove this item, then add it again and choose your phone model';
      if (it.install) {
        if (it.kind !== 'display' || !row.install_available || row.install_fee === null) line.problem = 'Installation cannot be booked online for this item';
        else line.install_fee = row.install_fee;
      }
    }
    lines.push(line);
  }
  const subtotal = lines.reduce((s, l) => s + (l.price || 0) * l.qty, 0);
  const install_total = lines.reduce((s, l) => s + l.install_fee * l.qty, 0);
  return { lines, subtotal, install_total, ok: lines.length > 0 && lines.every((l) => !l.problem) };
}
shop.post('/cart/quote', (req, res) => res.json(priceCart(req.body.items)));

const events = (table, col, id) => all(`SELECT status, note, created_at FROM ${table} WHERE ${col} = ? ORDER BY id`, id);
const orderView = (o) => ({ ...o, user_id: undefined, items: all('SELECT * FROM order_items WHERE order_id = ?', o.id), events: events('order_events', 'order_id', o.id) });
const repairView = (r) => ({ ...r, user_id: undefined, photo: undefined, events: events('repair_events', 'repair_id', r.id) });

shop.post('/orders', formLimit, (req, res) => {
  const d = validate(req.body, {
    name: { required: true, max: 80 }, phone: { type: 'phone', required: true }, email: { type: 'email' },
    fulfilment: { type: 'enum', values: ['pickup', 'delivery'], required: true },
    address: { max: 400 }, pincode: { max: 6 }, notes: { max: 500 },
  });
  const s = getSettings();
  if (d.fulfilment === 'delivery') {
    if (s.delivery_enabled !== '1') fail(400, 'Delivery is not available right now. Choose store pickup.');
    if (d.address.length < 10) fail(400, 'Please check the highlighted fields', { address: 'Enter your full address' });
    if (!/^[1-9]\d{5}$/.test(d.pincode)) fail(400, 'Please check the highlighted fields', { pincode: 'Enter a 6-digit PIN code' });
  }
  const number = tx(() => {
    const q = priceCart(req.body.items);
    if (!q.ok) fail(409, q.lines.find((l) => l.problem)?.problem || 'Your cart is empty');
    const fee = d.fulfilment === 'delivery' ? Number(s.delivery_fee) || 0 : 0;
    const number = code('ORD');
    const id = Number(run(`INSERT INTO orders (number,user_id,name,phone,email,fulfilment,address,pincode,notes,subtotal,install_total,delivery_fee,total) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      number, req.user?.id ?? null, d.name, d.phone, d.email, d.fulfilment, d.address, d.pincode, d.notes, q.subtotal, q.install_total, fee, q.subtotal + q.install_total + fee).lastInsertRowid);
    for (const l of q.lines) {
      const table = l.kind === 'product' ? 'products' : 'displays';
      run(`UPDATE ${table} SET stock = stock - ? WHERE id = ?`, l.qty, l.id);
      run('INSERT INTO stock_log (kind,ref_id,change,reason) VALUES (?,?,?,?)', l.kind, l.id, -l.qty, `Order ${number}`);
      run('INSERT INTO order_items (order_id,kind,ref_id,name,unit_price,qty,install,install_fee,warranty) VALUES (?,?,?,?,?,?,?,?,?)',
        id, l.kind, l.id, l.name, l.price, l.qty, l.install, l.install_fee, l.warranty);
    }
    run("INSERT INTO order_events (order_id,status) VALUES (?, 'placed')", id);
    return number;
  });
  res.status(201).json(orderView(get('SELECT * FROM orders WHERE number = ?', number)));
});

shop.post('/track/order', formLimit, (req, res) => {
  const d = validate(req.body, { number: { required: true, max: 20 }, phone: { type: 'phone', required: true } });
  const o = get('SELECT * FROM orders WHERE number = ? AND phone = ?', d.number.toUpperCase(), d.phone) || fail(404, 'No order matches that number and phone');
  res.json(orderView(o));
});

shop.post('/repairs', formLimit, upload.single('image'), (req, res) => {
  const d = validate(req.body, {
    name: { required: true, max: 80 }, phone: { type: 'phone', required: true },
    brand: { required: true, max: 60 }, model: { required: true, max: 80 },
    service_id: { type: 'int', min: 1, nullable: true }, issue: { required: true, min: 5, max: 1000 },
    preferred_date: { type: 'date', required: true },
  });
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  if (d.preferred_date < today) fail(400, 'Please check the highlighted fields', { preferred_date: 'Choose today or a later date' });
  if (d.service_id && !get('SELECT 1 FROM repair_services WHERE id = ? AND active = 1', d.service_id)) fail(400, 'Choose a listed service', { service_id: 'Not available' });
  const photo = saveImage(req.file) || '';
  const number = code('REP');
  const id = run('INSERT INTO repairs (number,user_id,service_id,name,phone,brand,model,issue,preferred_date,photo) VALUES (?,?,?,?,?,?,?,?,?,?)',
    number, req.user?.id ?? null, d.service_id, d.name, d.phone, d.brand, d.model, d.issue, d.preferred_date, photo).lastInsertRowid;
  run("INSERT INTO repair_events (repair_id,status) VALUES (?, 'booked')", id);
  res.status(201).json(repairView(get('SELECT * FROM repairs WHERE id = ?', id)));
});

shop.post('/track/repair', formLimit, (req, res) => {
  const d = validate(req.body, { number: { required: true, max: 20 }, phone: { type: 'phone', required: true } });
  const r = get('SELECT * FROM repairs WHERE number = ? AND phone = ?', d.number.toUpperCase(), d.phone) || fail(404, 'No repair matches that number and phone');
  res.json(repairView(r));
});

/* ---------- Signed-in customer ---------- */
shop.get('/account/orders', requireUser, (req, res) => res.json(all('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC', req.user.id).map(orderView)));
shop.get('/account/repairs', requireUser, (req, res) => res.json(all('SELECT * FROM repairs WHERE user_id = ? ORDER BY id DESC', req.user.id).map(repairView)));
shop.get('/wishlist', requireUser, (req, res) => res.json(all(`${PRODUCT} AND p.id IN (SELECT product_id FROM wishlist WHERE user_id = ?)`, req.user.id)));
shop.put('/wishlist/:id', requireUser, (req, res) => {
  const id = Number(req.params.id) || 0;
  if (!get('SELECT 1 FROM products WHERE id = ? AND active = 1', id)) fail(404, 'Product not found');
  run('INSERT OR IGNORE INTO wishlist (user_id, product_id) VALUES (?,?)', req.user.id, id);
  res.json({ ok: true });
});
shop.delete('/wishlist/:id', requireUser, (req, res) => {
  run('DELETE FROM wishlist WHERE user_id = ? AND product_id = ?', req.user.id, Number(req.params.id) || 0);
  res.json({ ok: true });
});
