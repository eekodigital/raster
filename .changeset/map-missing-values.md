---
"@eekodigital/raster": patch
---

GeoChart: a region value that is `NaN`, `Infinity` or `-Infinity` (or `null`) reads as "No data", like a region without a datum, never as `NaN`. The region takes the lowest colour, and the legend's ends ignore it.

- The summary counts the regions drawn with a value as its points and says how many have no data ("Map, 2 points. No data for 1 point."), and the "Regions" group counts the same ("Regions, 2 points"). This changes the points count of a map where some regions have no datum: it used to count every region. A map with no `data` is plain shapes: each region counts as a point, with no state sentence, and is named without a value ("Kent, 1 of 5"), not "No data".
- A marker's non-finite `value` reads "No data" in its name and the table, and `onMarkClick` gives no value for it.
- GeoChart is now in the invariant matrix.
