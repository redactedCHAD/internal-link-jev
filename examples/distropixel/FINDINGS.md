# DistroPixel internal-link audit

Run December 10, 2026 against the live https://distropixel.com/sitemap.xml. All 15 sitemap URLs were fetched successfully; 133 paragraphs were extracted. Listing pages, the public style guide, and legal pages were excluded as link sources. 79 paragraphs were eligible and 71 had related candidates, covering 244 source/target pairs.

Jev evaluated those 71 paragraphs with typesafe/jev-1.13-20260917. No API errors were returned. Reported model usage: $0.002419452. These are usage figures, not an invoice reconciliation or a promise of future audit cost.

## Results

- 38 decisions fell below the confidence threshold; 9 selected no destination.
- 13 links survived allocation; 7 had a selected anchor, across 6 source pages.
- 6 allocated links had no clean anchor and are retained in the decisions report.
- All 7 selected anchors require human review. No edits were made to distropixel.com.

## Examples selected for the product splash

- Creative production → Andromeda Meta ad case study, using “short-form videos.”
- Marketing measurement → Search, content and paid media guide, using “educational content.”
- Paid media → Web conversion service, using “New pages.” This phrase is broad and needs contextual review.

## Editorial limits

Three generated anchors are sentence fragments: “strategy should,” “creative needed,” and “One explains.” They remain flagged for review in the dashboard rather than being presented as publication-ready links. Model confidence does not establish anchor quality. The source/target decisions and exact source text are retained in data/judgements.json and the exports.

Inbound counts measure links extracted from the crawled main content, not the whole web or a full-site navigation graph. Sitemap scope does not prove all public pages were found. Contact has no extracted paragraphs and is a destination only. The geographic/service extension is disabled for this run; the original review-first workflow remains the default.

## Rebuild

With JEV_WORKDIR set to this folder, run allocate.py, anchors.py, report.py and decisions.py from ../../skills/jev-internal-links/scripts. The custom dashboard template is dashboard_template.html. These report stages reuse existing judgments without model charges. Local request caches are omitted from Git; a fresh scoring run from a clone can be billed again.
