# Content strategy

How Raster words what it says about a chart: visible text, accessible names, the summary, tooltips, the data table (until 5.0) and development warnings. It covers the words for every state a value can be in, how the parts of a name or summary are put together, and how numbers are written.

Label keys in `src/utils/labels.ts` are public API: authors override them to translate or reword. Renaming a key, or changing what it means, is a breaking change once it has shipped. Settle a term here before it reaches a release.

## Principles

1. **One term per state, and never shared.** A reader who hears "No data" knows the value is missing, on every chart and in every place. No two states share a term, and no state has two terms.
2. **Give the real value whenever there is one.** A value the chart can't draw is still named with its value. Only a missing value has no number.
3. **Say the state; give the reason only when it isn't obvious.** "−20, cannot be shown" on a donut needs no explanation. A reason the reader can't work out goes in the summary once, not in every name.
4. **Short.** Names are heard on every arrow key press. A term is two or three words; no sentence explains it.
5. **Translatable.** Every word a reader meets comes from a label key. Terms work as fragments that can follow a value or stand alone, and counts go through `n` so they follow the locale.
6. **The same words everywhere.** The visible text, the accessible name, the tooltip and the summary use the same term for the same state.
7. **The same order everywhere.** A mark's name always runs series, position on the axis, value or state, then place in the series. The summary always runs the same sentences in the same order.
8. **Lack of data is content.** A missing value is never dropped silently and never shown as zero. Nor is a value the chart cannot show.
9. **Plain English, sentence case.** As the [GOV.UK style guide](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/style-guides/a-to-z-style-guide/) asks: no "N/A", no abbreviations such as "m" for million, no negative contractions ("cannot", not "can't").

## Value states

Every value a chart is given is in exactly one of these states. Examples use the default English labels. U+2212 (−) is the display minus; development warnings keep the ASCII hyphen-minus, as they're read in a console and copied.

| State                                                                         | Term                        | Label key                                   | Mark name                                              | Visible text                                                                                  | Summary                                | Development warning               |
| ----------------------------------------------------------------------------- | --------------------------- | ------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------- | -------------------------------------- | --------------------------------- |
| Shown                                                                         | none: the value             | none (`formatValue`)                        | `Mar: 40, 3 of 12`                                     | the mark; the value where the chart shows values (gauges, ticks)                              | counted in points; in "Values from"    | none                              |
| Negative, where the chart can show it (bar, line, scatter, sparkline)         | none: the value with −      | none                                        | `Mar: −40, 3 of 12`                                    | the mark, below the zero line                                                                 | in "Values from −40 to 90"             | none                              |
| Zero                                                                          | none: `0`                   | none                                        | `Fees: 0 (0%), 2 of 4`                                 | nothing on a donut; a bar of no length                                                        | counted in points; in "Values from"    | none                              |
| Missing (`null`, `undefined`, `NaN`, `±Infinity`; a map region with no datum) | **No data**                 | `noData`                                    | `Mar: No data, 3 of 12`                                | "No data" in the bar's slot, the line's gap, a map's legend; centred when nothing has a value | `No data for 2 values.`                | none: missing data is valid input |
| Cannot be shown (outside what the chart can draw)                             | **cannot be shown**         | `cannotShow` (4.2 ships it as `outOfRange`) | `Team A, Speed: −20, cannot be shown, 2 of 5`          | nothing drawn; the radar outline breaks at its axis                                           | `1 value cannot be shown.`             | yes, with the value               |
| Pinned (a gauge value outside `min` to `max`)                                 | none: the real value        | none                                        | n/a: the meter's `aria-valuetext` gives the real value | the arc or bar full (or empty); the value text gives the real value                           | n/a                                    | yes                               |
| Out of view (5.0 zoom)                                                        | none per value              | a new key for the window (5.0)              | not in the keyboard order                              | outside the plot                                                                              | the window: `Showing 1 Jan to 31 Mar.` | none                              |
| Too small to see (a hairline donut segment)                                   | none: the value, precisely  | none                                        | `Fees: 2 (0.4%), 3 of 4`                               | drawn at its true size                                                                        | as shown                               | none                              |
| Rounded                                                                       | none: enough precision      | none                                        | never `0` or `100%` unless it is                       | as the name                                                                                   | as the name                            | none                              |
| Not applicable (a map marker with no `value`)                                 | none: the value is left out | none                                        | `Markers, Leeds, 2 of 4`                               | the marker                                                                                    | n/a                                    | none                              |
| Beyond the categories or axes (extra values)                                  | none: they have no position | none                                        | none                                                   | none                                                                                          | not counted                            | yes                               |
| Selected                                                                      | **selected**                | `selected`, `selectionCleared`              | `Mar: 40, 3 of 12, selected` (dense charts)            | the mark's selected style                                                                     | n/a                                    | none                              |

