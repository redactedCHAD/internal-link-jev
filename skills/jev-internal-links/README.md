# Jev Internal Links

Find internal link opportunities with Jev through Treg and a local reviewable report.

This Codex adaptation crawls your site, asks **Jev** (TypeSafe AI's decision model) through Treg which page each paragraph should link to, applies rules you control, and hands you a report you can approve from.

![The report](docs/dashboard.jpg)

## What it does

1. **Crawls** every page in your sitemap and splits it into paragraphs. This step is free.
2. **Shortlists** the 4 most related pages for each paragraph, using a small model that runs on your computer. This step is also free.
3. **Asks Jev**, in one call per paragraph: which of these pages is the most useful next step for this reader, or none? It also asks whether the paragraph needs a link, whether there's a natural phrase to link, where the reader is (learning, comparing or ready to buy), and whether the paragraph is a sales pitch. Jev answers with probabilities, not text. About $0.04 per 1,000 paragraphs.
4. **Applies your rules** from `config.yaml`:
   - a minimum confidence
   - at most 3 new links per page and 8 per target
   - one link per page-and-target pair
   - a bonus for pages nothing links to, and for your offer pages when the reader is ready to buy

   This step is free, and you can re-run it as often as you like.
5. **Picks anchor text** locally with conservative word matching. The anchor must already be in the paragraph, word for word, so nothing on your page gets rewritten. Every selected anchor is marked for human review.
6. **Builds the report**: an interactive dashboard, a styled spreadsheet and CSVs.

The original project's $0.75 example used OpenRouter and Claude pricing, so it does not predict this adaptation's cost or link count. The runner caps Treg Jev reservations at $3 by default.

## Install

You need Codex, Python 3.10+, and a signed-in Treg CLI with sufficient balance. Check the current Jev price with `treg catalog get openrouter.ai-judge.decide`.

```bash
python -m pip install -r ~/.codex/skills/jev-internal-links/requirements.txt
treg login
```

## Use

In Codex, just ask:

> Find internal linking opportunities for example.com

Or run it yourself:

```bash
python ~/.codex/skills/jev-internal-links/scripts/run.py https://example.com
```

The report opens when it's done. Everything is saved in `./jev-links/example.com/`.

For a JavaScript-rendered site, add `--render --refresh` (requires Playwright and Chrome/Chromium). To audit one office or section of a large site, create a local sitemap XML containing only that section's URLs, then pass `--sitemap path/to/scoped-sitemap.xml --dir path/to/separate-output`.

Then open `jev-links/example.com/config.yaml`, list your offer pages under `money_pages`, and run the same command again. Re-runs are nearly free, because every answer is cached.

## What you get

| File | Use it to |
|---|---|
| `out/jev-dashboard.html` | Read every decision in context, drag the confidence slider, approve or reject links, and export the approved ones |
| `out/jev-decisions.xlsx` | Work in a spreadsheet. Upload it to Google Drive and it opens as a formatted Google Sheet |
| `out/internal-links.csv` | Give your developer or VA the approved list |

## Good to know

- **Review all links.** Jev makes high-volume decisions, and the local anchor picker can produce awkward wording. A human approves the list.
- **Any language.** Non-English sites are detected and handled automatically.
- **It doesn't edit your site.** You get a list to apply. Nothing is changed for you.
- **Rankings aren't promised.** To measure impact, compare linked pages against similar unlinked ones in Search Console after 60 to 90 days.
- Jev's API is in early access. Check TypeSafe's terms before running it on client sites.

## Built by

[AI Ranking](https://airankingskool.com). Learn AI-powered SEO with the community that built this.

MIT licensed.

## Detailed Jev guide

See [Jev, configuration and classifier extensions](docs/JEV.md) for the five judgments, allocation controls, cache/cost behavior, and alternative classifier integration requirements.

