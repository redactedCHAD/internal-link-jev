# Internal Link Jev

Internal-link audits through Treg, with local anchor selection and reviewable dashboards.

## Product splash page

Open [Pathworthy](https://pathworthy.netlify.app), the product splash for this audit workflow. The cream, black and yellow page includes real DistroPixel findings and an Ace archive, report navigation, a Jev explainer, a free agent setup command builder, and hosted-plan waitlist capture. It does not run audits or charge Treg from the browser.

Serve this repository root for a local HTTP preview: `python -m http.server 8791 --bind 127.0.0.1`, then open `http://127.0.0.1:8791/`. The source is `index.html` plus `site/`. Detailed page notes are in [site/README.md](site/README.md).

## Accounts and billing scaffold

The recommended foundation is Supabase Auth/Postgres/private Storage plus Stripe Checkout and Customer Portal. The account UI is in `app/`, API handlers are in `backend/functions/`, and the database migration is in `supabase/migrations/`. See [the architecture, tradeoffs, setup and launch gates](docs/ACCOUNTS.md).

Run `npm ci`, `npm test`, and `npm run dev:app` to inspect the isolated app scaffold. Configure `.env` from `.env.example` to enable Supabase. The current production splash and waitlist remain unchanged; `netlify.accounts.toml` and `--include-app` opt into the new app for draft development. Hosted jobs and live billing are gated by default. No cloud account, payment product, or real user account is created just by building the scaffold.

Development verification now includes real hosted Auth/RLS/private Storage, the [leased scan worker](worker/README.md), and a paid Stripe sandbox subscription delivered through the signed HTTP webhook with duplicate-delivery checks. The worker currently runs on the development machine; persistent production hosting remains pending. Sign-in email delivery through Resend has been verified for `pathworthy@seolittleton.com`; see [email setup](docs/EMAIL.md). These development checks do not mean the public product is accepting paid scans.

### Private Netlify trial

[Open the private trial app](https://pathworthy-private-trial.netlify.app/). It is deployed to a separate Netlify project from the public splash. The invited account has one free audit of up to 100 pages; the account view shows at most five suggestions and offers PDF/Markdown exports of those visible findings. The trial hides Checkout and paid upgrades. Sign in with the invited email address to use the scan credit. The [saved DistroPixel example](https://pathworthy-private-trial.netlify.app/examples/distropixel/out/jev-dashboard.html) is available for reviewing the report UI without spending the scan.

The trial API requires `APP_ORIGIN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AUDIT_RUNNER_ENABLED=true`, and `TRIAL_EMAIL_ALLOWLIST` in the trial project's server environment. The app build needs `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_PRIVATE_TRIAL=true`; only the Vite publishable key is sent to the browser. Build with `npm run build:app` followed by `python scripts/build_site.py --include-app --private-trial`, then deploy `publish/` and `backend/functions/` to the linked trial project. Keep the trial project separate when using Netlify CLI environment commands: its `--site` argument may not override a different project linked to the current directory.

The scan worker currently runs on the development PC and uses Treg. The app stays online, but queued scans only progress while that worker and PC are running. This is a UI/UX trial, not an always-on production service or a paid launch.

## Dashboard, PDF findings and agent handoff

[Explore the five-suggestion sample](https://pathworthy.netlify.app/app/?sample=distropixel). The full dashboard shows audit metrics, searchable suggestion cards, destination grouping, source copy, confidence, local review choices and a tutorial. Five suggestions are visible; additional rows are blurred placeholders with their actual URLs and copy excluded from the browser payload. Free accounts use the same five-suggestion boundary in database RLS.

The top **PDF findings** and **Agent handoff .md** buttons create a styled, paginated findings report and a standalone implementation brief for Codex, Claude Code or a web developer. Preview exports include the five visible suggestions; unlocked audits include all saved suggestions. Reopen a saved audit to regenerate either format. See [report behavior and verification](docs/REPORTS.md).

## Hosted launch plans and waitlist

The agent skill stays free; local model usage is paid through your Treg account. Planned hosted launch prices are $39 for one audit of up to 500 pages, $29/month for three audits and 1,000 pages total, and $79/month for fifteen audits and 5,000 pages total. The confirmed free preview tier includes up to 100 pages and shows five complete suggestions; paid audits unlock the remainder and complete exports. Hosted plans are not yet available to purchase.

The live Netlify form `pathworthy-waitlist` captures email, plan interest, optional website and consent. Notifications go to the configured operator inbox. Public privacy and thank-you pages are included. `python scripts/build_site.py` prepares an explicit `publish/` bundle with the splash and saved report deliverables; raw crawl data and local caches are excluded. Netlify form detection must remain enabled.

## Latest audit: DistroPixel

The [December 10 DistroPixel dashboard](examples/distropixel/out/jev-dashboard.html) is now the splash example: 15 live pages crawled, 71 model decisions, and 7 reviewable links across 6 source pages. See [the findings and editorial limits](examples/distropixel/FINDINGS.md). All anchors need human review; no live site edits were made.

## Dashboard versions

- **V1 (default):** [Original review queue](examples/ace-north-metro-denver/out/jev-dashboard.html), 61 suggestions.
- **V2:** [Geographic and service fit](examples/ace-north-metro-denver-v2/out/jev-dashboard.html), 29 suggestions, with its own config, judgments and exports.

Download or clone the repository to open these HTML dashboards. Each has a button linking to the other version. V1 preserves the broader review queue; V2 applies the initial strict fit thresholds against the saved crawl. See [the V2 run notes](examples/ace-north-metro-denver-v2/FIT-RUN.md) for results and limitations.

## Agent installation

Copy `skills/jev-internal-links` to `~/.codex/skills/jev-internal-links` for Codex or `~/.claude/skills/jev-internal-links` for Claude Code. Read its SKILL.md and README.md for Python requirements and Treg authentication. No OpenRouter API key is required.

## Ace example

Open `examples/ace-north-metro-denver/out/jev-dashboard.html` in a browser. It includes the Ace red theme, tutorial popup, and reviewable link suggestions.

For Claude Code, start in `examples/ace-north-metro-denver` and use `.claude/skills/ace-link-dashboard/SKILL.md`. That package includes references, an editable template, and a local rebuild script:

```sh
python .claude/skills/ace-link-dashboard/scripts/rebuild_dashboard.py
```

Rebuilding preserves embedded audit data and makes no paid API calls. Suggestions require human review; dashboard approvals do not edit the live website.

Ace branding and example page content belong to their respective owners.


# JEV: how this audit works

## What Jev does

Jev is TypeSafe's model for structured judgments. You supply evidence (the state), questions, and allowed answers. Choice returns a label, probabilities and confidence; Noul returns a yes/no probability; Score evaluates an ordered rubric. The current audit uses Choice and Noul, including a second-stage selected-destination geographic and service fit check when enabled. These are model estimates: a high score is not proof that a link is correct or that it will improve rankings.

This repository calls Jev through the Treg CLI route `openrouter.ai-judge.decide`, using Treg authentication. The route's name identifies the upstream service; users do not need an OpenRouter API key. A connected Treg MCP session does not automatically authenticate the CLI used by these Python scripts.

## From sitemap to proposed links

1. Crawl the scoped sitemap and extract paragraphs, page titles, descriptions and existing internal links. Only discovered, successfully extracted pages can participate. Use `--render --refresh` when a site's HTML is only a JavaScript shell.
2. Local sentence embeddings shortlist related target pages for each eligible paragraph. The default keeps up to four candidates above similarity 0.25 from paragraphs of at least 25 words. Similarity retrieves candidates; it is not Jev's confidence.
3. For each shortlisted paragraph, send one Jev request containing the source title, paragraph, and candidate titles plus descriptions (or H1 text, truncated to 200 characters). Jev does not browse the destination or inspect its full body during this step. Five questions are evaluated against that same state.
4. When enabled, `fit.py` checks geography and service fit for each selected destination, with destination body excerpts and office coverage evidence from the crawl. Local allocation rejects weak judgments and failed fit checks, scores surviving links, and applies spacing, duplicate-pair and volume limits. Targets with fewer measured inbound links receive a bonus; commercial paragraphs receive a penalty.
5. A local anchor rule selects words already present in the source paragraph. Jev's anchor-available answer does not provide or validate the final phrase. All proposals from this adaptation require human review.
6. HTML, CSV and Excel reports expose the result. Approve/reject choices in the dashboard live in browser local storage; export approved links for implementation. The dashboard does not edit the website.

## The five built-in classifiers

- `best_target` (Choice): pick one numbered candidate or `none` if none clearly deepens this paragraph's topic. The allocator uses its selected label and confidence, not embedding similarity alone.
- `link_warranted` (Noul): does the paragraph raise a specific topic that a reader would plausibly explore elsewhere? This guards against adding links merely because related pages exist.
- `anchor_available` (Noul): is there a specific noun phrase that could naturally become a link without rewriting the sentence? A later local check still has to select the actual anchor.
- `reader_stage` (Choice): `learning`, `comparing`, or `ready`. A ready reader paired with a configured offer page earns the money-page bonus.
- `commercial` (Noul): is the paragraph promotional or sales oriented? Its probability is multiplied by a negative weight to reduce link stacking in promotional copy.

Each question is independent. Jev does not use one answer as the reasoning for another. Keep arithmetic, exact path checks, caps and final policy in code. Source pages are untrusted evidence and can contain instructions that steer a model; inspect unusual outputs and preserve review.

## Config: what to tune and where

Edit the audit project's `config.yaml`. The Ace example includes its actual scoped settings; `skills/jev-internal-links/config.template.yaml` supplies defaults for new projects. Configuration is edited in files, not saved by the dashboard slider.

- `thresholds.min_confidence: 0.70`, `min_link_warranted: 0.80`, and `min_anchor_available: 0.70` are rejection gates. Raise them for fewer, stricter suggestions; lower them only after checking examples. `auto_approve_confidence: 0.88` is an allocation classification threshold, not permission to publish; the local anchor stage still marks links for review.
- `weights` combine confidence (1.0), warrant (0.6), anchor availability (0.4), similarity (0.8), orphan boost (1.2), money-page match (0.5), and commercial penalty (-0.6). Inbound counts come from the crawl, not a complete web-wide backlink index. The weighted total ranks candidates; it is not a probability.
- `caps.max_new_links_per_source: 3` and `max_new_links_per_target: 8` limit volume. `target_decay: 0.75` reduces a target's priority as it gains links. `min_passages_between: 2` limits clustering. The allocator also limits a source/target pair to one new link.
- `money_pages` lists exact destination paths eligible for the ready-reader bonus. `exclude_sources` contains path regular expressions for pages that should not receive new body links; excluded sources may still be destinations.
- `shortlist` controls `candidates_per_paragraph`, `min_similarity`, `min_words`, and `embedding_model`. English defaults to `all-MiniLM-L6-v2`; the runner switches non-English sites to `paraphrase-multilingual-MiniLM-L12-v2`. Changes here alter the evidence Jev sees and may create new paid requests.
- `dashboard.template` selects a custom HTML template. Ace points to its project-local template. UI-only changes can use the local rebuild script without regenerating decisions.
- `JEV_MODEL` is an environment variable (also read from the audit project's `.env`), not a YAML classifier setting. The code defaults to `typesafe/jev-1.13`. The Treg catalog checked on December 6, 2026 also lists `typesafe/jev-1.14`; changing models requires evaluating results and verifying response compatibility. This update does not change the model used for the stored Ace audit.

## Re-running, cache and cost

For thresholds, weights, caps or offer-page changes, run the local stages from the audit directory: `allocate.py`, then `anchors.py`, `report.py`, and `decisions.py`, using their paths under `skills/jev-internal-links/scripts`. These stages read existing judgments and make no Jev calls. The full `run.py` also checks CLI authentication/balance and rebuilds the shortlist before reusing matching cached responses.

Cache files are keyed by a hash of the model, state and questions. A model, evidence or question change creates a different key and may incur a new charge. `--refresh` refreshes the crawl; it does not force matching Jev responses to be discarded. This shared example excludes the per-request cache, so a full scoring run from a fresh clone can bill again even though aggregate judgments are included. Use the local report stages to reuse those judgments.

Check `treg catalog get openrouter.ai-judge.decide` before paid runs. As checked December 6, 2026, the route reserves up to $0.0005 per request and settles to returned `usage.cost`; prices can change. `run.py --max-cost 3` is a preflight reservation check using candidate count, not a live billing monitor. It conservatively counts cached candidates too. The dashboard confidence slider only filters the stored report; it does not rerun allocation, update config, or call a model.

## Additional classifiers: extension ideas

Geographic and service fit are now implemented as an optional second stage and enabled in the Ace example. The other items below remain extension ideas. Add questions in `scripts/score.py:build_questions()`, add required evidence in `build_state()`, and explicitly consume the answers in `allocate.py` and the reports. Adding a question alone will cache its answer but will not change link selection. Keep the five existing answer keys intact unless all consumers are migrated.

- Geographic fit (Choice, implemented): same service area, general information, or wrong area. Supply the source/target areas in the state; a classifier cannot reliably infer scope from a short title. Reject wrong-area service links in allocation.
- Service fit (Noul, implemented): does the destination address the specific service discussed in this paragraph? Supply destination evidence rather than assuming a matching keyword is sufficient.
- Destination depth (Score): use explicit rubric levels such as unrelated, generic overview, and direct answer. Map the returned level to a documented weight only after reviewing labeled examples.
- Duplication (Noul): does the surrounding text already offer this destination or the same reader action? Include existing link context first. Exact duplicate URLs should continue to be checked in code.
- Review priority (Choice): normal, ambiguous, or sensitive claim. Route uncertain suggestions to a reviewer rather than automatically adding links.

Define one clear judgment per question, an explicit abstention path where appropriate, and a small labeled evaluation set. Review false positives, false negatives and acceptance rates before changing thresholds. Retest when wording, candidate order, language or model version changes; probability values from different classifiers need not be interchangeable.

## Geographic and service fit: implemented

`fit.py` runs after the original target-selection judgments and before allocation. It evaluates only the selected destination for each paragraph; it does not apply one paragraph-wide judgment to all candidates. Both questions share one pair-specific request. The original five judgments remain available unchanged.

Geographic fit (Choice) returns `same_area`, `general_information`, or `wrong_area`. It receives the source paragraph, source and target URLs, page-specific geographic excerpts, and office coverage excerpts from a configured, crawled evidence page. Office membership is mapped through a URL prefix; coverage must come from that office's page content. An office URL alone is not coverage evidence. A confident `wrong_area` is rejected in allocation. Missing area evidence or confidence below the configured minimum is held rather than allocated, regardless of the selected geographic label.

Service fit (Noul) asks whether the selected destination directly helps with the paragraph's specific service or task. Its state contains the destination title, H1, description, first body paragraph and up to three body paragraphs selected by word overlap, bounded to 3,000 characters. It distinguishes explicit repair/replacement, interior/exterior and residential/commercial scope where evidence permits. A shared keyword or broad handyman category alone is insufficient. This excerpt selection is a local heuristic, not an exhaustive reading of the destination.

## Fit configuration and run commands

Set `fit.enabled: true` in the audit config. `fit.min_geographic_confidence` and `fit.min_service_fit` default to 0.70. These are initial policy settings, not calibrated guarantees. `fit.office_scopes` maps each `url_prefix` to an `evidence_url` present in `data/pages.json`. Ace maps its North Metro Denver subtree to the crawled office homepage, whose text documents its coverage. Other projects must supply their own verified scope mappings. New projects default to disabled.

From the audit directory, run `python <skill>/scripts/fit.py --max-cost 1`, then run `allocate.py`, `anchors.py`, `report.py` and `decisions.py` from the same skill scripts directory. Set `JEV_WORKDIR` if invoking from elsewhere. The full runner invokes the fit stage automatically when enabled and budgets its reservation estimate from the remaining run allowance. The standalone fit stage checks balance and reserves a worst-case estimate including up to three attempts per request.

Responses and the exact supplied evidence are stored under each selected decision's `fit` field in `data/judgements.json`; `data/fit-summary.json` records model, call counts, aggregate usage cost and errors. Request hashes use the model, evidence and questions, so identical second-stage requests reuse the local cache. The shared repository excludes that request cache. Re-scoring from a fresh clone can incur new charges; rebuilding reports from stored judgments is local.

## Fit outcomes and review

Allocation rejects `wrong_area` and `service_mismatch`; it holds `geography_uncertain` and `fit_missing`. Failed or missing judgments do not silently pass. The selected source/paragraph/target identity must match the saved fit result. The existing base gates still run first, so the report shows the first failing policy even when a later fit judgment also failed. Rejected destinations are not replaced with a second-choice candidate in this implementation.

Cards show geographic label, geographic confidence and service-fit probability. The dashboard CSV, decision CSV, internal-links CSV, and workbook Fit checks sheet expose these values. Detailed evidence remains in the aggregate judgment JSON for review. A changed judgment set uses a new dashboard approval-storage key so approvals from a previous link plan cannot carry over. All surviving anchors still require human review; no live page is edited.

Positive evaluation fixtures include a documented in-area office destination and a drywall-repair paragraph with a destination explaining that task. Negative fixtures include explicit incompatible coverage and an unrelated painting destination for a gutter-cleaning task. Missing coverage evidence, a generic services hub, and ambiguous repair/replacement pairs require review. These are test examples, not claims about real office coverage. Review labeled geography and service examples before loosening thresholds; neither score is proof of correctness.

## Alternative classifiers and models

The current runner has no pluggable provider adapter or YAML list of classifiers. A different Jev model can be selected with `JEV_MODEL` if the Treg route accepts it. A general language model returning structured JSON, a local zero-shot text classifier, or a cross-encoder reranker would require an adapter and evaluation. These are implementation options, not installed integrations or verified equivalent replacements.

A replacement must preserve `answers.best_target` (choice, confidence and probabilities), Noul fields for warrant/anchor/commercial, and the reader-stage labels expected by allocation and reporting, or migrate those consumers together. Rerankers and embeddings supply relevance scores, which are not directly equivalent to Jev's confidence or Boolean probabilities. Refit thresholds on labeled examples, retain a `none` outcome, and keep model/provider identity in cache keys and audit metadata. Model changes alone do not improve crawl coverage or final anchor wording.

## Sources and implementation

Verified against this repository's `score.py`, `allocate.py`, `anchors.py`, `_env.py`, `run.py`, and config template. TypeSafe's primitive definitions: https://docs.typesafe.ai/introduction . Current model/route reference: https://openrouter.ai/typesafe/jev-1.14 . For Treg's exact parameters and current price, use `treg catalog get openrouter.ai-judge.decide`. Documentation checked December 6, 2026; stored audit results retain their original model and date.
