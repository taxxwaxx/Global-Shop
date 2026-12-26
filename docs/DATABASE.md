# Database

The full schema is in [`server/schema.sql`](../server/schema.sql) and is applied automatically at start. The file is `data/store.db`.

| Table | Holds |
|---|---|
| users, sessions | accounts (scrypt password hashes), hashed session tokens |
| categories, products | accessory catalogue |
| brands → models → displays | display finder |
| repair_services, repairs, repair_events | repair booking and history |
| orders → order_items, order_events | orders; item name, price and warranty are copied at purchase |
| wishlist | saved products |
| stock_log | every stock movement |
| settings | business details and logo |

`CREATE TABLE IF NOT EXISTS` does not alter existing tables. If you later add a column, run an `ALTER TABLE` yourself.
