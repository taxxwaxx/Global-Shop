# API

Base path `/api`. JSON in and out. Every POST, PUT and DELETE must send `X-Requested-With: git-web`.
Sign-in uses an httpOnly cookie `git_session` (7 days).
Errors: `{ "error": "message", "fields": { "name": "problem" } }` with 400, 401, 403, 404, 409, 413, 429 or 500.
Phone numbers are 10-digit Indian mobiles. Money is whole rupees.

## Public
| Method | Path | Body / query |
|---|---|---|
| GET | /health | |
| GET | /settings, /categories, /brands, /repair-services | |
| GET | /products | `q, category (slug), sort (price_asc, price_desc, name), featured=1, instock=1` (max 200) |
| GET | /products/:id | |
| GET | /brands/:id/models | |
| GET | /models/:id/displays | |
| POST | /cart/quote | `{ items: [{ kind: "product"\|"display", id, qty (1-20), install: 0\|1 }] }` |
| POST | /orders | `name, phone, email?, fulfilment: "pickup"\|"delivery", address, pincode, notes?, items` |
| POST | /track/order, /track/repair | `number, phone` |
| POST | /repairs | multipart: `name, phone, brand, model, service_id?, issue, preferred_date (YYYY-MM-DD), image?` |

Example:
```
POST /api/orders
{"name":"A Customer","phone":"9876543210","fulfilment":"pickup","items":[{"kind":"product","id":1,"qty":2,"install":0}]}
-> 201 {"number":"ORD-…","status":"placed","total":200,"items":[…],"events":[…]}
```

## Accounts
| Method | Path | Body |
|---|---|---|
| POST | /auth/register | `name, email, phone?, password (8+)` |
| POST | /auth/login | `email, password` |
| POST | /auth/logout | |
| GET | /auth/me | |
| POST | /auth/password | `current, password` (signs out other devices) |
| GET | /account/orders, /account/repairs, /wishlist | signed in |
| PUT, DELETE | /wishlist/:productId | signed in |

## Admin (administrator only)
`GET, POST /admin/{resource}` and `PUT, DELETE /admin/{resource}/:id`.
POST and PUT accept JSON or multipart (file field `image`). PUT changes only the fields sent.

| Resource | Fields |
|---|---|
| products | category_id, name, description, price, mrp, stock, warranty, compatibility, featured, demo, active, image |
| displays | model_id, quality, description, price, stock, warranty, install_available, install_fee, original_verified, demo, active, image |
| brands | name, active |
| models | brand_id, name, active |
| categories | name, slug, description, sort |
| repair-services | name, description, price_from, duration, active |

On POST, send `active: 1` for the item to be visible.

| Method | Path | Body |
|---|---|---|
| GET | /admin/stats, /admin/inventory, /admin/orders, /admin/repairs, /admin/customers, /admin/meta | |
| POST | /admin/inventory/adjust | `kind, id, change, reason` |
| PUT | /admin/orders/:id/status | `status, note?` |
| PUT | /admin/repairs/:id/status | `status?, quote?, note?` |
| GET | /admin/repairs/:id/photo | |
| PUT | /admin/settings | any setting key; file field `image` sets the logo |

## Limits
Sign-in, register and password change: 20 requests per 15 minutes per IP. Orders, repairs and tracking: 30.
