---
"@eekodigital/raster": minor
---

LineChart can fit its value axis to the data, and LineChart and RadarChart series can be dashed or dotted.

New:

- `yRange` on LineChart: `"zero"` (the default) always includes 0; `"data"` fits the axis to the data, so small movements in large values stay visible. Charts with `area` or `stacked` ignore it and keep 0. See [Fitted value axis](https://raster.eeko.digital/components/line-chart/#fitted-value-axis).
- `lineStyle` on each LineChart and RadarChart series: `"solid"` (the default, the same as leaving it out), `"dashed"` or `"dotted"`. The line and its legend swatch carry the pattern, so series that differ only by colour can be told apart (WCAG 1.4.1). Dashed and dotted lines keep their pattern in forced-colours mode. The `LineStyle` type is exported.
- `yAxis` in the parts `labels.summary` receives: the value axis's ends, given only when the axis leaves out 0 (with `yRange="data"`). The default summary then adds "Value axis from 1,000 to 1,040."; a custom `summary` has to word it itself.

Changed for existing charts:

- LineChart and RadarChart legends: unchanged unless a series is dashed or dotted, or a LineChart is dense (over 200 points in a series). Then every swatch in that legend is 32 px wide, the marker first and a 2 px line after it, so a whole period of each pattern shows. Dense lines have no markers, so in forced-colours mode the swatch's pattern is what ties each line to its name.
- LineChart: where the value axis crosses 0 (negative values), the gridline at 0 is drawn solid in the axis colour, as a baseline.
- LineChart: values that aren't finite (`NaN`, `Infinity`) are left out of the value axis's range. Before, an `Infinity` made the whole axis `NaN`.
- Value-axis ticks (LineChart, BarChart, ScatterChart) are rounded to their own step rather than to 10 decimal places, so very narrow ranges no longer repeat ticks or put points outside the plot. Other ranges get the same ticks as before.
- Forced-colours mode (Windows High Contrast):
  - gridlines are solid `GrayText` instead of dotted `CanvasText`, so they can't pass for a dotted series; a LineChart's gridline at 0 is `CanvasText`.
  - lines and radar outlines after the first get new patterns, each a rhythm of dashes and dots of its own, so none looks like a dashed or dotted `lineStyle`.
  - bar outlines after the first get new patterns, each showing at least two marks in its 12 px legend swatch, so every series' swatch looks different.
  - legend swatch lines have square ends, so their gaps show.
