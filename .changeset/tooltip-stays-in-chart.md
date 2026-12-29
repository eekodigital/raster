---
"@eekodigital/raster": patch
---

Keep the tooltip within the chart and make it meet WCAG 1.4.13 (content on hover). A long tooltip now wraps (at most 20rem, and never wider than the chart) and sits below the mark when there is no room above it, as it already moved sideways at the edges. Escape dismisses a tooltip opened by hovering, wherever focus is. The pointer can move from a mark onto its tooltip without it disappearing, and it stays until the pointer leaves both.
