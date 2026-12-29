---
"@eekodigital/raster": patch
---

Exported SVG and PNG images (`@eekodigital/raster/export`) now include the chart's title and legend, so a chart of several series can be read away from the page. A round gauge's title, which sits below the ring, is included too. The text is the page's own, so the wording and number formatting match (for example the minus sign), and a title hidden with `hideTitle` stays out. Passing the chart's `<svg>` itself still exports the bare chart.
