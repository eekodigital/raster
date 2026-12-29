---
"@eekodigital/raster": minor
---

Fix Gauge and LinearGauge giving invalid ARIA from data, and say the value against its scale to assistive technology.

- A finite value outside `min` to `max` is drawn pinned at the end, and `aria-valuenow` is held to the scale, so it always lies between `aria-valuemin` and `aria-valuemax`. The real value is in `aria-valuetext` ("120 of 100") and the visible text ("120").
- A value that isn't a finite number (`null`, `undefined`, `NaN`, `±Infinity`), or a `min` that isn't below `max`, is no usable value. The gauge is then not a meter (a meter must have `aria-valuenow`, and there is none to give): it is `role="img"` named "{title}: No data", shows "No data" and an empty track. It never writes `NaN` into an attribute.
- Both gauges say their value against the scale in `aria-valuetext`: "60 of 100", or "45 on a scale of 20 to 100" when `min` isn't 0. The visible text is the formatted value alone ("60"): the fill shows the scale. This is a visible change: **LinearGauge's default visible text was "60 / 100" and is now "60"**. An author's `formatLabel` still overrides the visible text only, and `formatValue` formats the value, `min` and `max`. Gauge's visible text is unchanged ("60"), and `formatValue` now applies to the scale in `aria-valuetext` as well: a `formatValue` that adds "%" reads "42% of 100%" to a screen reader.
- Gauge's centre text now has clear space from the ring at every size: the text box is sized from the ring's inner diameter and the value's font size shrinks for longer text ("No data", "1,200"). A long title wraps to two lines, then truncates. The ring is unchanged.
- New label `gaugeValue({ value, min, max, fromZero }, n)` (and type `GaugeValueParts`) words that text, so translations can reorder it. Gauge and LinearGauge's `labels` prop widens from `locale` to `locale`, `noData` and `gaugeValue`.
