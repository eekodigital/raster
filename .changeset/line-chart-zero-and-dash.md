---
"@eekodigital/raster": minor
---

LineChart gets two new options.

- `zero` (default `true`): set `zero={false}` to fit the value axis to the data instead of always starting at 0, so small movements in large values stay visible. The axis runs from the lowest to the highest value (and any reference lines), rounded out to tick values, so no point is clipped. Equal values get a small span around them. Charts that don't set it are unchanged.
- `lineStyle` on each series (`"solid"`, `"dashed"` or `"dotted"`): draws the line with that pattern and repeats it in the legend swatch, so series that differ only by colour can still be told apart (WCAG 1.4.1). The `LineStyle` type is exported.
