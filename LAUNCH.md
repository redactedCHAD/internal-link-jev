# Pathworthy launch

Live site: https://pathworthy.netlify.app
Netlify project: pathworthy (53fd7750-7e00-4ae1-9170-ac11ef66ac52).

Brand: Pathworthy, cream/black/yellow, custom route-shaped P logo. The hero is an interactive view of saved DistroPixel audit evidence, including real source text, anchors, selected destinations and model scores.

Planned hosted pricing: one-off $39 for up to 500 pages; Solo $29/month for three audits and 1,000 pages total; Agency $79/month for fifteen audits and 5,000 pages total. The agent skill stays free. Confirmed free preview tier: up to 100 pages, three full suggestions, with remaining results and exports paid. Hosted scanning/billing is not implemented; plan links collect waitlist interest.

## Waitlist

Static form: pathworthy-waitlist, form ID 6b1ad221417254a794468603. Form detection is enabled through processing_settings.ignore_html_forms=false. Email hook 6b1ad211cb129a5ad8a06e8b sends submission_created notifications to dyorapperal@gmail.com with subject Pathworthy waitlist signup. The hook is not restricted, disabled or awaiting recipient confirmation.

A single authorized launch verification was submitted through the live browser form on December 10, 2026. It reached /thanks/, was stored under this exact form (submission ID 6b1ad26604cdb88116787800), and the matching notification was found in the recipient Gmail inbox (message ID 1a260c5e421fd845). The website field identifies it as pathworthy-launch-check=20261210. This record is launch verification, not customer demand. No raw submission export or IP address is included in the repository.

## Checks

Verified the three prices and allowances, plan-to-waitlist selection, required consent, new logo, hero example controls, actual model scores, modal behavior and desktop/mobile layouts. All linked public routes return HTTP 200. Raw audit JSON is excluded from the public deploy bundle and returns 404. Source remains in the repository; Netlify publishes only publish/ from scripts/build_site.py.

## Deploy

Run python scripts/build_site.py, then netlify deploy --prod --dir publish --no-build. The local .netlify link is ignored by Git. Set the explicit project ID if deploying from a fresh checkout. Keep Netlify form detection enabled and redeploy after form markup changes. Netlify can filter genuine submissions as spam; investigate the exact stored submission and delivery before claiming a notification worked.
