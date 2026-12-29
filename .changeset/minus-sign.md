---
"@eekodigital/raster": patch
---

Write negative numbers with the minus sign (U+2212, "−40") instead of a hyphen ("-40") in ticks, reference-line labels, mark names, tooltips, gauges (the visible value and `aria-valuetext`) and the summary, because a hyphen is easy to miss and some screen readers skip it or read it as "dash". A zero is always "0", never "−0". The data table keeps the hyphen-minus in every locale (also Swedish, Norwegian Bokmål and Persian, whose own format writes U+2212), so a paste into a spreadsheet gives numbers, and a `formatValue` of your own is never rewritten: if it formats negatives, write U+2212 yourself.
