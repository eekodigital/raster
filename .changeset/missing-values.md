---
"@eekodigital/raster": minor
---

**If you override `mark`, `summary` or `series`:**

- `mark`: `y` is what 4.1 gave you, plus the new states: a donut segment's `"40 (25%)"`, a value the chart cannot draw `"-20, cannot be drawn"`, a missing one `"No data"`. A 4.1 custom `mark` keeps working and still conveys everything. Before and after: `({ x, y }) => x + ": " + y` works as it did. To reorder or translate, use `({ x, value, state, share }) => ...`, which gives the value, the state and the share separately. `y` is deprecated and removed in 5.0.
- `summary`: `points` is now the points drawn (it was every mark), and `missing` and `cannotDraw` are counts. A custom `summary` doesn't say the new state sentences ("No data for 2 points.", "1 point cannot be drawn.") unless it calls `labels.noDataCount` / `labels.cannotDrawCount` (its third argument is the chart's labels) or uses the counts itself.
- `series`: it is given the points drawn, so it can be lower than the stops in the series.
- A fully typed `ChartLabels` object needs the new required keys (`cannotDraw`, `noDataCount`, `cannotDrawCount`, `gaugeValue`). `ChartLabelOverrides`, the type of the `labels` prop, is unaffected: leave a key out and it keeps its default.

Show missing values as missing, never as zero (null, undefined, NaN, Infinity and -Infinity).

- BarChart, LineChart, RadarChart, DonutChart, ScatterChart and Sparkline accept `null` in their values.
- A missing value is drawn as nothing: a bar chart leaves a "No data" label in the slot; a line breaks at it, with a small "No data" centred in the gap; radar outlines break at it; donut segments and scatter points are left out; a sparkline's line breaks.
- The keyboard stops on a missing bar, line point or radar value, named "No data", so positions match the data table.
- `onMarkClick` is not called at a missing value, so its `value` is always a number. `onSelect` still reports the stop.
- The data table reads "No data", and the summary counts the points drawn and says how many are missing ("No data for 2 points."). With no data at all, the value axis, ticks and gridlines are left out, category labels stay, and one "No data" is centred in the plot; the summary says "No data".
- Stacked series treat a missing value as nothing.
- Values beyond the categories or axes are ignored, with a warning in development.
- LineChart draws no reference lines when every value is missing.
- LineChart `curve="smooth"` is now a monotone curve: it never goes above the higher or below the lower of two neighbouring points, so peaks and troughs sit on real data and the area stays inside the plot. Every run's line and area use the same curve (before, each run's index was passed in as the tension).
- A value outside the range a chart can show (a negative one, on DonutChart and RadarChart) draws nothing. It is treated like a missing one (no segment or point, the radar outline breaks at its axis), but says what it was: the donut table and the radar stop and table read the real value with "cannot be drawn", and the summary says "N points cannot be drawn." Development builds warn. New label `cannotDraw`. A donut zero is a real value, not a missing one: it has no segment and no keyboard stop, but the summary counts it as a point (a mark's place counts only the stops). RadarChart ignores a `max` of 0 or below with a warning.
- New labels `noDataCount(count, n)` and `cannotDrawCount(count, n)` word the summary's state sentences ("No data for 2 points", "1 point cannot be drawn"), without a full stop (the summary adds it; the text centred in the plot uses the sentence as it is), so translations follow their language's plural rules (`Intl.PluralRules`). `summary` receives the chart's labels as a third argument, so the default summary uses an overridden count sentence. `SummaryParts` takes the counts `missing` and `cannotDraw`, never term strings.
- `MarkLabelParts` gains `value` (the bare formatted value, or `noData`), `state` (the `cannotDraw` term, when a real value cannot be drawn) and `share` (a donut segment's percentage). The default `mark` composes `series, position: value, state (share), place` from them, so a translation can reorder the parts. The default names are unchanged. `y` keeps what 4.1 passed, composed in English from the same parts, and is deprecated: it is removed in 5.0.
- The summary's `points` is the number of points drawn: missing points and points that cannot be drawn aren't counted (it was "Total number of marks" in the JSDoc), and a donut's zero is. State sentences come second, right after what the chart is ("Bar chart, 10 points. No data for 2 points. Jan to Dec. Values from 1 to 9."). A bare "No data." is only for a chart whose every point is missing; when points exist but none can be drawn it reads "Donut chart. 2 points cannot be drawn.", and so does the text centred in the plot. A custom `summary` that read `points` as every mark should read it as the points drawn.
- The DonutChart table gives a negative value's real value in its value cell ("-5") and says "cannot be drawn" in its share cell, rather than saying it twice.
- Development warnings name the datum and its value, and say what Raster does: `[raster] DonutChart: "Refunds" is -20; a donut cannot draw a negative value, so it is not drawn.` RadarChart's say "axes" where line and bar say "categories", and agree in number ("the extra 1 is ignored").
- Series group names count the points drawn ("Sales, 10 points"), as the summary does. A mark's place ("4 of 12") still counts every keyboard stop, missing values included, so the two can differ.
