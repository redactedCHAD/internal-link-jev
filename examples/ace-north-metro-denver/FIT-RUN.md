# Geographic and service fit run

Checked all 438 selected destinations from the saved 43-page Ace crawl with typesafe/jev-1.13. All responses are available in data/judgements.json. Reported fit usage totals $0.035707014, including cached responses; this is not a separate invoice reconciliation.

The strict fit policy holds 118 decisions for uncertain geographic coverage and rejects 40 for service fit after the original filters. It produces 34 allocated links and 29 reviewable anchors across 18 source pages. No confident wrong-area rejection remained after applying the confidence gate.

Comparison with the original 61 suggestions: 21 pass both new gates, 29 are held for geographic confidence, and 11 fail the service threshold. Reallocation adds other eligible candidates, yielding 29 final suggestions. These numbers describe model policy outcomes, not verified error counts.

The original dashboard is preserved at out/jev-dashboard-pre-fit.html. The strict run is at out/jev-dashboard.html. Geographic uncertainty between same-area and general-information can suppress otherwise useful links. The initial 0.70 thresholds have not been calibrated against a human-labeled set. Treat this run as a conservative comparison; advisory flags are the recommended next refinement before using these checks as default hard filters.

Verified all 29 final links satisfy the configured fit gates. Six offline tests pass, and the desktop/mobile modal, fit banner and approved CSV export were checked without JavaScript errors. All proposals still need human review; no live site changes were made.
