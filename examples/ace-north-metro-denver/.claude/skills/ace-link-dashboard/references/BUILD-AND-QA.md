# Build and QA

## For dashboard-only edits

1. Edit `.claude/skills/ace-link-dashboard/assets/ace_dashboard_template.html`.
2. From this project's root, run `python .claude/skills/ace-link-dashboard/scripts/rebuild_dashboard.py` (or `py -3.13` on the current Windows machine).
3. Refresh `out/jev-dashboard.html` in the browser. The existing audit data and browser approvals stay intact.

The Ace `config.yaml` contains `dashboard.template: .claude/skills/ace-link-dashboard/assets/ace_dashboard_template.html`. The full Jev generator at `~/.codex/skills/jev-internal-links/scripts/decisions.py` also reads that setting. Use the full generator only when the underlying audit data changes; dashboard-only work needs no Jev calls.

## Checks

- Desktop: headline, brand red, funnel, filter chips, cards, and export buttons render without horizontal overflow.
- Mobile: the **Tutorial** button remains visible; cards stack; modal can scroll to **Start reviewing** without horizontal overflow.
- Modal: open via button, close via ×, Escape, or **Start reviewing**; focus returns to the trigger.
- Interactions: switch tabs, filter a few cards, approve and reject a link, then confirm export buttons still work.
- Data: the standalone rebuild preserves the 688 decisions and 61 proposed links. Template edits should not change those counts.
- JavaScript: the browser console has no page errors.

Avoid editing `out/jev-dashboard.html` directly: it is generated and a later rebuild will replace those edits.
