# Pathworthy account and billing foundation

Status: local scaffold. The public Netlify splash and waitlist are unchanged. No Supabase project, Stripe products, webhook registration, customer charges, or production audit jobs were created by this work.

## Stack decision

Use **Supabase Auth + PostgreSQL + private Storage**, **Stripe Checkout + Customer Portal**, and **Netlify Functions** beside the existing static splash. A separate Python worker runs the existing Jev scripts.

Supabase consolidates identity, relational audit history, quota transactions, row-level authorization and files. Standard Postgres plus the open-source/self-hostable Supabase stack provides a practical exit path. Self-hosting still requires infrastructure, mail delivery, patching and backups. The hosted Free plan currently includes 50,000 monthly active users, a 500 MB database, 1 GB file storage, and pauses after a week of inactivity. Use it for development; budget for a paid production database before promising reliable access to customer outputs. The current Pro starting price is on the vendor page, not a locked operational budget here.

Clerk + Convex is a reasonable alternative for a TypeScript/realtime-first product. Clerk's current Hobby plan includes 50,000 monthly retained users (a different measure from Supabase MAU). Convex has an open-source, self-hostable backend. This project does not need a separate identity vendor or realtime data model yet, so three separate vendors would add integration work. Appwrite and PocketBase are alternatives, but switching does not remove the Stripe/worker/quota design work. Clerk's hosted service is not an interchangeable self-hosted open-source auth deployment.

