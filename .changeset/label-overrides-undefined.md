---
"@eekodigital/raster": patch
---

A label left `undefined` in the `labels` prop, such as `labels={{ noDataCount: undefined }}` from a missing translation, keeps its default instead of replacing it with `undefined` and throwing when the label is used.
