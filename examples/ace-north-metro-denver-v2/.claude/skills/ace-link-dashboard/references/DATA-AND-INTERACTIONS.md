# Report data and interactions

## Audit snapshot

The December 6, 2026 office audit has 43 scoped pages, 688 Jev decisions, and 61 proposed links across 30 source pages. The scope is the North Metro Denver office subtree in `sitemap.xml`. These counts are data, not hardcoded UI copy; the dashboard reads them from its embedded payload.

`out/jev-dashboard.html` contains `const DATA = /*__DATA__*/{...};`. The Ace template contains `/*__DATA__*/null` as its injection marker. `scripts/rebuild_dashboard.py` copies the current JSON payload into the editable template, preserving all decisions while changing the UI.

Payload fields:

- `summary`: site, crawl date, model, page and decision counts, cost, thresholds, caps, and outcome labels.
- `urls`: de-duplicated `[path, title]` pairs referenced by number in decision rows.
- `rows`: compact decisions. Key fields include `o` (outcome), `s` (source URL index), `t` (paragraph), `a` (anchor), `k` (candidate targets and probabilities), `j` (Jev choice), `c` (confidence), and `p` (paragraph number).

The full audit sources are in `data/pages.json`, `data/candidates.json`, `data/judgements.json`, `data/allocation.json`, and `data/links.json`. The standalone rebuild script preserves the current payload; the Jev report generator recomputes it if audit data changes.

## Interaction contract

- The **Linked** chip shows proposed links. All Ace proposals display **Needs review** because anchor selection is rule based.
- **Approve** and **Reject** update an object in `localStorage` with key `jev-approvals:<site>:<date>`. These choices are local to that browser and report date.
- **Download approved links** exports only approved linked rows. **Download this view** exports whatever decisions match the active filters.
- Search, reader-stage select, sort, and status chips change the visible decision list. The confidence slider is a what-if filter; it does not call Jev or change allocation.
- **Pages that gain links** summarizes target pages and their contextual inbound counts at crawl time.
- The dashboard is read-only with respect to `acehandymanservices.com`; no approval button edits the site.

## Jev documentation

The Read me / Jev button opens the tutorial dialog with a detailed Jev, configuration and classifier guide. The canonical written guide is `docs/JEV.md` at repository root, also included in the root README. Keep modal explanations aligned with that guide and actual script behavior. Geographic and service fit are implemented and enabled for Ace; the remaining classifier ideas require code changes. Fit fields gf/gc/sf store geographic label, geographic confidence, and service probability. Wrong-area and service mismatch outcomes are rejected; uncertain/missing fits are held. Approval storage includes the judgment-set hash after fit scoring.
