---
"@eekodigital/raster": patch
---

LineChart, BarChart and ScatterChart warn in development when a reference line is left out: its value is not a finite number, it falls off the plot, or it has no axis to sit on (an x line on a LineChart without a time axis). Before, such a line was dropped silently. `[raster] LineChart: reference line "Target" is NaN; it is not a finite number, so it is not drawn.`
