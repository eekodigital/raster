---
"@eekodigital/raster": patch
---

Stop writing values that aren't zero as "0". The default number format keeps up to three decimals, and only when that would round a value that isn't zero to zero does it extend to two significant figures (0.123 reads "0.123", 0.004 reads "0.004", 0.00012 reads "0.00012"), a value axis gets as many decimals as its tick step needs so no two ticks read alike, and a donut share that isn't 0% or 100% gets decimals until it doesn't round to either ("0.4%", "99.6%"). Ticks for a span as small as 1e-20 or less stay distinct and non-zero (they all read "0" before). A custom `formatValue` is unchanged.
