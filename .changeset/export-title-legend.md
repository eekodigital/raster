---
"@eekodigital/raster": patch
---

Exported SVG and PNG images (`@eekodigital/raster/export`) now include the chart's title and legend, so a chart of several series can be read away from the page. A round gauge's title, which sits below the ring, is included too, and a map's legend, including its colour scale. The text is the page's own, so the wording and number formatting match (for example the minus sign), and a title hidden with `hideTitle` stays out. Passing the chart's `<svg>` itself still exports the bare chart.

- Text that wraps on the page is written line by line, each where its line is, and the file is sized to hold every piece, so a long title is no longer cut off.
- A gauge's value and a donut's centre text are written as SVG text, not as HTML in a `foreignObject`, so they keep their font and size in a file opened by itself.
- `exportPNG` of a gauge works in Chromium (the `foreignObject` tainted the canvas), and rejects, instead of never settling, when the canvas can't be read.
