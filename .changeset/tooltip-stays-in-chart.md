---
"@eekodigital/raster": minor
---

Keep the tooltip within its chart and make it meet WCAG 1.4.13 (content on hover).

- It never leaves its chart. It sits above the mark; below it only if it fits there; otherwise (or with no `yBelow` to go to) at the top of the chart, over the mark, never above it. A tooltip for a segment of a vertical stack sits beside the stack, level with its bar, not above it, so it doesn't cover the rest of the stack.
- A long tooltip wraps (at most 20rem, and never wider than the chart), and a long word breaks instead of running out of the box.
- The pointer can move from a mark onto its tooltip without it disappearing, and it stays until the pointer leaves both. A bar's tooltip owns the gap between the bar and itself, so the bars between them don't replace it.
- Escape dismisses a tooltip opened by hovering, wherever focus is. While focus is in the chart or the pointer is on it, the key press is heard first (the listener is on the window, capturing), cancelled and stopped, so a dialog around the chart stays open. Otherwise the key is not touched: a tooltip a selection keeps up after focus and pointer have left no longer swallows the Escape meant for a menu, combobox or dialog elsewhere on the page.
- A tooltip that lies over its mark (the tallest bar, a small donut) passes a click on to the mark under it, so `onMarkClick` and selection fire as if the mark had been clicked. Hovering the tooltip still keeps it open.
- `ChartTooltip` gains the optional props `beside` and `bridge`, and `useChartTooltip`'s `show` and `handlers` an optional `reach` (the new exported type `TooltipReach`: `"bridged"` or `"beside"`), for a custom chart whose marks lie between a mark and its tooltip.
