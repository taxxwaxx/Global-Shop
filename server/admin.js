import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { all, get, run, tx, getSettings, SETTING_DEFAULTS, UPLOAD_DIR } from './db.js';
import { validate, fail, upload, saveImage } from './util.js';
import { requireAdmin } from './auth.js';

export const admin = Router();
admin.use(requireAdmin);

const text = (max, required = false) => ({ max, required });
const bool = { type: 'bool' };
const money = { type: 'int', min: 1, nullable: true };
const count = { type: 'int', min: 0 };
export const QUALITIES = ['Original (OEM)', 'OEM-equivalent', 'Aftermarket OLED', 'Aftermarket AMOLED', 'Aftermarket LCD (In-Cell)', 'Aftermarket LCD (TFT)'];

const RESOURCES = {
  products: { image: true, rules: { category_id: { type: 'int', min: 1, required: true }, name: text(140, true), description: text(2000), price: money, mrp: money, stock: count, warranty: text(200), compatibility: text(500), featured: bool, demo: bool, active: bool } },
  displays: { image: true, rules: { model_id: { type: 'int', min: 1, required: true }, quality: { type: 'enum', values: QUALITIES, required: true }, description: text(1000), price: money, stock: count, warranty: text(200), install_available: bool, install_fee: { type: 'int', min: 0, nullable: true }, original_verified: bool, demo: bool, active: bool } },
  brands: { rules: { name: text(60, true), active: bool } },
  models: { rules: { brand_id: { type: 'int', min: 1, required: true }, name: text(80, true), active: bool } },
  categories: { rules: { name: text(80, true), slug: text(80, true), description: text(300), sort: count } },
  'repair-services': { table: 'repair_services', rules: { name: text(100, true), description: text(500), price_from: money, duration: text(80), active: bool } },
};

function check(name, row) {
  if (name === 'displays' && row.quality === 'Original (OEM)' && !row.original_verified)
    fail(400, 'A display can be listed as Original only after you confirm you hold supplier proof', { original_verified: 'Confirm proof, or choose another quality' });
  if (name === 'categories' && !/^[a-z0-9-]+$/.test(row.slug)) fail(400, 'Check the slug', { slug: 'Use lowercase letters, numbers and hyphens' });
  if (name === 'products' && row.mrp !== null && row.price !== null && row.mrp < row.price) fail(400, 'MRP cannot be lower than the selling price', { mrp: 'Lower than price' });
}
function dbError(e) {
  if (/UNIQUE/.test(e.message)) fail(409, 'That entry already exists');
  if (/FOREIGN KEY/.test(e.message)) fail(409, 'This item is linked to other records. Delete those first, or mark it inactive.');
  throw e;
}

for (const [name, cfg] of Object.entries(RESOURCES)) {
  const table = cfg.table || name;
  admin.get(`/${name}`, (_req, res) => res.json(all(`SELECT * FROM ${table} ORDER BY id DESC`)));
  admin.post(`/${name}`, upload.single('image'), (req, res) => {
    const d = validate(req.body, cfg.rules);
    check(name, d);
    if (cfg.image) d.image = saveImage(req.file) || '';
    const cols = Object.keys(d);
    let id;
    try { id = run(`INSERT INTO ${table} (${cols}) VALUES (${cols.map(() => '?')})`, ...Object.values(d)).lastInsertRowid; } catch (e) { dbError(e); }
    res.status(201).json(get(`SELECT * FROM ${table} WHERE id = ?`, id));
  });
  admin.put(`/${name}/:id`, upload.single('image'), (req, res) => {
    const id = Number(req.params.id) || 0;
    const old = get(`SELECT * FROM ${table} WHERE id = ?`, id) || fail(404, 'Not found');
    const d = validate(req.body, cfg.rules, { partial: true });
    check(name, { ...old, ...d });
    if (cfg.image && req.file) d.image = saveImage(req.file);
    if (Object.keys(d).length) {
      try { run(`UPDATE ${table} SET ${Object.keys(d).map((c) => `${c} = ?`)} WHERE id = ?`, ...Object.values(d), id); } catch (e) { dbError(e); }
    }
    res.json(get(`SELECT * FROM ${table} WHERE id = ?`, id));
  });
  admin.delete(`/${name}/:id`, (req, res) => {
    try { if (!run(`DELETE FROM ${table} WHERE id = ?`, Number(req.params.id) || 0).changes) fail(404, 'Not found'); } catch (e) { dbError(e); }
    res.json({ ok: true });
  });
}

