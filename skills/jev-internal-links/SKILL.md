---
name: jev-internal-links
description: Audit a website sitemap for internal link opportunities with local embeddings, Jev decisions through Treg, and a reviewable report. Use for internal linking and under-linked page audits.
---

# Jev internal links for Codex and Treg

This is a local adaptation of [NicoSKOOL/jev-internal-links](https://github.com/NicoSKOOL/jev-internal-links). It crawls a sitemap, shortlists targets with local embeddings, calls TypeSafe Jev through Treg, applies allocation rules, selects verbatim anchors locally, and writes HTML, CSV, and Excel reports. It does not edit the website.

## Setup

- Python 3.10+ and the packages in `requirements.txt` are required. Prefer a virtual environment if packages are missing.
- The local `treg` CLI must be installed and signed in (`treg login`). Codex's MCP connection and the local CLI have separate authentication. No OpenRouter API key is needed.
- The current Treg catalog route is `openrouter.ai-judge.decide`, with `typesafe/jev-1.13`. Its reservation ceiling is $0.0005 per call; successful calls settle to the `usage.cost` reported by Jev. Confirm the current route and price with `treg catalog get openrouter.ai-judge.decide` before a new paid run.
- The runner estimates the maximum reservation from the number of eligible passages, checks the Treg balance, and stops above `--max-cost` (default $3). Cached Jev responses incur no new calls.

## Run

From the desired output directory:

```powershell
python <this-skill>/scripts/run.py https://example.com --max-cost 3 --no-open
```

Pass a sitemap URL directly if discovery fails. Results go to `./jev-links/<domain>/` unless `--dir` is set. Re-runs reuse cached responses. `--refresh` re-crawls; it does not invalidate Jev's cache.
For a local branch or location inside a larger site, pass the site's URL plus `--sitemap <local-filtered-sitemap.xml>` and `--dir <separate-project-folder>` so only that scope is audited.
If a crawl reports zero passages because the site renders content in JavaScript, rerun with `--render --refresh`. This uses Playwright and an installed Chromium browser.

The main outputs are `out/jev-dashboard.html`, `out/jev-decisions.xlsx`, `out/jev-decisions.csv`, and `out/internal-links.csv`. Read the report and approve any proposals before editing a site.

## Review after the first run

1. Inspect `data/pages.json` and set the real offer pages under `money_pages` in `config.yaml`; remove paths that do not exist.
2. Add `exclude_sources` patterns for legal pages or listing pages that should not receive links in their body.
3. Re-run the command. Rule and report steps are local; cached Jev decisions are reused.
4. Report page count, decision count, proposed links, Treg usage, the dashboard path, and a few representative links.

## Important limits

- Jev is a judge, not a writer. This adaptation uses a local rule to pick anchor text that already appears in the paragraph. Every proposed link is marked **Review** because the anchor may be awkward or off topic.
- Jev probabilities are model estimates, not calibrated confidence. A human should approve every link.
- The method depends on pages listed in the sitemap and visible HTML. It may miss JavaScript-only content or pages outside the sitemap.
- No ranking improvement is promised. Measure any site changes separately.
- TypeSafe's Jev API is early access; check its terms before using client content.

## Optional geographic and service fit

Enable `fit` in the project config and configure `office_scopes` against crawled office evidence pages. Run `fit.py --max-cost 1` after scoring, before allocation. See `docs/JEV.md` for inputs, gates, cost/cache behavior and report fields. Ace enables both checks.
