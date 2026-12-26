// End-to-end API tests against a real server on a temporary database: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'git-test-'));
const env = { ...process.env, DATA_DIR: dir, PORT: '4599', ADMIN_EMAIL: 'admin@test.local', ADMIN_PASSWORD: 'test-password-123', AUTH_LIMIT: '100', FORM_LIMIT: '100' };
const BASE = 'http://localhost:4599';
let server;

before(async () => {
  execFileSync('node', ['scripts/seed.js', '--demo'], { env, stdio: 'ignore' });
  server = spawn('node', ['server/index.js'], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { await fetch(`${BASE}/api/health`); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('server did not start');
});
after(() => { server.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

function client() {
  let cookie = '';
  return async (url, { method = 'GET', body, headers = {} } = {}) => {
    const form = body instanceof FormData;
    const res = await fetch(BASE + url, { method, headers: { 'X-Requested-With': 'git-web', cookie, ...(body && !form ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body && !form ? JSON.stringify(body) : body });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  };
}
const guest = client(), user = client(), admin = client();
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const item = (kind, id, qty = 1, install = 0) => ({ kind, id, qty, install });
const buyer = { name: 'Test Buyer', phone: '9876543210', fulfilment: 'pickup' };

test('catalogue and display finder', async () => {
  assert.equal((await guest('/api/categories')).data.length, 6);
  assert.equal((await guest('/api/products')).data.length, 6);
  assert.equal((await guest('/api/products?category=cables')).data.length, 1);
  const brand = (await guest('/api/brands')).data.find((b) => b.name === 'Demo Brand');
  const model = (await guest(`/api/brands/${brand.id}/models`)).data[0];
  assert.equal((await guest(`/api/models/${model.id}/displays`)).data.length, 2);
});

test('auth, roles and CSRF header', async () => {
  assert.equal((await guest('/api/admin/stats')).status, 401);
  assert.equal((await user('/api/auth/register', { method: 'POST', body: { name: 'U', email: 'u@test.local', password: 'password123', role: 'admin' } })).data.user.role, 'customer');
  assert.equal((await user('/api/admin/stats')).status, 403);
  assert.equal((await admin('/api/auth/login', { method: 'POST', body: { email: env.ADMIN_EMAIL, password: 'wrong-password' } })).status, 401);
  assert.equal((await admin('/api/auth/login', { method: 'POST', body: { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD } })).status, 200);
  assert.equal((await admin('/api/admin/stats')).status, 200);
  assert.equal((await user('/api/auth/logout', { method: 'POST', headers: { 'X-Requested-With': '' } })).status, 403);
});

test('orders use server prices, protect stock and restore it on cancel', async () => {
  const stock = async () => (await guest('/api/products/1')).data.stock;
  const bad = await guest('/api/orders', { method: 'POST', body: { ...buyer, phone: '123', items: [item('product', 1)] } });
  assert.equal(bad.status, 400); assert.ok(bad.data.fields.phone);
  assert.equal((await guest('/api/orders', { method: 'POST', body: { ...buyer, items: [item('product', 1, 11)] } })).status, 409);
  assert.equal((await guest('/api/orders', { method: 'POST', body: { ...buyer, items: [item('product', 1, 6), item('product', 1, 6)] } })).status, 409);
  assert.equal(await stock(), 10);
  const o = await user('/api/orders', { method: 'POST', body: { ...buyer, total: 1, items: [{ ...item('product', 1, 2), price: 1 }, item('display', 1, 1, 1)] } });
  assert.equal(o.status, 201); assert.equal(o.data.total, 200 + 1000 + 200); assert.equal(await stock(), 8);
  assert.equal((await user('/api/account/orders')).data.length, 1);
  assert.equal((await guest('/api/track/order', { method: 'POST', body: { number: o.data.number, phone: '9000000000' } })).status, 404);
  assert.equal((await guest('/api/track/order', { method: 'POST', body: { number: o.data.number, phone: buyer.phone } })).status, 200);
  assert.equal((await admin(`/api/admin/orders/${o.data.id}/status`, { method: 'PUT', body: { status: 'cancelled' } })).status, 200);
  assert.equal((await admin(`/api/admin/orders/${o.data.id}/status`, { method: 'PUT', body: { status: 'cancelled' } })).status, 409);
  assert.equal(await stock(), 10);
});

test('wishlist', async () => {
  assert.equal((await guest('/api/wishlist')).status, 401);
  await user('/api/wishlist/1', { method: 'PUT' });
  assert.equal((await user('/api/wishlist')).data.length, 1);
  await user('/api/wishlist/1', { method: 'DELETE' });
  assert.equal((await user('/api/wishlist')).data.length, 0);
});

test('repair booking, private photo and status flow', async () => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ name: 'Test', phone: '9876543210', brand: 'Demo', model: 'X', issue: 'Cracked screen', preferred_date: '2099-01-01', service_id: '1' })) fd.set(k, v);
  fd.set('image', new Blob([PNG], { type: 'image/png' }), 'a.png');
  const r = await guest('/api/repairs', { method: 'POST', body: fd });
  assert.equal(r.status, 201);
  const row = (await admin('/api/admin/repairs')).data[0];
  assert.equal((await guest(row.photo)).status, 401);
  assert.equal((await admin(row.photo)).status, 200);
  assert.equal((await admin(`/api/admin/repairs/${row.id}/status`, { method: 'PUT', body: { status: 'delivered' } })).status, 409);
  assert.equal((await admin(`/api/admin/repairs/${row.id}/status`, { method: 'PUT', body: { status: 'received', quote: 500 } })).status, 200);
  const t = await guest('/api/track/repair', { method: 'POST', body: { number: r.data.number, phone: '9876543210' } });
  assert.equal(t.data.status, 'received'); assert.equal(t.data.quote, 500);
});

test('admin CRUD, uploads, original-display guard, inventory, settings', async () => {
  const d = { model_id: 1, quality: 'Original (OEM)', price: 5, stock: 1, active: 1 };
  assert.equal((await admin('/api/admin/displays', { method: 'POST', body: d })).status, 400);
  assert.equal((await admin('/api/admin/displays', { method: 'POST', body: { ...d, original_verified: 1 } })).status, 201);
  const fd = new FormData();
  fd.set('category_id', '1'); fd.set('name', 'Upload test'); fd.set('active', '1');
  fd.set('image', new Blob(['<svg onload=alert(1)>'], { type: 'image/png' }), 'x.png');
  assert.equal((await admin('/api/admin/products', { method: 'POST', body: fd })).status, 400);
  fd.set('image', new Blob([PNG]), 'x.png');
  const p = await admin('/api/admin/products', { method: 'POST', body: fd });
  assert.equal(p.status, 201);
  assert.equal((await guest(p.data.image)).status, 200);
  assert.equal(p.data.price, null);
  assert.equal((await guest('/api/orders', { method: 'POST', body: { ...buyer, items: [item('product', p.data.id)] } })).status, 409);
  assert.equal((await admin(`/api/admin/products/${p.data.id}`, { method: 'PUT', body: { stock: 4 } })).data.name, 'Upload test');
  assert.equal((await admin(`/api/admin/products/${p.data.id}`, { method: 'DELETE' })).status, 200);
  assert.equal((await admin('/api/admin/brands/1', { method: 'DELETE' })).status, 200);
  assert.equal((await admin('/api/admin/categories/1', { method: 'DELETE' })).status, 409);
  assert.equal((await admin('/api/admin/inventory/adjust', { method: 'POST', body: { kind: 'product', id: 1, change: -999, reason: 'x' } })).status, 400);
  assert.equal((await admin('/api/admin/inventory/adjust', { method: 'POST', body: { kind: 'product', id: 1, change: 5, reason: 'delivery' } })).status, 200);
  assert.equal((await admin('/api/admin/settings', { method: 'PUT', body: { whatsapp: 'abc' } })).status, 400);
  assert.equal((await admin('/api/admin/settings', { method: 'PUT', body: { whatsapp: '919000000000' } })).data.whatsapp, '919000000000');
});
