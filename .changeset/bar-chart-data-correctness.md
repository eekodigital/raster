---
"@eekodigital/raster": minor
---

Fix bar charts and other data-correctness bugs.

- Bars with negative values draw from a zero baseline, with a solid zero line.
- When values go below zero, the plot edge is drawn as an ordinary gridline.
- Horizontal bar charts draw gridlines on the value axis by default.
- The zero line and the axis line snap to whole device pixels, so a horizontal chart's zero line is as dark as a vertical one's at any width.
