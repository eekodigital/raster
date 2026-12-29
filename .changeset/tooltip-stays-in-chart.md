---
"@eekodigital/raster": minor
---

Keep the tooltip within its chart and make it meet WCAG 1.4.13 (content on hover).

- It never leaves its chart. It sits above the mark; below it only if it fits there; otherwise at the top of the chart, over the mark. A tooltip for a segment of a vertical stack sits beside the stack, level with its bar, not above it, so it doesn't cover the rest of the stack.
- A long tooltip wraps (at most 20rem, and never wider than the chart), and a long word breaks instead of running out of the box.
- The pointer can move from a mark onto its tooltip without it disappearing, and it stays until the pointer leaves both. A bar's tooltip owns the gap between the bar and itself, so the bars between them don't replace it.
- Escape dismisses a tooltip opened by hovering, wherever focus is. While a tooltip is showing, the key press is heard first (the listener is on the window, capturing), cancelled and stopped, so a dialog around the chart stays open; with no tooltip showing the key is not touched.
- `ChartTooltip` gains the optional props `beside` and `bridge`, and `useChartTooltip`'s `show` and `handlers` an optional `reach` (the new exported type `TooltipReach`: `"bridged"` or `"beside"`), for a custom chart whose marks lie between a mark and its tooltip.