admin.get('/stats', (_req, res) => {
  const n = (sql) => get(sql).n;
  res.json({
    orders_open: n("SELECT COUNT(*) n FROM orders WHERE status NOT IN ('completed','cancelled')"),
    repairs_open: n("SELECT COUNT(*) n FROM repairs WHERE status NOT IN ('delivered','cancelled')"),
    completed_sales: n("SELECT COALESCE(SUM(total),0) n FROM orders WHERE status = 'completed'"),
    customers: n("SELECT COUNT(*) n FROM users WHERE role = 'customer'"),
    low_stock: n('SELECT (SELECT COUNT(*) FROM products WHERE active=1 AND stock<=3) + (SELECT COUNT(*) FROM displays WHERE active=1 AND stock<=3) n'),
    demo_items: n('SELECT (SELECT COUNT(*) FROM products WHERE demo=1 AND active=1) + (SELECT COUNT(*) FROM displays WHERE demo=1 AND active=1) n'),
  });
});

admin.get('/inventory', (_req, res) => res.json({
  items: [
    ...all("SELECT 'product' kind, id, name, stock FROM products WHERE active = 1"),
    ...all("SELECT 'display' kind, d.id, b.name || ' ' || m.name || ' (' || d.quality || ')' name, d.stock FROM displays d JOIN models m ON m.id=d.model_id JOIN brands b ON b.id=m.brand_id WHERE d.active = 1"),
  ].sort((a, b) => a.stock - b.stock),
  log: all('SELECT * FROM stock_log ORDER BY id DESC LIMIT 50'),
}));
admin.post('/inventory/adjust', (req, res) => {
  const d = validate(req.body, { kind: { type: 'enum', values: ['product', 'display'], required: true }, id: { type: 'int', min: 1, required: true }, change: { type: 'int', min: -10000, max: 10000, required: true }, reason: text(200, true) });
  const table = d.kind === 'product' ? 'products' : 'displays';
  tx(() => {
    const row = get(`SELECT stock FROM ${table} WHERE id = ?`, d.id) || fail(404, 'Item not found');
    if (row.stock + d.change < 0) fail(400, 'Stock cannot go below zero', { change: `Current stock is ${row.stock}` });
    run(`UPDATE ${table} SET stock = stock + ? WHERE id = ?`, d.change, d.id);
    run('INSERT INTO stock_log (kind,ref_id,change,reason) VALUES (?,?,?,?)', d.kind, d.id, d.change, d.reason);
  });
  res.json({ ok: true });
});

// Allowed status moves. Cancelled and completed are final, so stock is never restored twice.
export const ORDER_FLOW = { placed: ['confirmed', 'cancelled'], confirmed: ['ready', 'shipped', 'cancelled'], ready: ['completed', 'cancelled'], shipped: ['completed', 'cancelled'], completed: [], cancelled: [] };
export const REPAIR_FLOW = { booked: ['received', 'cancelled'], received: ['diagnosing', 'cancelled'], diagnosing: ['awaiting_approval', 'repairing', 'cancelled'], awaiting_approval: ['repairing', 'cancelled'], repairing: ['ready', 'cancelled'], ready: ['delivered'], delivered: [], cancelled: [] };

