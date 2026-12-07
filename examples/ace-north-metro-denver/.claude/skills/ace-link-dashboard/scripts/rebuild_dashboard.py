#!/usr/bin/env python3
"""Rebuild the Ace dashboard UI from its template, keeping the existing audit data."""
import json
import re
from pathlib import Path


def project_root():
    for parent in Path(__file__).resolve().parents:
        if (parent / "config.yaml").is_file() and (parent / "out" / "jev-dashboard.html").is_file():
            return parent
    raise SystemExit("Could not find the Ace audit project root")


def main():
    root = project_root()
    template_path = root / ".claude" / "skills" / "ace-link-dashboard" / "assets" / "ace_dashboard_template.html"
    dashboard_path = root / "out" / "jev-dashboard.html"
    template = template_path.read_text(encoding="utf-8")
    current = dashboard_path.read_text(encoding="utf-8")
    match = re.search(r"const DATA = (?:/\*__DATA__\*/)?(\{.*?\});\s*const S =", current, re.S)
    if not match:
        raise SystemExit("Could not find the embedded report data in the current dashboard")
    data = json.loads(match.group(1))
    if "acehandymanservices.com" not in data.get("summary", {}).get("site", ""):
        raise SystemExit("The current dashboard does not contain the Ace audit")
    marker = "/*__DATA__*/null"
    if template.count(marker) != 1:
        raise SystemExit("The Ace template must contain exactly one data marker")
    payload = json.dumps(data, ensure_ascii=True, separators=(",", ":")).replace("</", "<\\/")
    rebuilt = template.replace(marker, "/*__DATA__*/" + payload, 1)
    temporary = dashboard_path.with_suffix(".html.tmp")
    temporary.write_text(rebuilt, encoding="utf-8")
    temporary.replace(dashboard_path)
    print(f"Rebuilt {dashboard_path}")
    print(f"Kept {len(data['rows'])} decisions and {sum(row['o'].startswith('linked_') for row in data['rows'])} proposed links")


if __name__ == "__main__":
    main()
