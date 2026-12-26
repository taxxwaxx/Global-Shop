// Adds the phone models in phone-models.json. Safe to run again: existing entries are never changed.
// Android names come from Google's certified devices list (via github.com/androidtrackers/certified-android-devices,
// synced 25 Dec 2026). The iPhone list was compiled separately. Neither says which parts fit which phone.
import fs from 'node:fs';
import { get, run, tx } from '../server/db.js';

const data = JSON.parse(fs.readFileSync(new URL('./phone-models.json', import.meta.url), 'utf8'));
let added = 0;
tx(() => {
  for (const [brand, models] of Object.entries(data)) {
    run('INSERT OR IGNORE INTO brands (name) VALUES (?)', brand);
    const { id } = get('SELECT id FROM brands WHERE name = ?', brand);
    for (const name of models) added += Number(run('INSERT OR IGNORE INTO models (brand_id, name) VALUES (?, ?)', id, name).changes);
  }
});
console.log(`Added ${added} phone models.`);
