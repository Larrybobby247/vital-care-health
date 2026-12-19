# Vital Care Health — website, customer portal and administration platform

One connected application: a public marketing site, a customer portal at `/portal`, an admin
workspace at `/admin`, and an agent workspace at `/agent`. All four use one Express API and one
SQLite database, so data changes are visible everywhere immediately.

> **Demo environment.** Every policy, payment, claim, notification and document is fictional and
> labelled as simulated. No insurer, payment provider, email, SMS, storage, e-signature or identity
> service is connected. Nothing here is an offer of insurance.

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | React 18 + Vite + React Router + Tailwind CSS v4 + Lucide icons + Recharts |
| Backend | Node.js + Express (REST, cookies, JWT sessions) |
| Database | SQLite through `better-sqlite3` (modular SQL, easy to port to PostgreSQL) |
| Hosting | Any Node host; `render.yaml` gives a one-click Render demo |
| Auth | HTTP-only session cookie, JWT, bcrypt password hashing, role permissions |
| Files | Private storage adapter boundary (demo returns labelled placeholders) |

## Run it

```bash
npm install
cp .env.example .env      # optional for local demo
npm run seed -- --force   # rebuild the demo database
npm run build             # build the frontend into dist/
npm start                 # http://localhost:3000
```

For frontend development with hot reload:

```bash
node server/index.js      # API on :3000
npm run dev               # (vite dev server on :5173 with /api proxy)
```

## Demo accounts

Password for all accounts: **Demo!2345**

| Email | Role |
| --- | --- |
| `customer@vitalcare.demo` | Customer (2 policies, grace period, claim, beneficiary request) |
| `customer2@vitalcare.demo` | Customer (1 active policy, application in underwriting) |
| `customer3@vitalcare.demo` | Customer (Platinum policy) |
| `admin@vitalcare.demo` | Super Admin |
| `administrator@vitalcare.demo` | Administrator |
| `agent@vitalcare.demo` | Insurance Agent |
| `claims@vitalcare.demo` | Claims Officer |
| `finance@vitalcare.demo` | Finance Officer |
| `support@vitalcare.demo` | Customer Support |
| `content@vitalcare.demo` | Content Manager |

Registration, email verification, password reset and quote/contact submissions all work. Email is
not delivered: messages are written to `data/outbox.log`, and verification/reset links are returned
in the API response while `NODE_ENV` is not `production`. The UI shows those links in a clearly
marked demo box.

## What is implemented

**Public site** — home, about, plans (list, detail, comparison, riders, eligibility), multi-step
quote/request form with draft saving, how it works, benefits, resource centre with search and
categories, searchable FAQs, contact form, and five legal/disclosure pages.

**Customer portal** — dashboard with real per-customer figures, policies and policy detail,
applications, payments and simulated premium payment flow (success and test decline), payment
history with filters and receipts, payment methods with autopay preference, beneficiaries with
allocation validation and tracked change requests, claims submission and tracking with a timeline
and document requests, document centre, notification centre with preferences, secure support
tickets and messages, profile, security (password, sessions, MFA preference, email verification)
and settings (communication, privacy, closure request).

**Admin** — live metrics and charts, customers with detail tabs, internal notes, account status;
applications with assignment, internal notes and manual insurer-decision records; policies;
payments with mandatory-reason manual adjustments and CSV export; claims with officer assignment,
document requests and insurer decision records; beneficiary request approval workflow; product
management with illustrative/approved pricing flags and visibility control; CMS for pages, articles
and FAQs; staff management with the seven roles; agents; support; documents; notifications;
reports with CSV exports; audit log; settings with integration status and the demo outbox.

**Agent workspace** — assigned customers, leads, applications with follow-up notes, communications,
reports and profile. Appointment scheduling is honestly disabled until a calendar service is
configured.

## Security notes

- Passwords hashed with bcrypt; sessions stored server-side and revocable.
- Every private API route is permission-checked on the server; the UI hiding a link is never the
  only control.
- Parameterised SQL everywhere (no string-built queries with user input).
- Rate limiting on auth and public form endpoints, security headers, JSON body limit.
- Payments: only a brand, last four digits and a test token are stored. Policy status never changes
  because a browser reported success; the server writes the result and the webhook record.
- Audit logging for staff actions, including manual payment adjustments with reasons.
- Sensitive integration secrets belong in `.env`, never in frontend code.

Compliance work still required: legal review of all template pages, 23 NYCRR Part 500 controls
(retention, MFA provider, access monitoring, backups), 11 NYCRR Part 420 privacy review, carrier
agreements, licensing verification and real payment/email/SMS/storage credentials.

## Project structure

```
server/
  index.js        app setup, headers, rate limits, static dist
  db.js           schema, migrations, audit/notify helpers
  seed.js         demo dataset (clearly fictional)
  auth.js         sessions, JWT, role permissions
  mailer.js       email/SMS adapter boundary (writes to data/outbox.log)
  routes/         auth.js, public.js, portal.js, admin.js
client/src/
  components/     ui.jsx (design system), PublicLayout, DashLayout
  pages/          Home, Plans, Content, Resources, Quote, AuthPages
  pages/portal/   dashboard, policies, payments, beneficiaries, claims, library, support, account
  pages/admin/    overview, customers, operations, finance, catalog, content, system
  pages/agent/    agent workspace
  lib/            api client, auth context and route guards
```

## Put the demo online (Render)

The repository includes `render.yaml`, so Render can host the whole app (frontend and API) on one
URL. Open this link, sign in with GitHub, and approve the plan:

```
https://render.com/deploy?repo=https://github.com/Larrybobby247/vital-care-health
```

Notes for the free plan:

- The service sleeps after about 15 minutes without visitors. The next visit takes about a minute
  to wake up.
- The disk is temporary, so the demo database is rebuilt from `server/seed.js` on every start. Any
  data you add disappears on restart.
- `NODE_ENV=production` hides the demo verification and reset links. Use the demo accounts to sign
  in instead.
- This is a demo only. Do not load real customer data.

## Moving to production

1. Replace SQLite with PostgreSQL: the schema in `server/db.js` maps directly; swap the driver and
   keep the SQL, or adopt an ORM migration.
2. Set a strong `JWT_SECRET`, enable HTTPS, and run behind a reverse proxy.
3. Connect the payment provider and implement its webhook with signature verification before any
   payment status is trusted.
4. Connect private object storage and serve documents through short-lived signed URLs.
5. Connect email/SMS and an MFA provider.
6. Configure the real carrier adapter and replace the simulated policy, claim and billing records.
7. Load approved products and pricing before enabling public purchase language.
8. Have compliance/legal approve every legal page, disclosure and licensing statement.
