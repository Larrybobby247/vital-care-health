# Vital Care Health — website, customer portal and administration platform

One connected application: a public marketing site, a customer portal at `/portal`, an admin
workspace at `/admin`, and an agent workspace at `/agent`. All four use one Express API and one
MongoDB database hosted on MongoDB Atlas.

**Domain:** https://vitalcareh.com · **Email:** info@vitalcareh.com · **Phone:** +1 (640) 279-5573

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | React 18 + Vite + React Router + Tailwind CSS v4 + Lucide icons + Recharts |
| Backend | Node.js + Express (REST, cookies, JWT sessions) |
| Database | MongoDB Atlas through the official `mongodb` driver |
| Hosting | Render (`render.yaml` blueprint) |
| Auth | HTTP-only session cookie, JWT, bcrypt password hashing, email verification codes |
| Email | Resend API (6-digit verification codes, password reset links, receipts) |
| Payments | Stripe Checkout (monthly plan subscriptions and premium payments) + Stripe webhooks |

## Customer sign-up and payment flow

1. Visitor opens **Plans**, clicks **Choose Plan** (or **Get Started** on a plan page).
2. They create an account. The server sends a 6-digit verification code by email through Resend.
3. They enter the code. The account is verified.
4. They land on **Activate your plan** (`/portal/checkout`), where the selected plan is shown with
   its monthly premium. **Pay with Stripe** opens Stripe Checkout.
5. When Stripe confirms the payment (webhook and return page), the server creates the policy, the
   subscription and the first payment record, then unlocks `/portal/dashboard`.
6. A customer cannot open any portal page or portal API route before they have an active paid plan.
   Signing in again before paying returns them to the checkout page.

## Run locally

```bash
npm install
cp .env.example .env      # set MONGODB_URI, then Resend and Stripe keys for full functionality
npm run seed -- --force   # create indexes and seed plans, content and admin (if ADMIN_PASSWORD is set)
npm run build             # build the frontend into dist/
npm start                 # http://localhost:3000
```

You need a MongoDB connection string in `MONGODB_URI` (MongoDB Atlas has a free plan). The server
connects on start, creates the needed indexes and seeds plans, content and settings if the
database is empty. Without `RESEND_API_KEY`, verification codes and reset links are written to
`data/outbox.log` and shown on the screen in development only. Without `STRIPE_SECRET_KEY`,
checkout shows a clear error.

## Environment variables (Render)

Set these in Render → your service → **Environment**. `render.yaml` already defines the non-secret
ones.

| Variable | Required | Purpose |
| --- | --- | --- |
| `NODE_ENV` | yes | `production` |
| `APP_URL` | yes | `https://vitalcareh.com` (used in emails and Stripe redirect links) |
| `JWT_SECRET` | yes | Signs session tokens. Render can generate it. |
| `MONGODB_URI` | yes | MongoDB Atlas connection string (`mongodb+srv://...`). All user and business data is stored here. |
| `MONGODB_DB` | no | Database name. Defaults to `vitalcare`. |
| `ADMIN_EMAIL` | yes | First admin login. Default `info@vitalcareh.com`. |
| `ADMIN_PASSWORD` | yes | Password for the first admin account. At least 10 characters. |
| `RESEND_API_KEY` | yes | Resend API key for verification codes, reset links and receipts. |
| `EMAIL_FROM` | yes | `Vital Care Health <info@vitalcareh.com>` (domain must be verified in Resend). |
| `STRIPE_SECRET_KEY` | yes | Stripe secret key (`sk_live_...` or `sk_test_...`). |
| `STRIPE_WEBHOOK_SECRET` | yes | Signing secret (`whsec_...`) for `https://vitalcareh.com/api/stripe/webhook`. |
| `COMPANY_EMAIL` | no | Defaults to `info@vitalcareh.com`. |
| `COMPANY_PHONE` | no | Defaults to `+1 (640) 279-5573`. |

