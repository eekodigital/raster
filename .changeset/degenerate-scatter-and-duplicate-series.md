---
"@eekodigital/raster": patch
---

ScatterChart with one point, or identical points, now has at least two distinct ticks on each axis: the axis opens around the value (by half of it, or by 1 at zero). Two series with the same name in a LineChart, BarChart, RadarChart or ScatterChart no longer repeat a React key, so both are drawn and React no longer warns; series and legend items are keyed by position, and so are a RadarChart's axes, so two axes with the same name no longer share a key.
