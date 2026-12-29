---
"@eekodigital/raster": patch
---

Touching stacked-bar segments and donut segments are now separated (WCAG 1.4.11, non-text contrast). Stacked bars get a thin stroke in the surface colour (`--raster-surface`), and donut segments are held about 2px apart, so each segment's edge meets the surface, which every palette colour contrasts with by at least 3:1. A hairline segment stays drawn, and the baseline and zero line are drawn over the bars, so the separator never covers them. In forced colours the separator is `Canvas`.
