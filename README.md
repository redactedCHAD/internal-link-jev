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