admin.get('/orders', (_req, res) => res.json(all('SELECT * FROM orders ORDER BY id DESC LIMIT 500').map((o) => ({ ...o, next: ORDER_FLOW[o.status], items: all('SELECT * FROM order_items WHERE order_id = ?', o.id) }))));
admin.put('/orders/:id/status', (req, res) => {
  const d = validate(req.body, { status: text(30, true), note: text(300) });
  tx(() => {
    const o = get('SELECT * FROM orders WHERE id = ?', Number(req.params.id) || 0) || fail(404, 'Order not found');
    if (!ORDER_FLOW[o.status].includes(d.status)) fail(409, `An order that is ${o.status} cannot move to ${d.status}`);
    run('UPDATE orders SET status = ? WHERE id = ?', d.status, o.id);
    run('INSERT INTO order_events (order_id,status,note) VALUES (?,?,?)', o.id, d.status, d.note);
    if (d.status === 'cancelled') for (const l of all('SELECT * FROM order_items WHERE order_id = ?', o.id)) {
      const t = l.kind === 'product' ? 'products' : 'displays';
      if (run(`UPDATE ${t} SET stock = stock + ? WHERE id = ?`, l.qty, l.ref_id).changes)
        run('INSERT INTO stock_log (kind,ref_id,change,reason) VALUES (?,?,?,?)', l.kind, l.ref_id, l.qty, `Cancelled ${o.number}`);
    }
  });
  res.json({ ok: true });
});

admin.get('/repairs', (_req, res) => res.json(all('SELECT r.*, s.name service FROM repairs r LEFT JOIN repair_services s ON s.id = r.service_id ORDER BY r.id DESC LIMIT 500').map((r) => ({ ...r, next: REPAIR_FLOW[r.status], photo: r.photo ? `/api/admin/repairs/${r.id}/photo` : '' }))));
admin.put('/repairs/:id/status', (req, res) => {
  const d = validate(req.body, { status: text(30), note: text(300), quote: money });
  const r = get('SELECT * FROM repairs WHERE id = ?', Number(req.params.id) || 0) || fail(404, 'Repair not found');
  if (d.status && !REPAIR_FLOW[r.status].includes(d.status)) fail(409, `A repair that is ${r.status} cannot move to ${d.status}`);
  const status = d.status || r.status;
  run('UPDATE repairs SET status = ?, quote = ? WHERE id = ?', status, d.quote ?? r.quote, r.id);
  run('INSERT INTO repair_events (repair_id,status,note) VALUES (?,?,?)', r.id, status, d.note);
  res.json({ ok: true });
});
admin.get('/repairs/:id/photo', (req, res) => {
  const r = get('SELECT photo FROM repairs WHERE id = ?', Number(req.params.id) || 0);
  if (!r?.photo) fail(404, 'No photo');
  const file = path.join(UPLOAD_DIR, path.basename(r.photo));
  if (!fs.existsSync(file)) fail(404, 'No photo');
  res.sendFile(file);
});

admin.get('/customers', (_req, res) => res.json(all("SELECT id,name,email,phone,created_at FROM users WHERE role='customer' ORDER BY id DESC")));

admin.put('/settings', upload.single('image'), (req, res) => {
  const rules = Object.fromEntries(Object.keys(SETTING_DEFAULTS).filter((k) => k !== 'logo').map((k) => [k, text(k.endsWith('policy') ? 3000 : 300)]));
  const d = validate(req.body, rules, { partial: true });
  if (d.whatsapp && !/^\d{11,15}$/.test(d.whatsapp)) fail(400, 'Check the WhatsApp number', { whatsapp: 'Digits only, with country code, e.g. 91XXXXXXXXXX' });
  if (d.map_url && !/^https:\/\//.test(d.map_url)) fail(400, 'Check the map link', { map_url: 'Must start with https://' });
  if (d.delivery_fee !== undefined && !/^\d{0,6}$/.test(d.delivery_fee)) fail(400, 'Check the delivery fee', { delivery_fee: 'Whole rupees only' });
  if (d.delivery_enabled !== undefined) d.delivery_enabled = d.delivery_enabled === '1' ? '1' : '0';
  if (req.file) d.logo = saveImage(req.file);
  for (const [k, v] of Object.entries(d)) run('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', k, v);
  res.json(getSettings());
});
admin.get('/meta', (_req, res) => res.json({ qualities: QUALITIES }));