Checked December 10, 2026: [Supabase pricing](https://supabase.com/pricing), [Supabase self-hosting](https://supabase.com/docs/guides/self-hosting), [Clerk pricing](https://clerk.com/pricing), [Convex self-hosting](https://docs.convex.dev/self-hosting), [Stripe webhook delivery](https://docs.stripe.com/webhooks), [private Storage access](https://supabase.com/docs/guides/storage/security/access-control). Quotas and prices can change.

## Architecture

```mermaid
flowchart LR
  A[Pathworthy account app] --> B[Supabase Auth]
  A -->|JWT + RLS| C[Postgres audit library]
  A -->|Verified user| D[Netlify Functions]
  D --> E[Stripe Checkout and Portal]
  E -->|Signed webhook| D
  D -->|Atomic payment grant| C
  D -->|Atomic quota reservation| C
  W[Separate Python worker - next milestone] -->|Claim queued audit| C
  W --> T[Treg / Jev]
  W --> S[Private output bucket]
  D -->|Ownership and paid-access check| S
  D -->|60-second download URL| A
```

## What is scaffolded

- `/app/`: email magic-link sign-in, sign-out, audit library, saved suggestions, file-download controls, Checkout and portal buttons. With no environment it displays an honest configuration screen; it does not simulate an account or a scan.
- Netlify endpoints: `/api/checkout`, `/api/billing-portal`, `/api/audits`, `/api/download`, `/api/stripe-webhook`. Every user endpoint verifies the bearer token against Supabase Auth, requires a confirmed email, and checks same-origin POSTs. Stripe webhook verification uses the unparsed request body.
- Migration: accounts, customer mapping, allowances, audits, suggestion rows, private artifacts, payment grants and Stripe event receipts. Browser clients cannot write quota, billing or access state.
- Atomic audit reservations: an account row lock serializes quota consumption; an account/request UUID makes request retries idempotent. Paid allowances are used before the lifetime free credit. Full reserved page capacity is charged up front; actual-page reconciliation and failure refunds are worker work.
- Atomic payment grants: both the Stripe event and payment/period source are deduplicated. One-off payments grant one scan or unlock a selected completed preview. Two real purchases for the same already-unlocked preview preserve the second purchase as a scan credit.
- Downloads: private bucket, no direct browser Storage policies, ownership/full-access checks, 60-second attachment URLs. HTML files are downloaded, not injected into the account app.
- `scripts/import_saved_audit.mjs`: an admin-only bridge to import an existing audit's suggestions and private CSV/XLSX/HTML outputs for an existing account. It never charges Stripe or calls Treg.

## Product entitlements

| Offer | Allowance | Results |
|---|---|---|
| Free preview | One lifetime scan, up to 100 reserved pages | First 3 suggestions; no exports |
| One-off, $39 | One scan, up to 500 reserved pages; or unlock one existing completed preview | All suggestions and exports for that audit |
| Solo, $29/month | 3 scans and 1,000 reserved pages per paid billing period | Full results on scans funded by that period |
| Agency, $79/month | 15 scans and 5,000 reserved pages per paid billing period | Full results on scans funded by that period |

One account/user is the initial ownership boundary. Agency currently means allowance across sites, **not** team seats or client sharing. Workspace membership/invites are a later migration. Unlocking an existing preview reveals only the pages it already scanned; it does not retroactively scan 500 pages. Paid historical audit access persists after subscription expiry. The quota is pages **and** scans, not a per-scan allowance equal to the monthly total.

The “one lifetime free preview” restriction is a proposed abuse-control decision for this scaffold; it needs product approval before public launch. Sign-in and email verification are required. Add per-account/domain/IP rate limits before enabling hosted jobs. Don't expose all suggestion rows to the browser and merely blur the fourth result: RLS must enforce rank <= 3. No free account receives raw complete JSON or a public report URL.

## Local setup

1. `npm ci`; Node 22+ is required. `npm run dev:app` opens the isolated app at `http://127.0.0.1:8792/app/`.
2. Copy `.env.example` to ignored `.env`; supply a Supabase URL and publishable key for the browser. Server keys have no `VITE_` prefix. Do not put Stripe/service-role keys into a Vite variable.
3. Start Supabase locally with its CLI and Docker, or create a development Supabase project. Apply `supabase/migrations/202612100001_accounts.sql`. Local config includes email confirmations and approved localhost callbacks. The migration provisions new **and existing** auth users.
4. Configure magic-link redirects for `/app/` on the dev origin. Production will need `https://pathworthy.netlify.app/app/` and custom SMTP. Supabase's default email delivery is restricted; do not treat it as production SMTP.
5. Use `netlify dev --port 8888` with the opt-in configuration below to exercise the app and same-origin functions together. Set `APP_ORIGIN` to exactly that browser origin. Plain Vite serves the UI only; `/api` routes require Netlify Dev.
6. `npm test` runs real PostgreSQL policy/transaction checks using embedded PGlite, plus HTTP authentication/signature tests. `npm run build:app` compiles the app. These checks do not replace a full Supabase Auth/Storage/Stripe integration test.

### Opt-in app build

The current splash deployment is intentionally untouched. To enable the app in a separate Netlify draft, build with `npm run build:app`, then `python scripts/build_site.py --include-app`. For local same-origin development, use `netlify dev --functions backend/functions --port 8888` and configure its framework target to Vite (8792). For a separate draft, use the configuration in `netlify.accounts.toml`, which opts into the backend/functions API directory and `/app/*` fallback. Copy that config into `netlify.toml` in an isolated review checkout before deploying; do not overwrite the production config in this checkout. Review the draft before changing the production build configuration. Never publish `.env`, raw audit crawl data, or a service-role key.

### Stripe test setup

Create **test-mode** prices: USD 3900 one-time, USD 2900/month, USD 7900/month. Put the IDs in the three server environment variables. The server verifies price amount, currency and recurrence before opening Checkout. Use the Portal for payment methods and cancel-at-period-end. Do not enable mid-period price switches, quantities, prorations or multi-item subscriptions yet.

Run `stripe listen --forward-to localhost:8888/api/stripe-webhook`. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `invoice.paid`. Only verified paid events grant credits. Unpaid/failed sessions and the Checkout success redirect grant nothing. Invoice grants use the invoice line's service period and deduplicate by subscription/period. Current payment state is re-fetched from Stripe rather than trusting a stale event payload alone.

The scaffold rejects `sk_live_` unless `ENABLE_LIVE_BILLING=true`. Do not set that flag until the live gates below pass. Stripe processing/Billing fees are additional to hosting and are not a free-tier service. No Stripe Connect marketplace is needed.

## Worker contract and next milestones

The worker is not implemented here. `AUDIT_RUNNER_ENABLED=false` keeps scan requests closed. A future worker must:

1. Atomically claim a queued job with a lease, heartbeat, and stale-job recovery. Never run a crawl inside a foreground Netlify request. Deploy a Docker/Python worker separately; evaluate the cost of model loading, rendered Chromium and Treg concurrency before choosing a host.
2. Validate DNS and reject private, loopback, link-local and cloud-metadata IPs for **every** fetch and redirect. Pin resolutions, block non-HTTPS schemes/ports, bound redirects, response bytes and time. Apply limits to sitemap indexes and rendered-browser subrequests as well. The input hostname check in `server/policy.js` is not complete SSRF protection.
3. Enforce reserved page and paragraph/token ceilings server-side. Isolate each audit's files and model/cache state. Keep Treg credentials only in the worker. Respect crawl failures and robots decisions; never report missing pages as successfully audited.
4. Store ordered, sanitized suggestion rows separately from raw model/cache responses. Upload exports under account/audit keys to the private bucket. Mark completion only after outputs and metadata are committed. Free previews need full stored rows for later unlock, but RLS exposes only three.
5. Reconcile unused page reservations, release/refund allowances on defined failures exactly once, and implement audit deletion and retention jobs. Decide and publish retention terms before promising long-term storage. Add retries, tracing and spend limits.

Suggested sequence: (A) connect development Supabase + SMTP and test login/library/import; (B) Stripe test-mode fulfillment and portal; (C) worker and quota reconciliation; (D) free-preview abuse controls and privacy/retention; (E) live billing behind a reviewed launch gate.

## Required live gates

- Full browser test: two real test accounts, login/logout/session expiry, six suggestions stored but only three readable by free account, paid unlock, cross-account denial, expired download URLs and real Storage RLS.
- Stripe integration tests: concurrent/repeated deliveries, delayed payment success, renewal, zero-dollar invoice policy, cancellation, payment failure, stale event ordering, refunds and chargebacks. Refund/dispute reversal is **not implemented**. Add an explicit subscription lifecycle policy and prevent overlapping subscriptions before enabling live billing.
- SMTP, rate limiting, bot protection, domain-level free-preview limits, account deletion/export, backups/restore, retention and storage budgeting.
- Production Privacy text must cover Supabase/Stripe and audit storage; the current public notice covers only the waitlist. Do not activate accounts under that notice without updating it.
- Keep the working waitlist intact and verify it again if the production build changes.
