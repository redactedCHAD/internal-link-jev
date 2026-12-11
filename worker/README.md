# Pathworthy scan worker

This Node/Python worker polls Supabase for one audit at a time. Run it on a separate persistent host with Node 22+, Python, the Jev skill’s Python dependencies, its local embedding model and a signed-in Treg CLI. It never runs inside a Netlify request. The original Jev classifier remains the default; geographic/service-fit extensions stay off.

Apply `supabase/migrations/202612110001_worker.sql` after the accounts migration. Both migrations have already been applied to the Pathworthy development project through the dashboard; reconcile CLI migration history before pushing more migrations.

Set server-only `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `WORKER_ENABLED=true`, `WORKER_PYTHON` and `WORKER_MAX_COST_USD` in ignored `.env` or the worker host’s environment. The default cap is $1/job, and the runner refuses caps above $3. Confirm the Treg catalog price before starting a new provider/version. The cost preflight assumes the current $0.0005 bounded-call reservation. Changing the provider or accepting materially larger inputs requires revisiting that bound.

```powershell
$env:WORKER_ENABLED='true'
$env:WORKER_PYTHON='C:\Python313\python.exe'
npm run worker -- --once
# Omit --once for the polling service.
```

The development run was executed on the user’s Windows machine against hosted Supabase, not on an always-on cloud worker. Running a terminal process does not make it a production service. Keep `AUDIT_RUNNER_ENABLED=false` on public endpoints until the persistent worker, free-preview abuse controls and operational checks are ready.

## Job behavior

- Claim uses PostgreSQL row locking with `SKIP LOCKED`. Each claim has a random fencing token and a 90-second lease, renewed every 20 seconds. A stale process cannot commit results after another worker claims the job.
- An abandoned job can be claimed up to three times. Terminal failures restore the scan credit and page reservation exactly once. Successful completion releases unused reserved pages. Paid historical output access is unchanged by quota reconciliation.
- Workspaces/cache/logs live under `.local/worker/<audit-id>` by default. They are private, isolated per audit and retained across lease retries. Model-response caches and source text are never uploaded as public files. Subprocesses do not receive Supabase, Stripe or SMTP secrets.
- All three outputs are uploaded to the private bucket under account/audit/lease paths before a transaction publishes ordered suggestions, artifact metadata and completion state. In-progress rows are hidden by RLS.
- Failed upload attempts can leave private orphan objects. An orphan/retention cleanup job and account deletion remain required before production. No automated retention promise is made by this implementation.

## Crawl boundaries

The hosted worker uses `safe_crawl.py`, not the unrestricted local skill crawler. It accepts HTTPS on port 443, stays on the exact input hostname, rejects all non-global and IPv4-mapped DNS answers, pins the resolved address while retaining TLS hostname verification, and rechecks every redirect. Proxies, JavaScript rendering and browser subrequests are disabled. A site that redirects to a different hostname, including a www variant, must be submitted using its final hostname.

It respects robots.txt, bounds sitemap recursion, attempts at most the reserved number of HTML pages, limits each response to 2 MiB and the crawl to 64 MiB, and bounds requests, redirect hops and wall time. Each active response has a socket deadline. It retains at most 1,200 passages, 30 per page, and excludes paragraphs longer than 3,000 characters. These are scope limits, not a claim of exhaustive site coverage. Successful page counts exclude failed fetches; crawl limits and failures are stored in the audit’s `crawl_summary`.

The embedding model and Treg use outbound connections to their configured providers outside the crawl fetcher. These are fixed worker dependencies, not destinations chosen by the scanned site. Use network egress restrictions on the production host as an additional boundary.

## Verification

`npm test` includes real PostgreSQL lease/recovery/reconciliation checks. `python -m unittest discover -s worker -p test_*.py` checks private/mixed DNS rejection and redirect/rebinding prevention.

The December 11 development run attempted ten DistroPixel pages, successfully fetched nine, judged 35 passages, and used $0.0011 of Treg model credit. Two allocated candidates failed the verbatim anchor selector, so the saved audit correctly has zero final suggestions. CSV/XLSX/HTML outputs were stored privately and the ten-page reservation reconciled to nine. A separate previously saved seven-suggestion fixture is used for billing verification; it is not represented as output of that new run.
