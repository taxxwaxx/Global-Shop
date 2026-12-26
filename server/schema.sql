-- GLOBAL INDIA TELECOM database schema (SQLite). Money is stored in whole rupees.
-- A NULL price means "price on request": the item cannot be ordered online.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone TEXT, password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settings ( key TEXT PRIMARY KEY, value TEXT NOT NULL );
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS brands (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS models (
  id INTEGER PRIMARY KEY, brand_id INTEGER NOT NULL REFERENCES brands(id),
  name TEXT NOT NULL COLLATE NOCASE, active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (brand_id, name)
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, category_id INTEGER NOT NULL REFERENCES categories(id),
  name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  price INTEGER CHECK (price IS NULL OR price > 0),
  mrp INTEGER CHECK (mrp IS NULL OR mrp > 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  warranty TEXT NOT NULL DEFAULT '', compatibility TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '', featured INTEGER NOT NULL DEFAULT 0,
  demo INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS displays (
  id INTEGER PRIMARY KEY, model_id INTEGER NOT NULL REFERENCES models(id),
  quality TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  price INTEGER CHECK (price IS NULL OR price > 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  warranty TEXT NOT NULL DEFAULT '',
  install_available INTEGER NOT NULL DEFAULT 1,
  install_fee INTEGER CHECK (install_fee IS NULL OR install_fee >= 0),
  original_verified INTEGER NOT NULL DEFAULT 0,
  image TEXT NOT NULL DEFAULT '', demo INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS repair_services (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
  price_from INTEGER CHECK (price_from IS NULL OR price_from > 0),
  duration TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS wishlist (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, product_id)
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, user_id INTEGER REFERENCES users(id),
  name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL DEFAULT '',
  fulfilment TEXT NOT NULL CHECK (fulfilment IN ('pickup','delivery')),
  address TEXT NOT NULL DEFAULT '', pincode TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
  subtotal INTEGER NOT NULL, install_total INTEGER NOT NULL DEFAULT 0,
  delivery_fee INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'placed', created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Names, prices and warranty are copied so later catalogue edits never rewrite past orders.
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('product','display')), ref_id INTEGER NOT NULL,
  name TEXT NOT NULL, unit_price INTEGER NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0),
  install INTEGER NOT NULL DEFAULT 0, install_fee INTEGER NOT NULL DEFAULT 0,
  warranty TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS repairs (
  id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, user_id INTEGER REFERENCES users(id),
  service_id INTEGER REFERENCES repair_services(id),
  name TEXT NOT NULL, phone TEXT NOT NULL, brand TEXT NOT NULL, model TEXT NOT NULL,
  issue TEXT NOT NULL, preferred_date TEXT NOT NULL, photo TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'booked', quote INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS repair_events (
  id INTEGER PRIMARY KEY, repair_id INTEGER NOT NULL REFERENCES repairs(id) ON DELETE CASCADE,
  status TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS stock_log (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL, ref_id INTEGER NOT NULL, change INTEGER NOT NULL,
  reason TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_products_cat ON products(category_id, active);
CREATE INDEX IF NOT EXISTS idx_displays_model ON displays(model_id, active);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
