// npm run seed         -> categories, common brands, repair service names, first admin
// npm run seed -- --demo -> also adds clearly labelled DEMO items for trying the site
import { get, run, hashPassword } from '../server/db.js';

const categories = [
  ['Back Covers & Pouches', 'back-covers-pouches'], ['Screen Guards & Tempered Glass', 'screen-guards'],
  ['Chargers', 'chargers'], ['Cables', 'cables'], ['Back Stickers & Skins', 'skins'], ['Earphones & Adapters', 'earphones-adapters'],
];
categories.forEach(([name, slug], i) => run('INSERT OR IGNORE INTO categories (name,slug,sort) VALUES (?,?,?)', name, slug, i));
for (const b of ['Apple', 'Samsung', 'Xiaomi', 'Redmi', 'Realme', 'OPPO', 'vivo', 'OnePlus', 'Motorola', 'POCO'])
  run('INSERT OR IGNORE INTO brands (name) VALUES (?)', b);
if (!get('SELECT 1 FROM repair_services'))
  for (const n of ['Display replacement', 'Battery replacement', 'Charging port repair', 'Speaker or microphone repair', 'Software issue', 'Other / not sure'])
    run('INSERT INTO repair_services (name) VALUES (?)', n);

const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (get("SELECT 1 FROM users WHERE role='admin'")) console.log('Admin account already exists.');
else if (ADMIN_EMAIL && ADMIN_PASSWORD && ADMIN_PASSWORD.length >= 10) {
  run("INSERT INTO users (name,email,password_hash,role) VALUES ('Admin',?,?,'admin')", ADMIN_EMAIL, hashPassword(ADMIN_PASSWORD));
  console.log(`Admin created: ${ADMIN_EMAIL}`);
} else console.log('No admin yet. Set ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters) in .env, then run "npm run seed" again.');

if (process.argv.includes('--demo') && !get('SELECT 1 FROM products WHERE demo = 1')) {
  categories.forEach(([name, slug], i) => {
    const c = get('SELECT id FROM categories WHERE slug = ?', slug);
    run(`INSERT INTO products (category_id,name,description,price,stock,featured,demo) VALUES (?,?,?,?,?,?,1)`,
      c.id, `DEMO item: ${name}`, 'Placeholder for testing. Replace with a real product before launch.', (i + 1) * 100, 10, i < 4 ? 1 : 0);
  });
  run("INSERT OR IGNORE INTO brands (name) VALUES ('Demo Brand')");
  const b = get("SELECT id FROM brands WHERE name='Demo Brand'");
  run("INSERT OR IGNORE INTO models (brand_id,name) VALUES (?, 'Demo Model')", b.id);
  const m = get('SELECT id FROM models WHERE brand_id = ?', b.id);
  for (const [q, price, fee] of [['Aftermarket LCD (In-Cell)', 1000, 200], ['OEM-equivalent', 2000, 200]])
    run("INSERT INTO displays (model_id,quality,description,price,stock,install_fee,demo) VALUES (?,?,'Placeholder for testing.',?,5,?,1)", m.id, q, price, fee);
  console.log('Demo items added. Delete them in Admin before launch.');
}
console.log('Seed complete.');
