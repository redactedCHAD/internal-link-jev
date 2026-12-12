# Pathworthy account and billing foundation

Current December 12 dashboard update: the account report and public sample share the full product dashboard, five suggestions are visible in previews, and top buttons generate styled PDF and Markdown handoffs from authorized rows. `202612120001_preview_five.sql` was applied and inspected in hosted Supabase. Preview downloads contain only visible rows; private worker files and hidden suggestions remain paid. PDF/Markdown are generated on demand from saved rows. See [report details](REPORTS.md).

Previous foundation verification: hosted development Auth/RLS/Storage, a scan worker and sandbox subscription fulfillment are verified. The worker runs on the development machine; it is not an always-on cloud service. A real $29 sandbox invoice delivered through the official Stripe CLI and signed HTTP webhook granted one Solo allowance; five concurrent replays did not duplicate it. No live money was charged. Resend SMTP and inbox delivery are verified; browser magic-link sign-in and one-off Checkout payment completion remain pending. The public splash remains the marketing entry point.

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
  W[Separate Node/Python worker] -->|Claim queued audit with lease| C
  W --> T[Treg / Jev]
  W --> S[Private output bucket]
  D -->|Ownership and paid-access check| S
  D -->|60-second download URL| A
```

## What is scaffolded

- `/app/`: email magic-link sign-in, sign-out, audit library, saved suggestions, file-download controls, Checkout and portal buttons. With no environment it displays an honest configuration screen; it does not simulate an account or a scan.
- Netlify endpoints: `/api/checkout`, `/api/billing-portal`, `/api/audits`, `/api/download`, `/api/stripe-webhook`. Every user endpoint verifies the bearer token against Supabase Auth, requires a confirmed email, and checks same-origin POSTs. Stripe webhook verification uses the unparsed request body.
- Migration: accounts, customer mapping, allowances, audits, suggestion rows, private artifacts, payment grants and Stripe event receipts. Browser clients cannot write quota, billing or access state.
- Atomic audit reservations: an account row lock serializes quota consumption; an account/request UUID makes request retries idempotent. Paid allowances are used before the lifetime free credit. The worker reconciles actual pages on completion and restores reservations once on terminal failure.
- Atomic payment grants: both the Stripe event and payment/period source are deduplicated. One-off payments grant one scan or unlock a selected completed preview. Two real purchases for the same already-unlocked preview preserve the second purchase as a scan credit.
- Downloads: private bucket, no direct browser Storage policies, ownership/full-access checks, 60-second attachment URLs. HTML files are downloaded, not injected into the account app.
- `scripts/import_saved_audit.mjs`: an admin-only bridge to import an existing audit's suggestions and private CSV/XLSX/HTML outputs for an existing account. It never charges Stripe or calls Treg.

## Product entitlements

| Offer | Allowance | Results |
|---|---|---|
| Free preview | One lifetime scan, up to 100 reserved pages | First 5 suggestions; preview PDF and Markdown exports |
| One-off, $39 | One scan, up to 500 reserved pages; or unlock one existing completed preview | All suggestions and exports for that audit |
| Solo, $29/month | 3 scans and 1,000 reserved pages per paid billing period | Full results on scans funded by that period |
| Agency, $79/month | 15 scans and 5,000 reserved pages per paid billing period | Full results on scans funded by that period |

One account/user is the initial ownership boundary. Agency currently means allowance across sites, **not** team seats or client sharing. Workspace membership/invites are a later migration. Unlocking an existing preview reveals only the pages it already scanned; it does not retroactively scan 500 pages. Paid historical audit access persists after subscription expiry. The quota is pages **and** scans, not a per-scan allowance equal to the monthly total.

The “one lifetime free preview” restriction is a proposed abuse-control decision for this scaffold; it needs product approval before public launch. Sign-in and email verification are required. Add per-account/domain/IP rate limits before enabling hosted jobs. Do not expose all suggestion rows to the browser and merely blur the sixth result: RLS must enforce rank <= 5. No free account receives raw complete JSON or a complete private report URL. Free PDF/Markdown exports include only the five visible suggestions.

## Local setup

### Hosted development project

Pathworthy development project: `knfhbsoxklqdlmkeltcc` in the R3DACT organization, West US (Oregon). On December 11, 2026, the initial migration was applied as a transaction through the dashboard SQL editor. Do not blindly reapply that non-idempotent migration. It has not been recorded in Supabase CLI migration history; reconcile that history before future CLI migration pushes.

Database inspection returned **8 tables, 8 with RLS, 5 policies, private outputs = true**. The browser-safe key successfully reached Auth settings; email login is enabled, automatic email confirmation is disabled, and an anonymous audit read returned 401. These checks do not prove authenticated account isolation or output delivery.

The explicit hosted integration run subsequently passed: two real QA accounts sign in through Auth, a seven-suggestion saved audit exposes only five suggestions to its free owner, the other account sees no audits or suggestions, direct Storage access is denied, a synthetic database unlock exposes all seven results, only the paid owner obtains a working 60-second download URL, a separately issued expired URL is rejected, logout revokes refresh, and an invalid bearer token is denied. The QA users and imported fixture remain in the development project. This test uses no real payment and does not prove Stripe fulfillment, browser email delivery, or access-token expiry.

A second run with `VERIFY_HTTP_ORIGIN=http://localhost:8888` passed through the actual Netlify Dev endpoints. It also opened an unpaid sandbox $39 Checkout for the owned preview, confirmed results remained limited to five, opened the restricted Customer Portal and expired the Checkout without payment. This mode creates a sandbox customer and retains QA fixtures. It does not complete payment or exercise webhooks. The browser sign-in page was checked with the configured project; no magic-link email was sent.