Optional, only if those services are added later: `TWILIO_*`, `S3_*`, `ESIGN_*`, `IDENTITY_*`,
`CARRIER_*`.

### MongoDB Atlas setup

1. Create a free cluster at https://cloud.mongodb.com.
2. In **Database Access**, create a database user with a strong password.
3. In **Network Access**, allow access from anywhere (`0.0.0.0/0`) so Render can reach the cluster.
4. In **Database > Connect > Drivers**, copy the connection string and replace `<password>`.
5. Set `MONGODB_URI` in Render (and locally in `.env`). `MONGODB_DB` defaults to `vitalcare`.
6. Restart the service. The app creates indexes and seeds plans, content and settings on start.

Data now lives in Atlas, outside the Render container, so it survives restarts and deploys.

### Resend setup

1. Add and verify the domain `vitalcareh.com` in Resend (DNS records).
2. Create an API key with sending permission.
3. Set `RESEND_API_KEY` in Render. The sender `info@vitalcareh.com` must be on the verified domain.

### Stripe setup

1. In Stripe → Developers → API keys, copy the secret key into `STRIPE_SECRET_KEY`.
2. In Stripe → Developers → Webhooks, add endpoint `https://vitalcareh.com/api/stripe/webhook`.
3. Subscribe to `checkout.session.completed`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `invoice.payment_failed`.
4. Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.
5. Plan prices are defined in the app from the approved plan prices (Basic $50, Bronze $90,
   Silver $150, Gold $240, Platinum $400 per month). Stripe Checkout creates the monthly
   subscription from these amounts, so no extra Stripe price IDs are needed.

## Plan prices

| Plan | Coverage | Monthly premium |
| --- | --- | --- |
| Basic | $100,000 | $50 |
| Bronze | $250,000 | $90 |
| Silver | $500,000 | $150 |
| Gold | $750,000 | $240 |
| Platinum | $1,000,000 | $400 |

## Security notes

- Passwords hashed with bcrypt; sessions stored server-side and revocable.
- Every private API route is permission-checked on the server.
- All queries use the official MongoDB driver with typed filters. User input is never evaluated as code.
- Rate limiting on auth and public endpoints, security headers, JSON body limit.
- Verification codes are stored hashed, expire after 15 minutes and lock after 6 wrong attempts.
- Stripe webhook signatures are verified against the raw request body. Policy and payment status
  never change because a browser reported success.
- Card numbers are entered only on Stripe Checkout and are never stored on our servers.
- Audit logging for staff actions.

## Project structure

```
server/
  index.js        app setup, headers, rate limits, static dist, webhook mount
  config.js       company details and integration status
  db.js           MongoDB connection, indexes, audit/notify helpers
  seed.js         plans, content and admin bootstrap
  auth.js         sessions, JWT, role permissions
  mailer.js       Resend email delivery (outbox fallback in local development)
  stripe.js       Stripe REST calls and webhook signature verification
  billing.js      plan checkout, premium checkout, webhook handler
  routes/         auth.js, public.js, portal.js, admin.js
client/src/
  components/     ui.jsx (design system), PublicLayout, DashLayout
  pages/          Home, Plans, Content, Resources, Quote, AuthPages
  pages/portal/   checkout, dashboard, policies, payments, beneficiaries, claims, library, support, account
  pages/admin/    overview, customers, operations, finance, catalog, content, system
  pages/agent/    agent workspace
  lib/            api client, auth context and route guards
```

## Deploy on Render

1. Push this repository to GitHub.
2. Create a Blueprint from `render.yaml` or keep the existing service. Build command:
   `npm ci --include=dev && npm run build`; start command: `npm start`; health check: `/api/health`.
3. Add the secret env vars listed above in the Render dashboard, including `MONGODB_URI`.
4. Point `vitalcareh.com` at the Render service and wait for the TLS certificate.
5. Add the Stripe webhook endpoint and verify the sending domain in Resend.
6. Sign in at `/login` with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, then create the customer account flow
   in a private browser window to check the full sign-up → code → payment → dashboard path.
