---
name: ace-link-dashboard
description: Edit, rebuild, or explain the Ace Handyman Services North Metro Denver internal-link dashboard, including its red theme, tutorial modal, filters, approvals, and exports. Use when working in this audit project on the report UI.
---

# Ace internal-link dashboard

This project-local skill works in Claude Code and other agents that read `SKILL.md`. Locate the project root by finding `config.yaml`, `data/`, and `out/jev-dashboard.html` above this file.

## Read first

- [Design reference](references/DESIGN.md) for Ace red, typography, responsive behavior, and modal access.
- [Data and interactions](references/DATA-AND-INTERACTIONS.md) for the embedded report structure, approvals, filters, and export behavior.
- [Build and QA](references/BUILD-AND-QA.md) for safe rebuild commands and checks.

## Edit and rebuild

The source UI is [the Ace template](assets/ace_dashboard_template.html). `config.yaml` points the Jev report generator to this template. Edit the template, then rebuild the standalone HTML from the existing embedded audit data:

```bash
python .claude/skills/ace-link-dashboard/scripts/rebuild_dashboard.py
```

Open `out/jev-dashboard.html` and verify desktop and mobile layouts. Test the **Read me / tutorial** button, close button, Escape, filters, approvals, and exports. Rebuilding the UI is local and makes no Treg calls.

## Boundaries

- Keep this dashboard scoped to `/offices/north-metro-denver` pages. Do not change the OutClaw dashboard or the shared default template for Ace-only design requests.
- Do not hand-edit generated report data in `out/jev-dashboard.html`; the embedded payload comes from the audit. Use the template for UI changes.
- All suggested links require human review. The local anchor picker can create awkward phrases; the dashboard does not edit the live website.
- Approve/reject choices are stored only in this browser's local storage for the report date. UI changes should preserve report-specific approval storage and export behavior. A rescored fit report intentionally uses a new judgment-set hash in its storage key.
