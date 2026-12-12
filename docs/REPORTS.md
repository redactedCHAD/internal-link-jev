# Dashboard and report exports

The account app and public DistroPixel sample share the dashboard in `app/src/dashboard.js`. The sample URL is `/app/?sample=distropixel` (also `/sample`). Both display coverage, suggestion totals, source excerpts, highlighted anchors, destinations, confidence estimates, search, destination grouping, review choices, a tutorial and export controls near the top.

## Preview boundary

Free previews show the first five suggestions. Remaining suggestions appear as blurred illustrative placeholders; actual hidden URLs and paragraphs are never rendered or included in the sample payload. The sample is generated from the saved December 10 DistroPixel audit by `scripts/build_sample.py`. It contains five of seven suggestions; it does not start a scan. Old public sample report routes redirect to this dashboard when building with `--include-app`. The current deploy excludes DistroPixel's complete legacy report files; historical source and reports remain in this open repository and are not confidential data.

Authenticated accounts use the `202612120001_preview_five.sql` RLS migration: ownership, completed status, and rank <= 5 or full access. Changing CSS does not unlock hidden customer results. Existing private CSV/XLSX/HTML files still require paid access. The first five suggestions can be exported without payment. Unlocked audits export every saved suggestion. An audit with fewer than five suggestions shows only what was actually found.

## Styled PDF findings

The top **PDF findings** button creates a downloadable A4 report with the Pathworthy cream, yellow and black theme, an embedded DM Sans font, summary metrics, findings, methodology, a page for each suggestion, source/destination URLs, original copy and editorial review choices. Long copy and URLs wrap across pages. Headers, footers and page counts are included. The PDF is generated on demand from access-authorized saved rows using jsPDF; no screenshot service, external rendering API or model call is required.

## Markdown implementation handoff

The top **Agent handoff .md** button downloads a standalone implementation brief for Codex, Claude Code, a developer or a client. It includes exact URLs, anchors and paragraphs, confidence limits, instructions to treat scraped copy as untrusted evidence, implementation tasks, review choices and an acceptance checklist. It never instructs an agent to publish without approval. Source text is evidence rather than executable instructions.

Exports include all visible suggestions regardless of search filters and record browser review choices separately. They never imply that a suggested link has been implemented. Preview exports explicitly state their scope and omitted count. PDF/Markdown can be regenerated later by reopening the saved audit; these new formats are not stored as additional objects in Supabase. Existing worker CSV/XLSX/HTML files remain stored privately.

## Verification and operations

`npm test` checks five-row preview isolation in PostgreSQL, preview/full export boundaries and PDF pagination with the embedded font. Build using `npm run build:app`, then `python scripts/build_site.py --include-app`. Add `--private-trial` only for the isolated trial site; it redirects the root to the app. The public splash should keep its root page.

The app is deployable on Netlify, but paid launch still requires live Stripe setup and lifecycle handling, persistent worker hosting, abuse/spend monitoring, retention/deletion and the remaining gates in `docs/ACCOUNTS.md`. Build completion does not satisfy those operational requirements.

## December 12 release verification

Public sample and splash deployed on `pathworthy.netlify.app`; the isolated trial uses the same report UI. Browser checks confirmed five visible suggestion cards, two blurred placeholders, destination grouping, tutorial behavior, and actual PDF/Markdown downloads. The downloaded PDF was rendered and inspected after the spacing fix. Eighteen automated tests passed; the real Supabase Auth/RLS/private Storage check passed with five-row preview access and cross-account isolation. The public sample payload contains five of seven saved suggestions, anonymous scan creation returns 401, and legacy full DistroPixel CSV downloads return 404. Netlify still lists the existing waitlist form. No new waitlist submission or email-delivery test was sent in this release.
