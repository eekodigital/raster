---
"@eekodigital/raster": minor
---

Show missing values as missing, never as zero (null, undefined, NaN, Infinity and -Infinity).

- BarChart, LineChart, RadarChart, DonutChart, ScatterChart and Sparkline accept `null` in their values.
- A missing value is drawn as nothing: a bar chart leaves a "No data" label in the slot; line and radar outlines break at it; donut segments and scatter points are left out; a sparkline's line breaks.
- The keyboard stops on a missing bar, line point or radar value, named "No data", so positions match the data table.
- The data table reads "No data", and the summary counts present values and says how many are missing. With no data at all, the plot and the summary say "No data".
- Stacked series treat a missing value as nothing.
- Values beyond the categories or axes are ignored, with a warning in development.
