# Ace dashboard design reference

## Brand and visual direction

The live North Metro Denver Ace site used `rgb(212, 0, 41)` (`#D40029`) on primary buttons when inspected on December 6, 2026. This dashboard uses that red for the ACE text badge, main action, selected tab, active filter, links, and final funnel stage. The background is a warm pale blush; report cards remain white for reading comfort.

The source tokens are in `assets/ace_dashboard_template.html` under `:root[data-brand="ace"]`. Main values:

| Role | Value |
|---|---|
| Ace red | `#D40029` |
| Darker red for text/hover | `#A90021` |
| Report link red | `#B70025` |
| Pale red highlight | `#FFE7EB` |
| Warm page background | `#FFF8F8` |
| Main text | `#241B1E` |
| Border | `#EBD8DC` |

Typography uses Roboto for controls and body copy, with Roboto Slab for the headline and source paragraphs. The theme is applied only to the Ace project template; the shared default Jev template stays separate.

## Layout

- A compact brand row leads the page, with a visible **Read me / tutorial** button at the right.
- The headline names the North Metro Denver link review and displays the current proposed-link count.
- The five-stage funnel explains how paragraph decisions became proposed links.
- Status chips, filters, decision cards, and exports preserve the original report behavior.
- At narrow widths, cards stack into one column and the tutorial button reads **Tutorial**.

## Modal behavior

The tutorial uses native `<dialog>` so focus stays in the modal and Escape closes it. The close button and **Start reviewing** action also close it. The dialog scrolls internally on small screens, and focus returns to the trigger when it closes. Keep the tutorial copy accurate: Jev judges, rules allocate, local code selects verbatim anchors, and a person approves every proposal.
