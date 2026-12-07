# Internal Link Jev

Internal-link audits through Treg, with local anchor selection and reviewable dashboards.

## Agent installation

Copy `skills/jev-internal-links` to `~/.codex/skills/jev-internal-links` for Codex or `~/.claude/skills/jev-internal-links` for Claude Code. Read its SKILL.md and README.md for Python requirements and Treg authentication. No OpenRouter API key is required.

## Ace example

Open `examples/ace-north-metro-denver/out/jev-dashboard.html` in a browser. It includes the Ace red theme, tutorial popup, and reviewable link suggestions.

For Claude Code, start in `examples/ace-north-metro-denver` and use `.claude/skills/ace-link-dashboard/SKILL.md`. That package includes references, an editable template, and a local rebuild script:

```sh
python .claude/skills/ace-link-dashboard/scripts/rebuild_dashboard.py
```

Rebuilding preserves embedded audit data and makes no paid API calls. Suggestions require human review; dashboard approvals do not edit the live website.

Adapted from [NicoSKOOL/jev-internal-links](https://github.com/NicoSKOOL/jev-internal-links), under the MIT license included in the skill folder. Ace branding and example page content belong to their respective owners.


# JEV: how this audit works

## What Jev does

Jev is TypeSafe's model for structured judgments. You supply evidence (the state), questions, and allowed answers. Choice returns a label, probabilities and confidence; Noul returns a yes/no probability; Score evaluates an ordered rubric. The current audit uses Choice and Noul. These are model estimates: a high score is not proof that a link is correct or that it will improve rankings.

This repository calls Jev through the Treg CLI route `openrouter.ai-judge.decide`, using Treg authentication. The route's name identifies the upstream service; users do not need an OpenRouter API key. A connected Treg MCP session does not automatically authenticate the CLI used by these Python scripts.

## From sitemap to proposed links

1. Crawl the scoped sitemap and extract paragraphs, page titles, descriptions and existing internal links. Only discovered, successfully extracted pages can participate. Use `--render --refresh` when a site's HTML is only a JavaScript shell.
2. Local sentence embeddings shortlist related target pages for each eligible paragraph. The default keeps up to four candidates above similarity 0.25 from paragraphs of at least 25 words. Similarity retrieves candidates; it is not Jev's confidence.
3. For each shortlisted paragraph, send one Jev request containing the source title, paragraph, and candidate titles plus descriptions (or H1 text, truncated to 200 characters). Jev does not browse the destination or inspect its full body during this step. Five questions are evaluated against that same state.
4. Local allocation rejects weak judgments, scores surviving links, and applies spacing, duplicate-pair and volume limits. Targets with fewer measured inbound links receive a bonus; commercial paragraphs receive a penalty.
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

These are proposed extensions, not configurable features already enabled. Add questions in `scripts/score.py:build_questions()`, add required evidence in `build_state()`, and explicitly consume the answers in `allocate.py` and the reports. Adding a question alone will cache its answer but will not change link selection. Keep the five existing answer keys intact unless all consumers are migrated.

- Geographic fit (Choice): same service area, general information, or wrong area. Supply the source/target areas in the state; a classifier cannot reliably infer scope from a short title. Reject wrong-area service links in allocation.
- Service fit (Noul): does the destination address the specific service discussed in this paragraph? Supply destination evidence rather than assuming a matching keyword is sufficient.
- Destination depth (Score): use explicit rubric levels such as unrelated, generic overview, and direct answer. Map the returned level to a documented weight only after reviewing labeled examples.
- Duplication (Noul): does the surrounding text already offer this destination or the same reader action? Include existing link context first. Exact duplicate URLs should continue to be checked in code.
- Review priority (Choice): normal, ambiguous, or sensitive claim. Route uncertain suggestions to a reviewer rather than automatically adding links.

Define one clear judgment per question, an explicit abstention path where appropriate, and a small labeled evaluation set. Review false positives, false negatives and acceptance rates before changing thresholds. Retest when wording, candidate order, language or model version changes; probability values from different classifiers need not be interchangeable.

## Extension idea: geographic fit

Proposed classifier: `geographic_fit` (Choice), evaluated for each source paragraph and candidate destination pair. Ask: "Does this destination serve the location and audience described in the source evidence? Treat an explicit incompatible service area as a mismatch; use unknown when coverage is missing."

Supply the source office, source paragraph, explicit city or service-area references, target office, destination service-area text, and whether the destination is a general informational page. Geographic evidence should come from extracted page content or reviewed office metadata. A URL slug or matching city name alone does not establish service coverage.

Suggested labels: `same_area` (coverage is supported), `general_information` (useful information without a location-specific booking restriction), `wrong_area` (explicit incompatible coverage), and `unknown` (insufficient or conflicting evidence). These labels are a proposed schema, not active config options.

Proposed allocation policy: reject a confidently identified `wrong_area` destination; require manual review for `unknown` or low-confidence judgments; allow `same_area` and `general_information` to continue through the existing warrant, anchor, and service checks. Exact office-ID restrictions, when required by the project, should be deterministic rules. Avoid treating adjacent cities as incompatible without coverage evidence.

Example review cases: a North Metro Denver paragraph linked to an office page whose documented service area covers the referenced location is a positive case; an explicitly incompatible office booking page is a negative case; a national drywall explainer can be general information; a destination with no coverage evidence is unknown. These are evaluation fixtures, not claims about Ace's actual office coverage.

## Extension idea: service fit

Proposed classifier: `service_fit` (Noul), evaluated per source paragraph and candidate destination pair. Ask: "Does this destination directly help the reader with the specific service or task discussed in the paragraph, based on the supplied destination evidence? A broad handyman category or a shared word alone is insufficient."

Supply the source paragraph and task, plus the target title, H1, service description and a bounded relevant body excerpt. Include explicit scope distinctions such as repair versus replacement, interior versus exterior, and residential versus commercial when present. The current Jev state only includes brief candidate metadata, so richer destination extraction is a prerequisite for this extension.

Proposed allocation policy: apply a minimum service-fit probability before the weighted allocation step. Tune the threshold on manually labeled examples rather than copying another classifier's threshold. Missing destination evidence should trigger a separate evidence check and manual review; a Noul probability alone cannot distinguish missing evidence from an actual mismatch. Preserve `none` when no target meets the requirements.

Example review cases: a paragraph about patching damaged drywall with a destination that explains drywall repair is a positive case; a gutter-cleaning paragraph with an unrelated interior-painting destination is a negative case; a generic services hub with no task details needs review. Check ambiguous repair/replacement pairs and related-but-different services in the evaluation set.

## Implementing both extensions

These extensions are documentation proposals; neither is enabled by this update. Add the evidence to `build_state()` and questions to `build_questions()` in `score.py`, then validate and consume the answers in `allocate.py`. The existing request chooses among several targets, so a per-pair classifier needs separate pair-scoped questions with stable target identifiers, or a second-stage request for the selected target. Recheck the cost estimate if introducing extra requests. One paragraph-wide answer must not be applied to every candidate.

If exposing controls, define and validate new config fields in code first, document their defaults and missing-answer behavior, and expose each classifier result and rejection reason in the dashboard and exports. Retain old aggregate judgments as historical data. Changed state/questions create new cache keys and may incur new charges on a future scoring run. Evaluate geography and service fit separately and together before using them to filter real link suggestions.

## Alternative classifiers and models

The current runner has no pluggable provider adapter or YAML list of classifiers. A different Jev model can be selected with `JEV_MODEL` if the Treg route accepts it. A general language model returning structured JSON, a local zero-shot text classifier, or a cross-encoder reranker would require an adapter and evaluation. These are implementation options, not installed integrations or verified equivalent replacements.

A replacement must preserve `answers.best_target` (choice, confidence and probabilities), Noul fields for warrant/anchor/commercial, and the reader-stage labels expected by allocation and reporting, or migrate those consumers together. Rerankers and embeddings supply relevance scores, which are not directly equivalent to Jev's confidence or Boolean probabilities. Refit thresholds on labeled examples, retain a `none` outcome, and keep model/provider identity in cache keys and audit metadata. Model changes alone do not improve crawl coverage or final anchor wording.

## Sources and implementation

Verified against this repository's `score.py`, `allocate.py`, `anchors.py`, `_env.py`, `run.py`, and config template. TypeSafe's primitive definitions: https://docs.typesafe.ai/introduction . Current model/route reference: https://openrouter.ai/typesafe/jev-1.14 . For Treg's exact parameters and current price, use `treg catalog get openrouter.ai-judge.decide`. Documentation checked December 6, 2026; stored audit results retain their original model and date.

