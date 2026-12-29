---
"@eekodigital/raster": patch
---

Stop writing values that aren't zero as "0". The default number format now gives up to two significant figures below 1 (0.004 reads "0.004", 0.5 reads "0.5"), a value axis gets as many decimals as its tick step needs so no two ticks read alike, and a donut share that isn't 0% or 100% gets decimals until it doesn't round to either ("0.4%", "99.6%"). A custom `formatValue` is unchanged.