Notes on the states:

- **Missing** matches the GOV.UK advice to write "no data" rather than "N/A" in tables. The UK Analysis Function's shorthand `[x]` ("not available") is the same state; Raster has no use for its other symbols (`[c]` confidential, `[u]` low reliability, `[p]` provisional, `[e]` estimated), which describe the data's provenance, not its drawing. If Raster ever marks them, each needs its own term and key.
- **Cannot be shown** is one state with several causes: a negative value on a donut (a share can't be negative) or radar (the centre is 0), and, if open question 1 is agreed, a radar value above an author's `max`. The reader needs the same thing in each case: the value, and that the picture leaves it out.
- **Pinned** differs from "cannot be shown" because the value is drawn, at the end of the scale, and its text gives the real value. WAI-ARIA requires `aria-valuenow` to stay between `aria-valuemin` and `aria-valuemax`, and the HTML `meter` element clamps in the same way, so the real value can only go in `aria-valuetext`.
- **Out of view** is not a property of a value but of the window, so it has no per-value term. The window is described once, in the summary or a status message.
- **Zero** is a true zero. The Analysis Function reserves `0` for a true zero and gives `[low]` to "a low figure but not a real zero"; Raster's equivalent is to give enough digits that a non-zero value never reads 0.

### The term for values a chart cannot draw

Replace "out of range" with **cannot be shown**, and rename the key from `outOfRange` to `cannotShow` before 4.2 ships.

"Out of range" collides with three other things a reader will meet:

- **Zoom (5.0).** The brush is a pair of native range inputs that set the visible range. A value outside that window is valid and drawn when scrolled to; "out of range" would describe it equally well, so the term would mean two states.
- **Gauges.** A value above a gauge's `max` is out of range in the everyday sense, but it is drawn (pinned at the end) with its real value. Using the term there would give one word to a drawn and an undrawn value; not using it there makes the reader wonder why a gauge at 120 of 100 isn't "out of range".
- **The summary's "Values from X to Y".** "Out of range" reads as "outside the range just stated". For a negative donut value that's true only by accident (the range leaves it out because it isn't drawn); for a radar value above an author's `max`, the reader can't tell whether "range" means the data or the scale.

"Cannot be shown" says what the reader needs: there is a value, and the picture leaves it out because it can't hold it. It doesn't collide with "No data" (no value), with zoom (an out-of-view value can be shown) or with pinned gauges (shown). It's the same length as "out of range", and it follows GOV.UK's "cannot" over "can't". Earlier, "not shown" was rejected because it fits missing, zero and out-of-view values too; "cannot" names the chart's limit, which none of those share.

## Composition

### Mark names (accessible name and tooltip)

`[series, ]position: value-or-state[, state][ (share)], place[, selected]`

- `series` only when the chart has more than one.
- `position` is the category, date, axis or point label. A scatter point gives its label then its x: `Point A (3)`.
- `value-or-state` is the formatted value, or `No data` in its place.
- `, cannot be shown` follows the real value.
- `(share)` is a donut segment's percentage.
- `place` is `3 of 12`: the stop's position among the stops in its series.
- `, selected` ends the name where a dense chart announces selection.

The tooltip shows the name as it is. A name never ends with a full stop.

### Series group names

`Sales, 12 points`, where the count matches the `of 12` in each mark's name.

### Summary

Sentences in this order, each left out when it has nothing to say:

1. What it is: `Line chart, 2 series, 24 points.`
2. Where it runs: `Jan to Dec.`
3. Values: `Values from −40 to 412.` (the values drawn)
4. A value axis that leaves out 0: `Value axis from 300 to 420.`
5. Sparkline only: `First 12, last 18.`
6. States: `No data for 2 values.` then `1 value cannot be shown.`
7. Reference lines: `Target: 90.`

With no value at all: `Bar chart, 12 points. No data.` When values exist but none can be drawn, the summary must not say "No data": `Donut chart, 2 points. 2 values cannot be shown.`

The default `summary` builds the state sentences from the terms it is given (`noData`, `cannotShow`), so an author who rewords a term in English gets the new word in the summary too. Translations replace `summary` as a whole.

Ranges use "to", never a dash, as GOV.UK asks: `1 Jan to 31 Dec`, `Values from 3 to 412`.

### Text in the plot

- A missing bar: `No data` in its slot at the zero line, turned to read upwards in a narrow slot.
- A gap in a line: `No data` centred in the gap; left out where there's no room, and on dense lines.
- Nothing to draw: one `No data` centred in the plot. When every value cannot be shown, the centred text is the term with a capital: `Cannot be shown`, capitalised with `toLocaleUpperCase(locale)` on the first letter.

### Legend (5.0)

The donut legend becomes the visible list of its items, each with its value and share, or its state: `Rent 40 (25%)`, `Fees 0 (0%)`, `Refunds −20, cannot be shown`, `Other No data`. A map legend has a `No data` swatch beside the colour scale (#196, no-data regions look like the lowest values).

### Gauges

`aria-valuetext` gives the real value, also when it is pinned. A gauge without a usable value shows `No data` as its text and in `aria-valuetext`, with an empty track. `aria-valuenow` is required on a meter by WAI-ARIA 1.2, so it stays, clamped to the scale. Whether `aria-valuetext` also says the scale is open question 5.

## Numbers

- **Minus sign.** Displayed and named negatives use U+2212 (−), never a hyphen (#232, negatives use a hyphen). Ticks, reference-line labels, names, tooltips, gauges and the summary all follow it. Output for other software (CSV, values passed to callbacks, development warnings) keeps the ASCII hyphen-minus, so it still parses. The default formatter does this; Raster doesn't rewrite an author's `formatValue` output, and the docs ask authors to do the same. Deque's testing found U+2212 the best supported across screen readers, but not by Narrator, so the manual screen-reader pass for #232 includes Narrator.
- **No negative zero.** Never `−0`. A true zero is `0`; a tiny negative is written with enough digits to show it.
- **Tiny values.** A value that isn't zero never reads `0` (#231, very small values read as 0). The default formatter gives at least two significant figures below 1, and a fitted axis gets as many decimals as its step needs, so no two ticks read alike.
- **Percentages.** Whole numbers, except that a share that isn't 0% or 100% gets one more decimal place until it doesn't round to either: `0.4%`, `99.6%`. This is the Analysis Function's `[low]` and `[high]` rule, stated with the value rather than a symbol. Use `%` with numerals, as GOV.UK does.
- **Rounding.** One formatter per chart for names, visible values and the summary, so they agree. Ticks use the same formatter.
- **Grouping.** Digit grouping and the decimal sign follow `labels.locale` (in English, `9,000`, as GOV.UK asks). Not to be confused with #220 (stacked bar and donut segments touch with no separator), which is about the visual gap between segments, and matters for tiny segments.
- **Large numbers.** Not abbreviated by default: "1.2 million", never "1.2M" or "1.2m". An author's `formatValue` may shorten them; then names say the same.
- **Units.** From the author, in the value's format or the axis title (#198, axis titles and units missing from names and summary).
- **Dates.** A time axis names points with the long date (`1 January 2026`) unless the author sets `format`.

## Disclosure without the data table (5.0)

5.0 removes the built-in table. Every chart must still meet WCAG 2.2 AA by itself, so whatever the table carries must be carried elsewhere. WCAG's understanding of 1.1.1 and the W3C complex-images tutorial ask for a long description that gives the values; 1.3.1 asks that what the picture implies is also available as text; 1.4.1 rules out colour as the only cue (a no-data region in the lowest colour fails it).

| What the table carries today                          | Where it goes in 5.0                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Every value, including missing ones                   | A keyboard stop per position, named as above. Line, bar and radar have this already. |
| Donut items with no segment (missing, zero, negative) | The donut legend as a value list, or stops for every item (open question 3).         |
| Scatter points missing a coordinate                   | The summary's count. They have no position to stop at.                               |
| Map regions without data                              | Their stops (already), a distinct fill and a `No data` legend swatch (#196).         |
| Map markers without a value                           | The name without a value (already).                                                  |
| Column headers (axis titles, units)                   | Names and summary (#198).                                                            |
| Reference lines                                       | The summary (already).                                                               |

Sighted readers also lose the table. Missing values on line and bar charts are labelled in the plot; donut and scatter states are only in the hidden summary. Open question 4 proposes a visible note.

## Development warnings

`[raster] Component: what is wrong, with the value and where it is; what Raster does.`

- Name the component and the datum: series and category, axis or label, in quotes.
- Give the real value, with an ASCII hyphen-minus.
- Say what Raster does with it, in a few words.
- Use the domain's word: "categories" for line and bar, "axes" for radar.
- Warn for author errors and data the chart cannot show; never for missing values, which are valid.

Examples:

- `[raster] DonutChart: "Refunds" is -20; a donut cannot show a negative value, so it isn't drawn.`
- `[raster] RadarChart: "Team A", "Speed" is -20; the scale starts at 0, so it isn't drawn.`
- `[raster] RadarChart series "Team A" has 6 values for 5 axes: the extra 1 is ignored.`

## Writing the docs

- Each chart page has a section on missing and invalid values, in the same order: missing, cannot be shown, zero, then the keyboard.
- Quote the term as the reader meets it ("No data", "cannot be shown") and name its key (`labels.noData`).
- Examples use U+2212 once #232 lands.
- Don't describe a state with a synonym ("not drawn", "invalid", "N/A"): use its term, or describe the picture plainly ("draws nothing").
- The accessibility guide's label table describes each key by every place it appears.

## Current behaviour

The audit this strategy came from, on the 4.2 branch (`fix/data-correctness`). "Silent" means the reader isn't told.

| State                                     | Charts             | Drawn                                                         | Said, and where                                                                    | Silent?                                                      |
| ----------------------------------------- | ------------------ | ------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Missing                                   | line, bar, radar   | nothing; gap or slot label                                    | name, table, plot label, summary count                                             | no                                                           |
| Missing                                   | donut, scatter     | nothing; no stop                                              | table and summary count only                                                       | no today; per item after the table goes in 5.0               |
| Missing                                   | sparkline          | line breaks                                                   | summary count; "First" and "last" are the first and last present values            | no                                                           |
| Missing                                   | map                | region in the lowest colour                                   | name, table                                                                        | visually (#196); summary counts the region as a point        |
| Missing (`NaN` region value)              | map                | colours and names break                                       | `NaN`                                                                              | not handled: GeoChart isn't in the invariant matrix          |
| Missing (non-finite)                      | gauges             | `aria-valuenow="NaN"`                                         | `NaN`                                                                              | broken (#222)                                                |
| Negative                                  | donut              | nothing; no stop                                              | table ("-20, out of range", and "out of range" again in the share), summary count  | per item after the table goes                                |
| Negative                                  | radar              | nothing; outline breaks                                       | name, table, summary count                                                         | no                                                           |
| Above author `max`                        | radar              | past the outer ring, over the labels                          | the real value, nothing else                                                       | yes (a bug, not yet filed)                                   |
| Outside `min` to `max`                    | gauges             | clamped                                                       | real value in text; `aria-valuenow` unclamped                                      | invalid ARIA (#222)                                          |
| Zero                                      | donut              | nothing; no stop                                              | table and legend only; left out of names' count and the summary's points and range | **yes**: the summary counts it nowhere                       |
| Zero                                      | bar                | bar of no length                                              | name, table                                                                        | no                                                           |
| Tiny                                      | all                | true size                                                     | `0` (#231); donut share `0%`                                                       | reads as zero                                                |
| Negative                                  | all displays       | correct                                                       | hyphen-minus (#232); a tiny negative reads `-0`                                    | can be misread as positive                                   |
| Absent period on a time axis              | line               | line breaks                                                   | nothing: no gap label, no stop, no count                                           | **yes**                                                      |
| Missing in a stack                        | line, bar          | counted as 0: line layers above dip, a bar's stack is shorter | that series' name says No data                                                     | the picture suggests a fall in the total                     |
| Reference line off the plot or not finite | line, bar, scatter | not drawn                                                     | not in the summary                                                                 | **yes**, and no warning                                      |
| Extra values                              | line, bar, radar   | ignored                                                       | warning (radar's says "categories")                                                | to readers, rightly                                          |
| Map data with no matching region          | map                | ignored, but its value stretches the legend                   | nothing                                                                            | yes, and no warning                                          |
| Map marker without a value                | map                | marker                                                        | name without a value; blank table cell                                             | the blank cell (GOV.UK: write "not applicable", not a blank) |

Other inconsistencies:

- The summary says "N values missing." while names say "No data": two terms for one state.
- In 4.2 the summary's `points` counts present values only, while series group names and each name's `of N` count every position. "Points" means two things. In 4.1, `SummaryParts.points` was documented as "Total number of marks", so the 4.2 change also changes a public field's meaning for `describeChart` callers.
- With every donut value negative, the summary says `Donut chart. No data. 2 values out of range.` and the plot says "No data", though there is data.
- The summary leaves out the missing count when nothing has a value.
- The radial `Gauge` never says its scale: `aria-valuetext` is the value alone, and the meter's children are presentational, so the reader can't tell 60 of 100 from 60 of 1,000.

## Inventory

Every string Raster generates. V: visible; N: accessible name; T: tooltip (always the name); S: summary; Tb: data table (until 5.0); W: development warning.

### Label keys (`src/utils/labels.ts`)

| Key                                       | Default                                                | Where                                           | Charts                         |
| ----------------------------------------- | ------------------------------------------------------ | ----------------------------------------------- | ------------------------------ |
| `locale`                                  | `en`                                                   | number and date formatting                      | all, gauges included           |
| `chart`                                   | `chart`                                                | N (`aria-roledescription`); fallback chart name | framed charts                  |
| `showTable`, `hideTable`                  | `Show data table`, `Hide data table`                   | V (button)                                      | framed charts                  |
| `tableCaption`                            | `Data for {title}`                                     | Tb                                              | framed charts                  |
| `selected`                                | `selected`                                             | N (dense slider), live region                   | line (dense)                   |
| `selectionCleared`                        | `Selection cleared`                                    | live region                                     | selectable charts              |
| `noData`                                  | `No data`                                              | V, N, S, Tb                                     | all framed charts; sparkline S |
| `outOfRange` (new in 4.2)                 | `out of range`                                         | N, Tb, S (via the summary's count)              | donut, radar                   |
| `regions`, `markers`, `region`, `marker`  | `Regions`, `Markers`, `Region`, `Marker`               | N (groups, marker names), Tb                    | map                            |
| `categoryColumn` … `yColumn` (13 headers) | `Category`, `Value`, `Percentage`, `Period`, `Date`, … | Tb                                              | per chart                      |
| `referenceLine`                           | `{label}: {value}`                                     | V, S                                            | line, bar, scatter             |
| `referenceNote`                           | `{caption}, with a reference line ({lines})`           | Tb caption                                      | line, bar, scatter             |
| `series`                                  | `{name}, {n} points`                                   | N (series groups)                               | line, bar, radar, scatter, map |
| `mark`                                    | `{series}, {x}: {y}, {i} of {n}`                       | N, T                                            | all framed charts              |
| `chartNames`                              | `Line chart`, `Bar chart`, … `Map`, `Sparkline`        | S                                               | all                            |
| `summary`                                 | see Summary above                                      | S                                               | all but gauges                 |

`SummaryParts` gains `missing` and `outOfRange` in 4.2, and `ResolvedSummaryParts` gains `noData`.

### Strings composed in components

| String                                                   | Where       | Source                                                      |
| -------------------------------------------------------- | ----------- | ----------------------------------------------------------- |
| `{value}, out of range` (`y` of a mark)                  | N, Tb       | DonutChart (table), RadarChart (name and table)             |
| `{value} ({share})` (`y` of a mark)                      | N, Tb       | DonutChart; share from `Intl.NumberFormat` percent          |
| `{label} ({x})` (`x` of a mark)                          | N           | ScatterChart, points with a label                           |
| `{title}: {summary}`                                     | N (sr-only) | Sparkline                                                   |
| `{value} / {max}`                                        | V           | LinearGauge default `formatLabel`                           |
| `{value}` and `aria-valuetext`                           | V, N        | Gauge, LinearGauge                                          |
| Slider named `{series}`, value text `{mark}[, selected]` | N           | LineChart dense overlay                                     |
| `{mark}, selected`                                       | live region | LineChart (dense)                                           |
| Legend item labels                                       | V           | series names; donut item labels (all items, with no values) |
| Map legend ends                                          | V           | formatted min and max                                       |
| Tick labels, axis titles                                 | V           | `formatValue`, `xLabel`, `yLabel`                           |

### Development warnings

| Warning                                                                                 | Source                         |
| --------------------------------------------------------------------------------------- | ------------------------------ |
| `{Chart} series "{name}" has {n} values for {m} categories: the extra {k} are ignored.` | `normalise` (line, bar, radar) |
| `DonutChart: negative value for {label} is out of range.`                               | DonutChart                     |
| `RadarChart: negative value for {series}, {axis} is out of range.`                      | RadarChart                     |
| `RadarChart: max must be a number above 0; using {auto}.`                               | RadarChart                     |

## Changes needed

### Must land in 4.2

These touch label keys, `SummaryParts` fields or strings that 4.2 introduces, so they can't change later without a major release.

1. Rename the `outOfRange` key to `cannotShow`, default `cannot be shown`; rename `SummaryParts.outOfRange` to `cannotShow`; pass `cannotShow` to `summary` in `ResolvedSummaryParts`, beside `noData`. Update the JSDoc, the changeset, the radar and donut pages and the accessibility guide's label table (#226, negative donut and radar values).
2. Summary state sentences built from the terms: `No data for 2 values.` and `1 value cannot be shown.`, replacing "values missing" and "values out of range" (#186, missing values).
3. Summary when values exist but none can be drawn: no "No data"; say the count and the cannot-be-shown sentence. Centred plot text `Cannot be shown` in that case. Give the missing count also when nothing has a value.
4. Decide `SummaryParts.points` (open question 2) before it ships with a new meaning.
5. Donut table: the value cell gives the real value (`−20`) and the share cell says `cannot be shown`, rather than the term twice.
6. `noData` JSDoc and the accessibility guide's table: it now covers every chart, not only map regions.
7. Development warnings reworded to the style above, with the value; radar's extra-values warning says "axes".
8. #232 (negatives use a hyphen) and #231 (very small values read as 0), already in the 4.2 milestone, to the rules under Numbers, including no `−0` and the percentage rule.
9. #222 (gauges give invalid ARIA): clamp `aria-valuenow`, `No data` for a non-finite value, keeping `aria-valuenow` (required on a meter; the issue's proposal to drop it would be invalid ARIA). Gauges' `labels` widens from `locale` to also take `noData`.

### 5.0

1. Disclosure without the table, as in the table above: donut items with no segment, scatter points missing a coordinate, and visible state notes (open questions 3 and 4).
2. #196 (no-data map regions look like the lowest values): a distinct no-data fill and legend swatch. Also handle non-finite region values, count regions without data in the summary (`No data for 3 values.`), warn for data with no matching region, and add GeoChart to the invariant matrix.
3. Absent periods on a time axis: give each a position with no value, so it reads "No data" like any missing value, gets a gap label and is counted.
4. Stacked series: decide how a missing value in a lower layer is drawn, so the layers above don't appear to fall.
5. Reference lines that can't be placed: a development warning; with zoom, lines outside the window are still listed in the summary.
6. #200 (zoom): the summary or a status message gives the window (`Showing 1 Jan to 31 Mar.`), under a new key; never "range" in reader-facing text.
7. #198 (axis titles and units missing from names and summary), #208 (summary extremes and change), #176 (summary mentions values below zero, as `3 values below zero.`): new summary sentences slot into the order above, after "Values from".
8. Gauge `aria-valuetext` with the scale (open question 5), under a new label key.
9. The map marker's blank table cell goes with the table; no change before then.

## Open questions

1. **Radar values above an author's `max`.** Today they're drawn past the outer ring. Recommendation: treat them as cannot be shown (no point, the outline breaks, the real value in the name, a warning), as for negatives, and add `Scale from 0 to 100.` to the summary when `max` is set, so the reason is given once. Pinning them to the ring would draw them at the wrong value on a chart with no visible numbers. A bug fix with no new key, so it can land in 4.2.
2. **What the summary's `points` counts.** Recommendation: every position, as series group names and `of N` count, with the state sentences saying how many have no data or cannot be shown: `Line chart, 2 series, 24 points. … No data for 2 values.` This keeps 4.1's meaning of the field. Donut and scatter count only drawn marks in `of N` today, so they'd disagree until question 3 is settled.
3. **Donut items with no segment.** Recommendation: every item gets a keyboard stop (missing, zero and cannot be shown), shown on focus as a guide at its place in the ring, as radar's missing stops are. Do zero in 4.2 if possible, as it's the one fully silent case; the rest with the 5.0 legend.
4. **A visible note of states.** Recommendation: in 5.0, show the state sentences (`No data for 2 values. 1 value cannot be shown.`) under the chart when there are any, so sighted readers of donut and scatter charts learn what the hidden summary says. The W3C complex-images tutorial and the Analysis Function both prefer descriptions shown to everyone.
5. **Gauges' `aria-valuetext`.** Recommendation: `60 of 100` when `min` is 0, and `45 on a scale of 20 to 100` otherwise, from a new label function. The radial gauge shows no scale at all today. The visible LinearGauge default `60 / 100` can stay, as the meter's children aren't read.
6. **The summary's range with values that cannot be shown.** Recommendation: keep "Values from" to the values drawn, as today, since it describes the picture; the state sentence flags the rest, and each name gives its value. The alternative is to include them, which tells the reader the true extremes in the summary.

## Sources

- [UK Government Analysis Function: Using symbols and shorthand in tables](https://analysisfunction.civilservice.gov.uk/policy-store/symbols-in-tables-definitions-and-help/): `[x]` not available, `[z]` not applicable, `[c]` confidential, `[low]` "a low figure but not a real zero", `[high]` for percentages that round to 100% but aren't; 0 only for a true zero; avoid "NA".
- [Analysis Function: Releasing statistics in spreadsheets](https://analysisfunction.civilservice.gov.uk/policy-store/releasing-statistics-in-spreadsheets/): blank cells confuse assistive technology and may be read as zero; no dots or dashes for missing values.
- [Analysis Function: Data visualisation: charts](https://analysisfunction.civilservice.gov.uk/policy-store/data-visualisation-charts/): breaks in a time series "must always be highlighted"; don't join a line across missing data.
- [GOV.UK A to Z style guide](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/style-guides/a-to-z-style-guide/): "no data" or "not applicable", not N/A; "500 to 900" not "500-900"; a minus sign for negatives; commas over 999; % with numerals; don't abbreviate million; "Use cannot, instead of can't."
- [WAI-ARIA 1.2, meter](https://www.w3.org/TR/wai-aria-1.2/#meter): `aria-valuenow` required, and "MUST NOT fall below or exceed" `aria-valuemin` and `aria-valuemax`.
- [ARIA Authoring Practices: meter pattern](https://www.w3.org/WAI/ARIA/apg/patterns/meter/): `aria-valuetext` makes the value understandable.
- [HTML: the meter element](https://html.spec.whatwg.org/multipage/form-elements.html#the-meter-element): a value outside min to max is clamped.
- [WCAG 2.2 Understanding 1.1.1 Non-text Content](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html), [1.3.1 Info and Relationships](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html), [1.4.1 Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html).
- [W3C WAI tutorial: Complex images](https://www.w3.org/WAI/tutorials/images/complex/): a long description gives scales, values, relationships and trends, ideally shown to everyone.
- [Chartability heuristics](https://chartability.github.io/POUR-CAF/): "No table", "No title, summary, or caption", "Data in text is not human-readable", "Metrics and variables are undefined", "Reading level inappropriate".
- Lundgard and Satyanarayan, [Accessible visualization via natural language descriptions: a four-level model of semantic content](https://vis.mit.edu/pubs/vis-text-model/), IEEE TVCG 28(1), 2022: statistical and perceptual content rated most useful; descriptions of encoding alone least.
- Sharif et al., [Understanding screen-reader users' experiences with online data visualizations](https://wildlab.cs.washington.edu/Publications_files/Sharif_ASSETS2021.pdf), ASSETS 2021: an overview first, then detail.
- Zong et al., [Rich screen reader experiences for accessible data visualization](https://arxiv.org/abs/2205.04917), Computer Graphics Forum 41(3), 2022: structure, navigation and description at several levels of detail.
- Deque, [Ensuring negative numbers are available for everyone](https://www.deque.com/blog/ensuring-negative-numbers-are-available-for-everyone/), 2023: U+2212 is the most robust minus across screen readers, except Narrator.
