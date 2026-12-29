---
"@eekodigital/raster": minor
---

RadarChart: a value above an author-set `max` cannot be drawn, and every radar's summary gives its scale. **This is a behaviour change: values drawn today disappear.**

- A value above `max` used to be drawn past the outer ring, over the axis labels, at a place that read as a different value. It now draws nothing (no point, the outline breaks at its axis), and its stop and the table read the real value with "cannot be drawn", as a negative value does. The summary counts it in "N points cannot be drawn.", and development builds warn: `[raster] RadarChart: "Team A", "Speed" is 14; the scale ends at 10, so it is not drawn.`
- Every radar's summary says "Value axis from 0 to 10." (formatted with `formatValue`), so a reader without the picture knows what the values are measured against. A chart with nothing drawn leaves it out.
