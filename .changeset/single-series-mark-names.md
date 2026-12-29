---
"@eekodigital/raster": patch
---

A mark's name no longer repeats the series name when a chart has one series (LineChart, BarChart, RadarChart and ScatterChart), as `MarkLabelParts.series` is documented ("omitted for single-series charts"). A single-series LineChart point reads "2 December 2026: −1,500, 2 of 3" and not "Daily reported units, 2 December 2026: −1,500, 2 of 3", as the chart's own name already says what it is. A custom `labels.mark` now receives no `series` for a one-series chart (it was passed on LineChart, RadarChart, and BarChart or ScatterChart with a one-item `series` array); this matches the documented contract, so it is a patch.
