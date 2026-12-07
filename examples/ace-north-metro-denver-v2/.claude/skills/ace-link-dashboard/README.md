# Ace North Metro Denver link dashboard skill

This is a project-local agent skill for maintaining the standalone internal-link report at `out/jev-dashboard.html`. Claude Code discovers it from `.claude/skills/ace-link-dashboard/SKILL.md` when working in this project. Other coding agents can read the same file and its `references/` directory.

## Quick start

From the audit project root:

```bash
python .claude/skills/ace-link-dashboard/scripts/rebuild_dashboard.py
```

The script applies `assets/ace_dashboard_template.html` to the current report data. It does not crawl pages, call Jev, spend Treg funds, or change the live site. Refresh the browser tab after rebuilding.

## Files

| File | Purpose |
|---|---|
| `assets/ace_dashboard_template.html` | Editable Ace red HTML, CSS, and JavaScript source |
| `scripts/rebuild_dashboard.py` | Rebuilds the HTML UI while preserving embedded audit data |
| `references/DESIGN.md` | Brand palette and layout behavior |
| `references/DATA-AND-INTERACTIONS.md` | Report data, approvals, filters, and exports |
| `references/BUILD-AND-QA.md` | Rebuild workflow and checks |
| `../../../out/jev-dashboard.html` | Generated report to open in a browser |

The parent audit project also contains `config.yaml`, `data/`, the CSV and Excel outputs, and the scoped 43-URL sitemap. `config.yaml` points the full Jev report generator at this Ace template, so a report regeneration keeps the theme and tutorial.

To ask Claude Code for a change: “Use the ace-link-dashboard skill to update the tutorial modal, rebuild the dashboard, and verify it at desktop and mobile widths.”