The Site URL is `https://pathworthy.netlify.app/app/`. Exact redirect URLs are that URL, `http://localhost:8888/app/` and `http://127.0.0.1:8792/app/`. The account app is deployed for a private trial; public paid operations remain gated. Resend custom SMTP is configured and inbox delivery was verified; browser link completion remains pending.

The server variable `SUPABASE_SERVICE_ROLE_KEY` also accepts the newer `sb_secret_...` key through the Supabase SDK. Keep it server-only; use the `sb_publishable_...` key for `VITE_SUPABASE_PUBLISHABLE_KEY`.

### Local Docker alternative

1. `npm ci`; Node 22+ is required. `npm run dev:app` opens the isolated app at `http://127.0.0.1:8792/app/`.
2. Copy `.env.example` to ignored `.env`; supply a Supabase URL and publishable key for the browser. Server keys have no `VITE_` prefix. Do not put Stripe/service-role keys into a Vite variable.
3. Start Docker Desktop, then `npx supabase start` using the pinned development dependency. Initial startup pulls substantial Docker images and applies `supabase/migrations/202612100001_accounts.sql`. Run `npm run setup:local` to save local credentials to ignored `.env` without printing them or replacing Stripe settings. Alternatively, configure a development Supabase project and apply the migration there. Local config includes email confirmations and approved localhost callbacks. The migration provisions new **and existing** auth users.
4. Configure magic-link redirects for `/app/` on the dev origin. Production will need `https://pathworthy.netlify.app/app/` and custom SMTP. Supabase's default email delivery is restricted; do not treat it as production SMTP.
5. With Netlify CLI installed, use `npm run dev:full` to run Vite and the opt-in API together at `http://localhost:8888/app/`. Set `APP_ORIGIN` to exactly that browser origin. Plain Vite serves the UI only; `/api` routes require Netlify Dev.
6. `npm test` runs real PostgreSQL policy/transaction checks using embedded PGlite, plus HTTP authentication/signature tests. `npm run build:app` compiles the app. These checks do not replace a full Supabase Auth/Storage/Stripe integration test.

After local Supabase is healthy, run `npm run verify:accounts`. Hosted development execution requires `npm run verify:accounts -- --project-ref <development-project-ref>` matching the configured URL. This creates two QA users plus a saved DistroPixel fixture in the selected development project. It checks real Auth login/logout, cross-account RLS, five-row preview access, private Storage denial, a **synthetic database unlock**, signed downloads and URL expiry. It retains the fixture and writes a metadata-only report under ignored `.local/`. It does not verify Stripe fulfillment, browser magic links, or access-token expiry. Do not run against a production customer database.

If Docker reports a read-only filesystem, stop retrying image pulls and repair the Docker storage/host-space issue first. Do not reset Docker or remove volumes as an automatic setup step. Local startup and the integration script remain blocked until the engine is healthy.

### Opt-in app build

The production build now includes the app and the five-suggestion sample. For a separate review deploy, build with `npm run build:app`, then `python scripts/build_site.py --include-app`. For local same-origin development, use `netlify dev --functions backend/functions --port 8888` and configure its framework target to Vite (8792). For a separate draft, use the configuration in `netlify.accounts.toml`, which opts into the backend/functions API directory and `/app/*` fallback. Copy that config into `netlify.toml` in an isolated review checkout before deploying; do not overwrite the production config in this checkout. The production netlify.toml now builds the account app and defaults to invited-beta UI. Never publish `.env`, raw audit crawl data, or a service-role key.

### Stripe test setup

Set `STRIPE_SECRET_KEY=sk_test_...` in ignored `.env`, then run `npm run setup:stripe:test`. The helper refuses live keys, reuses lookup-key prices, and saves the three price IDs plus `STRIPE_PORTAL_CONFIGURATION` locally without printing the secret. It configures USD 3900 one-time, USD 2900/month and USD 7900/month, plus a portal limited to payment methods, invoices and cancel-at-period-end. It creates no customers or payments. The server verifies price amount, currency and recurrence before opening Checkout and requires the explicit portal configuration. Do not enable mid-period price switches, quantities, prorations or multi-item subscriptions yet.

