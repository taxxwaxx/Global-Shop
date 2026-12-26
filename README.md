# GLOBAL INDIA TELECOM

Online shop, display finder and repair booking. React + Tailwind front end, Node + Express back end, SQLite database.

## Run it on Windows
1. Install Node.js 22.13 or newer from https://nodejs.org
2. Unzip the project, open a terminal in the `git-telecom` folder, then run:

```
npm install
copy .env.example .env
notepad .env          (set ADMIN_EMAIL and ADMIN_PASSWORD)
npm run seed -- --demo
npm run build
npm start
```

3. Open http://localhost:4000 and sign in with your admin email. The Admin link appears in the menu.

On macOS or Linux use `cp` instead of `copy`. Leave out `-- --demo` to start without test items.
An "ExperimentalWarning: SQLite" message from Node is expected on Node 22.

For development, run `npm run dev` and, in a second terminal, `npm run dev:web` (http://localhost:5173).
Run `npm test` for the API tests.

## Before launch (in Admin)
- [ ] **Settings → Official logo**: upload your logo (PNG, JPG or WEBP, up to 3 MB). It is displayed as uploaded. A dark or transparent-background version suits the navy header.
- [ ] Phone, WhatsApp number (e.g. `91` + 10 digits), email, address, hours, map link, GSTIN
- [ ] Warranty and returns policies (write what you actually offer)
- [ ] Delivery on/off and fee
- [ ] Delete the DEMO products and displays, then the Demo Model and Demo Brand
- [ ] Add your real products, models and displays with photos, prices and stock
- [ ] Repair service descriptions and starting prices

## How things work
- **Prices**: whole rupees. A blank price shows "Price on request" and cannot be ordered online.
- **Display quality**: fixed list. "Original (OEM)" is refused unless you tick that you hold supplier proof.
- **Compatibility**: only what you enter. The site never guesses which parts fit.
- **Stock**: reduced when an order is placed; returned if you cancel it.
- **WhatsApp**: opens a pre-filled message. It does not create an order in the system or reserve stock.
- **Order flow**: placed → confirmed → ready or shipped → completed (or cancelled).
- **Repair flow**: booked → received → diagnosing → awaiting approval → repairing → ready → delivered.

## Not included
Online payment, email/SMS notifications, "forgot password", GST invoices, and online cancellation by customers.
Customers pay at pickup or on delivery. Confirm each order by phone, as anyone can place a pay-later order.

## Project layout
```
server/    Express API, authentication, schema.sql
client/    React app
scripts/   seed.js
test/      API tests
docs/      API.md, DATABASE.md, DEPLOYMENT.md
data/      database and uploaded images (created on first run; back this up)
```