Run `stripe listen --forward-to localhost:8888/api/stripe-webhook`. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `invoice.paid`. Only verified paid events grant credits. Unpaid/failed sessions and the Checkout success redirect grant nothing. Invoice grants use the invoice line's service period and deduplicate by subscription/period. Current payment state is re-fetched from Stripe rather than trusting a stale event payload alone.

The scaffold rejects `sk_live_` unless `ENABLE_LIVE_BILLING=true`. Do not set that flag until the live gates below pass. Stripe processing/Billing fees are additional to hosting and are not a free-tier service. No Stripe Connect marketplace is needed.

## Worker contract and next milestones

Implemented and verified development worker: see [worker/README.md](../worker/README.md). The second migration adds job fencing/leases, heartbeat/recovery, atomic publication and quota reconciliation. Its hosted development migration is already applied. The worker’s HTML-only crawl replaces the local skill’s unrestricted network path. A ten-page DistroPixel reservation completed with nine successful pages, 35 Jev judgments, $0.0011 of model use and zero final suggestions after anchor filtering. All three exports were stored privately.

`npm run stripe:listen:test` runs the official locally installed Stripe CLI with the sandbox key supplied through the environment, saves the signing secret without printing it, and forwards paid Checkout/invoice events to Netlify Dev. Restart Netlify Dev after initial signing-secret setup. `scripts/verify_stripe_subscription.mjs` exercised a real paid sandbox subscription, the actual signed delivery and five concurrent signed replays, then cancelled the sandbox subscription. It does not verify the pending one-off Checkout payment, renewals, refunds or disputes. Public webhook registration is still pending deployment.

The one-off webhook requires the configured single $39 line item, quantity one and an exact $39 total. Paid zero-dollar subscription invoices grant no allowance. Full lifecycle handling and overlap prevention remain live-billing gates.

Email setup uses Resend Free and the requested sender `pathworthy@seolittleton.com`: see [EMAIL.md](EMAIL.md). The domain is verified, branded template is configured, and an authorized test reached Gmail with SPF, DKIM and DMARC passing. Browser link completion remains pending.

`AUDIT_RUNNER_ENABLED=false` keeps public scan requests closed. The original production requirements below remain the review checklist; the implementation above covers job leasing, bounded HTML fetching, isolated stages, private publication and quota reconciliation. Persistent deployment, retention/deletion, abuse/spend controls and operational monitoring remain unfinished:

1. Atomically claim a queued job with a lease, heartbeat, and stale-job recovery. Never run a crawl inside a foreground Netlify request. Deploy a Docker/Python worker separately; evaluate the cost of model loading, rendered Chromium and Treg concurrency before choosing a host.
2. Validate DNS and reject private, loopback, link-local and cloud-metadata IPs for **every** fetch and redirect. Pin resolutions, block non-HTTPS schemes/ports, bound redirects, response bytes and time. Apply limits to sitemap indexes and rendered-browser subrequests as well. The input hostname check in `server/policy.js` is not complete SSRF protection.
3. Enforce reserved page and paragraph/token ceilings server-side. Isolate each audit's files and model/cache state. Keep Treg credentials only in the worker. Respect crawl failures and robots decisions; never report missing pages as successfully audited.
4. Store ordered, sanitized suggestion rows separately from raw model/cache responses. Upload exports under account/audit keys to the private bucket. Mark completion only after outputs and metadata are committed. Free previews need full stored rows for later unlock, but RLS exposes only five.
5. Reconcile unused page reservations, release/refund allowances on defined failures exactly once, and implement audit deletion and retention jobs. Decide and publish retention terms before promising long-term storage. Add retries, tracing and spend limits.

Suggested sequence: (A) connect development Supabase + SMTP and test login/library/import; (B) Stripe test-mode fulfillment and portal; (C) worker and quota reconciliation; (D) free-preview abuse controls and privacy/retention; (E) live billing behind a reviewed launch gate.

## Required live gates

- Full browser test: two real test accounts, login/logout/session expiry, six suggestions stored but only five readable by free account, paid unlock, cross-account denial, expired download URLs and real Storage RLS.
- Stripe integration tests: concurrent/repeated deliveries, delayed payment success, renewal, zero-dollar invoice policy, cancellation, payment failure, stale event ordering, refunds and chargebacks. Refund/dispute reversal is **not implemented**. Add an explicit subscription lifecycle policy and prevent overlapping subscriptions before enabling live billing.
- SMTP, rate limiting, bot protection, domain-level free-preview limits, account deletion/export, backups/restore, retention and storage budgeting.
- The December 12 privacy notice covers beta accounts, Supabase storage, model excerpts, browser exports and manual retention/deletion requests. Live billing and an automated retention schedule still require policy and operational work.
- Keep the working waitlist intact and verify it again if the production build changes.
