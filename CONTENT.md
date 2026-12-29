# Content strategy

How Raster words what it says about a chart: visible text, accessible names, the summary, tooltips, the data table (until 5.0) and development warnings. It covers the words for every state a value can be in, how the parts of a name or summary are put together, and how numbers are written.

Label keys in `src/utils/labels.ts` are public API: authors override them to translate or reword. Renaming a key, or changing what it means, is a breaking change once it has shipped. Settle a term here before it reaches a release.

## Principles

1. **One term per state, and never shared.** A reader who hears "No data" knows the value is missing, on every chart and in every place. No two states share a term, and no state has two terms.
2. **Give the real value whenever there is one.** A value the chart can't draw is still named with its value. Only a missing value has no number.
3. **Say the state; give the reason only when it isn't obvious.** "−20, cannot be drawn" on a donut needs no explanation. A reason the reader can't work out goes in the summary once, not in every name.
4. **Short.** Names are heard on every arrow key press. A term is two or three words; no sentence explains it.
5. **Translatable.** Every word a reader meets comes from a label key. Terms work as fragments that can follow a value or stand alone. Each sentence that carries a count is its own label function, so it follows the locale; translators use `Intl.PluralRules` for plurals, never `count === 1`.
6. **The same words everywhere.** The visible text, the accessible name, the tooltip and the summary use the same term for the same state. Visible text may be shorter than the spoken text where the graphic itself carries the rest: a gauge shows "60" and the fill shows the scale, while `aria-valuetext` says "60 of 100" (decision 5).
7. **The same order everywhere.** A mark's name always runs series, position on the axis, value or state, then place in the series. The summary always runs the same sentences in the same order. Translators can reorder the parts of a name, because the name is composed from parts (see Composition).
8. **Lack of data is content.** A missing value is never dropped silently and never shown as zero. Nor is a value the chart cannot draw.
9. **Plain English, sentence case.** As the [GOV.UK style guide](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/style-guides/a-to-z-style-guide/) asks: no "N/A", no abbreviations such as "m" for million, no negative contractions ("cannot", not "can't").

## Value states

Every value a chart is given is in exactly one of these states. Examples use the default English labels. U+2212 (−) is the display minus; development warnings keep the ASCII hyphen-minus, as they're read in a console and copied.

| State                                                                                                | Term                        | Label key                      | Mark name                                              | Visible text                                                                                  | Summary                                            | Development warning               |
| ---------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------ | ------------------------------------------------------ | --------------------------------------------------------------------------------------------- | -------------------------------------------------- | --------------------------------- |
| Shown                                                                                                | none: the value             | none (`formatValue`)           | `Mar: 40, 3 of 12`                                     | the mark; the value where the chart shows values (gauges, ticks)                              | counted in points; in "Values from"                | none                              |
| Negative, where the chart can show it (bar, line, scatter, sparkline)                                | none: the value with −      | none                           | `Mar: −40, 3 of 12`                                    | the mark, below the zero line                                                                 | in "Values from −40 to 90"                         | none                              |
| Zero                                                                                                 | none: `0`                   | none                           | `Fees: 0 (0%), 2 of 4`                                 | nothing on a donut; a bar of no length                                                        | counted in points; in "Values from"                | none                              |
| Missing (`null`, `undefined`, `NaN`, `±Infinity`; a map region with no datum, when the map has data) | **No data**                 | `noData`                       | `Mar: No data, 3 of 12`                                | "No data" in the bar's slot, the line's gap, a map's legend; centred when nothing has a value | `No data for 2 points.` (not counted in points)    | none: missing data is valid input |
| Cannot be drawn (outside what the chart can draw)                                                    | **cannot be drawn**         | `cannotDraw`                   | `Team A, Speed: −20, cannot be drawn, 2 of 5`          | nothing drawn; the radar outline breaks at its axis                                           | `1 point cannot be drawn.` (not counted in points) | yes, with the value               |
| Pinned (a gauge value outside `min` to `max`)                                                        | none: the real value        | none                           | n/a: the meter's `aria-valuetext` gives the real value | the arc or bar full (or empty); the value text gives the real value                           | n/a                                                | yes                               |
| No valid scale (a gauge whose `min` is not below `max`)                                              | none: the real value        | none                           | `Score: 60` (an image, not a meter)                    | an empty track; the value text gives the real value                                           | n/a                                                | yes                               |
| Loading or failed to load (an empty array before data arrives)                                       | none: not a chart state     | none                           | none                                                   | the author's own, outside the chart (decision 7)                                              | n/a                                                | none                              |
| Out of view (5.0 zoom)                                                                               | none per value              | a new key for the window (5.0) | not in the keyboard order                              | outside the plot                                                                              | the window: `Showing 1 January to 31 March.`       | none                              |
| Too small to see (a hairline donut segment)                                                          | none: the value, precisely  | none                           | `Fees: 2 (0.4%), 3 of 4`                               | drawn at its true size                                                                        | as shown                                           | none                              |
| Rounded                                                                                              | none: enough precision      | none                           | never `0` or `100%` unless it is                       | as the name                                                                                   | as the name                                        | none                              |
| Not applicable (a map marker with no `value`; any region of a map with no `data`)                    | none: the value is left out | none                           | `Markers, Leeds, 2 of 4`; `Kent, 1 of 5`               | the marker                                                                                    | n/a                                                | none                              |
| Beyond the categories or axes (extra values)                                                         | none: they have no position | none                           | none                                                   | none                                                                                          | not counted                                        | yes                               |
| Selected                                                                                             | **selected**                | `selected`, `selectionCleared` | `Mar: 40, 3 of 12, selected` (dense charts)            | the mark's selected style                                                                     | n/a                                                | none                              |

Notes on the states:

- **Missing** matches the GOV.UK advice to write "no data" rather than "N/A" in tables. The UK Analysis Function's shorthand `[x]` ("not available") is the same state; Raster has no use for its other symbols (`[c]` confidential, `[u]` low reliability, `[p]` provisional, `[e]` estimated), which describe the data's provenance, not its drawing. If Raster ever marks them, each needs its own term and key.
- **Cannot be drawn** is one state with several causes: a negative value on a donut (a share can't be negative) or radar (the centre is 0), and a radar value above an author's `max` (decision 1). The reader needs the same thing in each case: the value, and that the picture leaves it out.
- **Pinned** differs from "cannot be drawn" because the value is drawn, at the end of the scale, and its text gives the real value. WAI-ARIA requires `aria-valuenow` to stay between `aria-valuemin` and `aria-valuemax`, and the HTML `meter` element clamps in the same way, so the real value can only go in `aria-valuetext`.
- **Out of view** is not a property of a value but of the window, so it has no per-value term. The window is described once, in the summary or a status message.
- **Loading** is not a state of a value. An empty array before a fetch resolves would read "No data", which is false, so the chart must not be rendered in that state: the docs tell authors to render it once data has arrived and to show their own loading or error state (decision 7).
- **Zero** is a true zero. The Analysis Function reserves `0` for a true zero and gives `[low]` to "a low figure but not a real zero"; Raster's equivalent is to give enough digits that a non-zero value never reads 0.

### The term for values a chart cannot draw

4.2 uses **cannot be drawn**, where the unreleased branch had "out of range" and the key `outOfRange` (renamed to `cannotDraw` in `7b69ae7`, before any release).

"Out of range" collides with three other things a reader will meet:

- **Zoom (5.0).** The brush is a pair of native range inputs that set the visible range. A value outside that window is valid and drawn when scrolled to; "out of range" would describe it equally well, so the term would mean two states.
- **Gauges.** A value above a gauge's `max` is out of range in the everyday sense, but it is drawn (pinned at the end) with its real value. Using the term there would give one word to a drawn and an undrawn value; not using it there makes the reader wonder why a gauge at 120 of 100 isn't "out of range".
- **The summary's "Values from X to Y".** "Out of range" reads as "outside the range just stated". For a negative donut value that's true only by accident (the range leaves it out because it isn't drawn); for a radar value above an author's `max`, the reader can't tell whether "range" means the data or the scale.

"Cannot be drawn" says what the reader needs: there is a value, and the picture leaves it out because it can't hold it. It doesn't collide with "No data" (no value), with zoom (an out-of-view value can be drawn) or with pinned gauges (drawn). It follows GOV.UK's "cannot" over "can't".

Why "drawn" and not "shown":

- "Shown" contradicts itself when the value appears in text. In the 5.0 legend, `Refunds −20, cannot be drawn` shows the value in the same breath as saying it can't be shown. "Drawn" is about the picture, which is what can't hold it.
- Without a value, "cannot be shown" sounds like withheld or suppressed data, which is the Analysis Function's `[c]` (confidential) state. "Cannot be drawn" can't be read as a decision to hold data back.
- "Draw" is already this document's own word for what a chart does with a value (the Drawn column, "draws nothing"), so the term needs no new vocabulary.

"Not shown" was rejected earlier because it fits missing, zero and out-of-view values too; "cannot" names the chart's limit, which none of those share.

## Composition

### Mark names (accessible name and tooltip)

`[series, ]position: value-or-state[, state][ (share)], place[, selected]`

- `series` only when the chart has more than one.
- `position` is the category, date, axis or point label. A scatter point gives its label then its x: `Point A (3)`.
- `value-or-state` is the formatted value, or `No data` in its place.
- `, cannot be drawn` follows the real value.
- `(share)` is a donut segment's percentage.
- `place` is `3 of 12`: the stop's position among the stops in its series.
- `, selected` ends the name where a dense chart announces selection.

The name is composed, not concatenated by each chart. `MarkLabelParts` has `value` (the formatted value, or the `noData` term), `state` (the `cannotDraw` term, when it applies) and `share` (the donut percentage, when there is one), and `mark` puts them together. The default `mark` gives the order above, but a translator can reorder the parts and change the joiners. `y` is kept as 4.1 passed it, composed in English from the same parts: `40 (25%)` for a donut segment, `-20, cannot be drawn` for a value that cannot be drawn, `No data` for a missing one, the formatted value elsewhere. A 4.1 custom `mark` that reads `y` therefore still conveys everything, and so does one on 4.2. `y` is deprecated and removed in 5.0; the default `mark` doesn't use it.

The tooltip shows the name as it is. A name never ends with a full stop.

### Series group names

`Sales, 10 points`. The count is the points drawn, the same as the summary's, so the two agree. It can be lower than the `of 12` in the series' mark names, which count every keyboard stop, missing-value stops included (decision 2).

### Summary

Sentences in this order, each left out when it has nothing to say:

1. What it is: `Line chart, 2 series, 21 points.` The count is the points drawn in the chart's full view.
2. States: `No data for 2 points.` then `1 point cannot be drawn.` They come second because they qualify the count and the values that follow, and listeners who stop early still hear them.
3. Where it runs: `1 January to 31 December.` on a time axis; the author's own category labels otherwise (`Jan to Dec`).
4. Values: `Values from −40 to 412.` Only the values drawn (decision 6): the state sentence flags the rest, and each name gives its own value.
5. A value axis that leaves out 0, and every radar's: `Value axis from 300 to 420.`, `Value axis from 0 to 100.`
6. Sparkline only: `First 12, last 18.`
7. Reference lines: `Target: 90.`

Example: `Line chart, 2 series, 21 points. No data for 2 points. 1 point cannot be drawn. 1 January to 31 December. Values from −40 to 412.`

`points` counts the points drawn in the chart's full view, one noun throughout (decision 2). Points off screen only because of zoom still count. Points never drawn (missing, cannot be drawn) are not counted; their own state sentence covers them: `Bar chart, 10 points. No data for 2 points.` A bare `No data.` is only for when nothing is drawn because every point is missing: `Bar chart. No data.` When points exist but none can be drawn, the summary must not say "No data": `Donut chart. 2 points cannot be drawn.` The default `summary` leaves out its values sentences on "none drawn", not on `count === 0`. A zero is a value, so it is drawn and counted, which also stops a donut's zero being silent (it has no ring stop, though; see the legend).

The summary says how much is drawn; the place in a mark's name (`4 of 12`) says where you are, and counts every keyboard stop, missing-value stops included. The two numbers need not match. On a line, bar or radar chart every position is a stop, so drawn points plus the state counts add up to the stops. On a donut only a positive value has a stop: a zero is a drawn point with no stop, and a missing or undrawable value has none either, so the stops can be fewer than the points and the counts together.

Each state sentence is its own label function, in 4.2: `noDataCount(count, n)` gives `No data for 2 points` and `cannotDrawCount(count, n)` gives `1 point cannot be drawn`, with no full stop: the default `summary` adds one, as it does after its other sentences, and the centred plot text uses the sentence as it is (a visible label isn't a sentence in a paragraph). The default `summary` joins them, the visible note in 5.0 reuses them, and so does the centred plot text. Summary parts carry counts, not term strings, so the parts have no field that shares a name with a label key. An author who rewords a term in English must also reword its count sentence; that's the cost of the sentences being whole, and it's what lets translators build them with `Intl.PluralRules`. Translations replace `summary` as a whole.

The count fields on `SummaryParts` are `missing` (existing) and `cannotDraw`, which pairs with it. `cannotDraw` is fine as a count because nothing else on `SummaryParts` carries that name: the term lives on `labels`, and parts never hold it.

Ranges use "to", never a dash, as GOV.UK asks (except in tables): `1 January to 31 December`, `Values from 3 to 412`. Dates in the summary are written long, as in names; GOV.UK abbreviates months only where space is short, and a sentence isn't short of space.

### Text in the plot

- A missing bar: `No data` in its slot at the zero line, turned to read upwards in a narrow slot.
- A gap in a line: `No data` centred in the gap; left out where there's no room, and on dense lines.
- Nothing to draw: one `No data` centred in the plot. When every point cannot be drawn, the centred text is the count sentence itself: `2 points cannot be drawn`. Don't capitalise a term to make it a sentence with `toLocaleUpperCase`: it gets Greek, Dutch (`IJ`) and surrogate-pair letters wrong, so a whole sentence is used instead.
- Every value is 0: an empty ring in the track colour (`--raster-grid`) with `All values are 0` (`allZero`) centred in it. Only a DonutChart with at least one zero, no positive value and nothing that cannot be drawn (missing values alongside are ignored). If a value cannot be drawn, its sentence wins; if every value is missing, it is `No data`. The summary is unchanged: `Donut chart, 2 points. Values from 0 to 0.`

### Legend (5.0)

The donut legend becomes the visible list of its items, each with its value and share, or its state. Items with no segment get no ring stop, as there is no angle, so the list covers all three (zero, missing, cannot be drawn) (decision 3): `Rent 40 (25%)`, `Fees 0 (0%)`, `Refunds −20, cannot be drawn`, `Other No data`. A map legend has a `No data` swatch beside the colour scale (#196, no-data regions look like the lowest values).

### Gauges

The title sits below the ring, full width, and wraps to as many lines as it needs: it is never clamped or ellipsised, because a truncated title hides words the accessible name still says (principle 6). Only the value (or `No data`) is inside the ring, so it can use the inner space. `size` is the ring's diameter; the gauge is taller by the title's height. The accessible name is the full title.

`aria-valuetext` gives the real value, also when it is pinned. A gauge with a finite value outside the scale clamps `aria-valuenow` to `min` or `max` and puts the real value in `aria-valuetext`.

A gauge with no value (missing or non-finite) is not a meter. It is `role="img"` named `{title}: No data`, with `No data` as its visible text and an empty track. WAI-ARIA says not to set `aria-valuenow` when the value is unknown, yet a meter requires it, so the only valid answer is not to be a meter.

A gauge whose `min` is not below `max` has a real value but no valid scale: an author error (principles 1 and 2), not missing data, so it must not read "No data". It also cannot be a meter (`aria-valuemin` above `aria-valuemax` is invalid), so it is `role="img"`, an empty track, and named with the real value: `{title}: 60`, with `60` visible. That is the same words as the visible text, with nothing claimed about a scale. A development warning names the gauge and its `min` and `max`. A value outside `min` to `max` (pinned) warns too, saying where it is drawn.

Both gauges say their value against the scale in `aria-valuetext`: `60 of 100`, or `45 on a scale of 20 to 100` when `min` isn't 0 (decision 5). They come from a new label function, so translators can reorder them. The visible text is the formatted value alone (`60`), because the fill shows the scale. The LinearGauge's default visible text changes from `60 / 100` to `60`, so a changeset records it as a visible change. A pinned gauge gives its real value: `120 of 100` spoken, `120` visible.

## Numbers

- **Minus sign.** Displayed and named negatives use U+2212 (−), never a hyphen (#232, negatives use a hyphen). Ticks, reference-line labels, names, tooltips, gauges and the summary all follow it. Output for other software (the data table, CSV, values passed to callbacks, development warnings) keeps the ASCII hyphen-minus, so pasting it gives numbers. The default formatter does this; Raster doesn't rewrite an author's `formatValue` output, and the docs ask authors to do the same. Deque's testing found U+2212 the best supported across screen readers, but not by Narrator, so the manual screen-reader pass for #232 includes Narrator. Deque tested currency at default settings, so the result is a guide, not a guarantee.
- **Minus sign fallback.** Decided now, applied only if the Narrator pass fails (it drops U+2212): accessible names (mark names, group names, the summary, `aria-valuetext`) keep the ASCII hyphen-minus, and visible text uses U+2212. The tooltip shows the name, so it follows the names. Implement it with the `minusSign` part of `Intl.NumberFormat.formatToParts`, not a string replace, because some locales already emit U+2212 or bidi marks around it. GOV.UK isn't evidence for U+2212 specifically: its minus example glyph is an en dash.
- **The data table** keeps the hyphen-minus for every default-formatted value, including a value that cannot be drawn (`-20, cannot be drawn`). Names, tooltips, ticks, reference-line labels and the summary use U+2212.
- **No negative zero.** Never `−0`. A true zero is `0`; a tiny negative is written with enough digits to show it.
- **Tiny values.** A value that isn't zero never reads `0` (#231, very small values read as 0). The default formatter keeps up to three decimals (trailing zeros dropped), and only when that would round a non-zero value to zero does it extend to two significant figures (`0.123`, `0.004`, `0.00012`), and a fitted axis gets as many decimals as its step needs, so no two ticks read alike.
- **Percentages.** Whole numbers, except that a share that isn't 0% or 100% gets one more decimal place until it doesn't round to either: `0.4%`, `99.6%`. This is the Analysis Function's `[low]` and `[high]` rule, stated with the value rather than a symbol. Use `%` with numerals, as GOV.UK does.
- **Rounding.** One formatter per chart for names, visible values and the summary, so they agree. Ticks use the same formatter.
- **Grouping.** Digit grouping and the decimal sign follow `labels.locale` (in English, `9,000`, as GOV.UK asks). Not to be confused with #220 (stacked bar and donut segments touch with no separator), which is about the visual gap between segments, and matters for tiny segments.
- **Large numbers.** Not abbreviated by default: "1.2 million", never "1.2M" or "1.2m". An author's `formatValue` may shorten them; then names say the same.
- **Units.** From the author, in the value's format or the axis title (#198, axis titles and units missing from names and summary).
- **Dates.** A time axis names points with the long date (`1 January 2026`) unless the author sets `format`, and the summary does the same. GOV.UK abbreviates months only where space is short.

## Disclosure without the data table (5.0)

5.0 removes the built-in table. Every chart must still meet WCAG 2.2 AA by itself, so whatever the table carries must be carried elsewhere. WCAG's understanding of 1.1.1 asks for equivalent information, such as the data in a table "where possible and practical", and the W3C complex-images tutorial suggests a long description that gives the values; 1.3.1 asks that what the picture implies is also available as text. A no-data region in the lowest colour is a 1.1.1 and 1.3.1 problem: there is no difference at all between it and the lowest value. 1.4.1 (colour as the only cue) constrains the fix: the new fill needs a non-colour cue, such as hatching.

| What the table carries today                          | Where it goes in 5.0                                                                                                                        |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Every value, including missing ones                   | A keyboard stop per position, named as above. Line, bar and radar have this already.                                                        |
| Donut items with no segment (missing, zero, negative) | The donut legend as a value list: no ring stops, as there is no angle (decision 3).                                                         |
| Scatter points missing a coordinate                   | A point missing one coordinate keeps its label and the coordinate it has, so it needs a stop or a list entry, not only the summary's count. |
| Map regions without data                              | Their stops (already); a distinct fill with a non-colour cue and a `No data` legend swatch (#196, later 4.x).                               |
| Map markers without a value                           | The name without a value (already).                                                                                                         |
| Column headers (axis titles, units)                   | Names and summary (#198).                                                                                                                   |
| Reference lines                                       | The summary (already).                                                                                                                      |

Sighted readers also lose the table. Missing values on line and bar charts are labelled in the plot; donut and scatter states are only in the hidden summary. In 5.0, when any value is missing or cannot be drawn, the same count sentences appear as visible text under the chart, and nothing when all is well (decision 4); the donut legend already covers donut states.

## Development warnings

`[raster] Component: what is wrong, with the value and where it is; what Raster does.`

- Name the component and the datum: series and category, axis or label, in quotes.
- Give the real value, with an ASCII hyphen-minus.
- Say what Raster does with it, in a few words.
- Use the domain's word: "categories" for line and bar, "axes" for radar.
- Warn for author errors and data the chart cannot draw; never for missing values, which are valid.

Examples:

- `[raster] DonutChart: "Refunds" is -20; a donut cannot draw a negative value, so it is not drawn.`
- `[raster] RadarChart: "Team A", "Speed" is -20; the scale starts at 0, so it is not drawn.`
- `[raster] RadarChart series "Team A" has 6 values for 5 axes: the extra 1 is ignored.`

## Writing the docs

- Each chart page has a section on missing and invalid values, in the same order: missing, cannot be drawn, zero, then the keyboard.
- Quote the term as the reader meets it ("No data", "cannot be drawn") and name its key (`labels.noData`).
- Examples use U+2212 once #232 lands.
- Don't describe a state with a synonym ("not shown", "invalid", "N/A", "out of range"): use its term, or describe the picture plainly ("draws nothing").
- The accessibility guide's label table describes each key by every place it appears.
- The donut page says a donut is for parts of a whole that are all present and positive.
- Every chart page tells authors to render the chart only once data has arrived, with their own loading or error state.
- The stacked chart pages say that a missing value is counted as 0 in a stack, as a known exception to principle 8.
- `points` and the series group count are documented as the points drawn.

## Current behaviour

The state of each value on the 4.2 branch (`fix/data-correctness`), after the work in "Must land in 4.2". "Silent" means the reader isn't told.

| State                                     | Charts             | Drawn                                                             | Said, and where                                                                                                 | Silent?                                                                                        |
| ----------------------------------------- | ------------------ | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Missing                                   | line, bar, radar   | nothing; gap or slot label                                        | name, table, plot label, summary count                                                                          | no                                                                                             |
| Missing                                   | donut, scatter     | nothing; no stop                                                  | table and summary count only                                                                                    | no today; per item after the table goes in 5.0                                                 |
| Missing                                   | sparkline          | line breaks                                                       | summary count; "First" and "last" are the first and last present values                                         | no                                                                                             |
| Missing                                   | map                | region in the lowest colour                                       | name (`No data`, once the map has data), table, summary count                                                   | visually (#196, a known failure in `state-contrast.test.ts`)                                   |
| Missing (`NaN` region value)              | map                | as missing                                                        | as missing (`63bb696`)                                                                                          | no; GeoChart isn't in the invariant matrix yet (later 4.x)                                     |
| Missing (non-finite)                      | gauges             | not a meter: an empty track                                       | `role="img"` named `{title}: No data` (`802280c`)                                                               | no                                                                                             |
| Negative                                  | donut              | nothing; no stop                                                  | table (real value, share `cannot be drawn`), summary count, warning; the plot sentence when all are             | per item after the table goes                                                                  |
| Negative                                  | radar              | nothing; outline breaks                                           | name (`-20, cannot be drawn`), table, summary count, warning                                                    | no                                                                                             |
| Above author `max`                        | radar              | nothing                                                           | as negative, and `Value axis from 0 to {max}.` on every radar (`c8bef8a`)                                       | no                                                                                             |
| Outside `min` to `max`                    | gauges             | pinned at the end                                                 | real value in the text and `aria-valuetext`; `aria-valuenow` clamped; warning                                   | no                                                                                             |
| `min` not below `max`                     | gauges             | an empty track                                                    | `role="img"` named `{title}: 60`; warning                                                                       | no                                                                                             |
| Zero                                      | donut              | no segment; no stop (all zero: an empty ring, `All values are 0`) | counted in points and "Values from"; table                                                                      | no stop until the 5.0 legend lists it                                                          |
| Zero                                      | bar                | bar of no length                                                  | name, table                                                                                                     | no                                                                                             |
| Tiny                                      | all                | true size                                                         | enough digits that it never reads `0`; a donut share reads `0.4%`                                               | no                                                                                             |
| Negative                                  | all displays       | correct                                                           | U+2212, never `−0`; the table keeps the hyphen-minus. The Narrator check (#232) is manual and not recorded here | no                                                                                             |
| Absent period on a time axis              | line               | line breaks                                                       | nothing: no gap label, no stop, no count                                                                        | **yes** (later 4.x)                                                                            |
| Missing in a stack                        | line, bar          | counted as 0: line layers above dip, a bar's stack is shorter     | that series' name says No data                                                                                  | the picture suggests a fall in the total (a known exception in 4.2; fixed in 5.0)              |
| Reference line off the plot or not finite | line, bar, scatter | not drawn                                                         | a warning (`421e0d8`); not in the summary                                                                       | the summary (later 4.x)                                                                        |
| Extra values                              | line, bar, radar   | ignored                                                           | warning (radar's says "axes")                                                                                   | to readers, rightly                                                                            |
| Map data with no matching region          | map                | ignored, but its value stretches the legend                       | nothing                                                                                                         | yes, and no warning (later 4.x)                                                                |
| Map marker without a value                | map                | marker                                                            | name without a value; blank table cell                                                                          | the blank cell (the Analysis Function says to mark not-applicable cells, not leave them blank) |

Still open in wording: the RadarChart table cell and the name of a gauge that isn't a meter are joined in their components (5.0 item 7). The terms are otherwise one per state: the summary says "No data for 2 points", and names say "No data".

Colour contrast of states other than rest is checked in `src/state-contrast.test.ts`; dimmed marks (#197) and GeoChart's colours and borders (#196) are recorded there as known failures.

## Inventory

Every string Raster generates. V: visible; N: accessible name; T: tooltip (always the name); S: summary; Tb: data table (until 5.0); W: development warning.

### Label keys (`src/utils/labels.ts`)

| Key                                           | Default                                                                                     | Where                                                    | Charts                         |
| --------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------ |
| `locale`                                      | `en`                                                                                        | number and date formatting                               | all, gauges included           |
| `chart`                                       | `chart`                                                                                     | N (`aria-roledescription`); fallback chart name          | framed charts                  |
| `showTable`, `hideTable`                      | `Show data table`, `Hide data table`                                                        | V (button)                                               | framed charts                  |
| `tableCaption`                                | `Data for {title}`                                                                          | Tb                                                       | framed charts                  |
| `selected`                                    | `selected`                                                                                  | N (dense slider), live region                            | line (dense)                   |
| `selectionCleared`                            | `Selection cleared`                                                                         | live region                                              | selectable charts              |
| `noData`                                      | `No data`                                                                                   | V, N, S, Tb                                              | all framed charts; sparkline S |
| `allZero` (new in 4.2)                        | `All values are 0`                                                                          | centred plot text                                        | donut                          |
| `cannotDraw`                                  | `cannot be drawn`                                                                           | N, Tb (and the state sentence in S)                      | donut, radar                   |
| `noDataCount`, `cannotDrawCount` (new in 4.2) | `No data for {n} points`, `{n} points cannot be drawn` (plural-aware; no full stop)         | S, centred plot text, 5.0 visible note                   | all framed charts              |
| `regions`, `markers`, `region`, `marker`      | `Regions`, `Markers`, `Region`, `Marker`                                                    | N (groups, marker names), Tb                             | map                            |
| `categoryColumn` … `yColumn` (13 headers)     | `Category`, `Value`, `Percentage`, `Period`, `Date`, …                                      | Tb                                                       | per chart                      |
| `referenceLine`                               | `{label}: {value}`                                                                          | V, S                                                     | line, bar, scatter             |
| `referenceNote`                               | `{caption}, with a reference line ({lines})`                                                | Tb caption                                               | line, bar, scatter             |
| `series`                                      | `{name}, {n} points` (`n` is the points drawn)                                              | N (series groups)                                        | line, bar, radar, scatter, map |
| `gaugeValue` (new in 4.2)                     | `{value} of {max}`, `{value} on a scale of {min} to {max}` (a label function)               | N (`aria-valuetext` only; the visible text is the value) | gauges                         |
| `mark`                                        | composed from `MarkLabelParts`: `{series}, {x}: {value}[, {state}][ ({share})], {i} of {n}` | N, T                                                     | all framed charts              |
| `chartNames`                                  | `Line chart`, `Bar chart`, … `Map`, `Sparkline`                                             | S                                                        | all                            |
| `summary`                                     | see Summary above                                                                           | S                                                        | all but gauges                 |

`SummaryParts` has the counts `missing` and `cannotDraw`, and `MarkLabelParts` has `value`, `state` and `share`; `y` stays as 4.1 composed it (deprecated, removed in 5.0). Neither carries a term string, but `y` and `state` hold the terms already composed into the name.

### Strings composed in components

| String                                                                                                                                                | Where       | Source                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ----------------------------------------------------------- |
| `{value}, {cannotDraw}`: the `state` part of a mark, in the name only                                                                                 | N           | RadarChart name (a donut has no stop for it)                |
| `{value}, cannot be drawn` in the RadarChart table cell: composed in the component, not from the `state` part, so a translator can't reorder it (5.0) | Tb          | RadarChart table                                            |
| `{value} ({share})`: the `share` part (the table has the value and share in separate cells)                                                           | N           | DonutChart; share from `Intl.NumberFormat` percent          |
| `{label} ({x})` (`x` of a mark)                                                                                                                       | N           | ScatterChart, points with a label                           |
| `{title}: {summary}`                                                                                                                                  | N (sr-only) | Sparkline                                                   |
| `{value}` (decision 5; 4.1 showed `{value} / {max}`)                                                                                                  | V           | LinearGauge default `formatLabel`                           |
| Visible `{value}`; `aria-valuetext` is `{value} of {max}` or `{value} on a scale of {min} to {max}`                                                   | V, N        | Gauge, LinearGauge                                          |
| Slider named `{series}`, value text `{mark}[, selected]`                                                                                              | N           | LineChart dense overlay                                     |
| `{mark}, selected`                                                                                                                                    | live region | LineChart (dense)                                           |
| Legend item labels                                                                                                                                    | V           | series names; donut item labels (all items, with no values) |
| Map legend ends                                                                                                                                       | V           | formatted min and max                                       |
| Tick labels, axis titles                                                                                                                              | V           | `formatValue`, `xLabel`, `yLabel`                           |

### Development warnings

All start `[raster] ` (`warnDev`, development builds only).

| Warning                                                                                                    | Source                         |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `{Chart} series "{name}" has {n} values for {m} categories: the extra {k} are ignored.` ("axes" for radar) | `normalise` (line, bar, radar) |
| `DonutChart: "{label}" is {value}; a donut cannot draw a negative value, so it is not drawn.`              | DonutChart                     |
| `RadarChart: "{series}", "{axis}" is {value}; the scale starts at 0, so it is not drawn.`                  | RadarChart                     |
| `RadarChart: "{series}", "{axis}" is {value}; the scale ends at {max}, so it is not drawn.`                | RadarChart                     |
| `RadarChart: max is {max}; it must be a number above 0, so {auto} is used.`                                | RadarChart                     |
| `{Chart}: reference line "{label}" is {value}; {why}, so it is not drawn.`                                 | `placeReferences`              |
| `{who} has min {min} and max {max}; min must be below max, so it is not drawn as a meter.`                 | `src/utils/gauge.ts`           |
| `{who} is {value}; the scale is {min} to {max}, so it is drawn pinned at {end}.`                           | `src/utils/gauge.ts`           |

## Changes needed

### Must land in 4.2

All sixteen are done, each with its commits (earlier commits first). They touch label keys, `SummaryParts` and `MarkLabelParts` fields or strings that 4.2 introduces, so they can't change later without a major release.

1. Rename the `outOfRange` key to `cannotDraw`, default `cannot be drawn`; rename `SummaryParts.outOfRange` to the count `cannotDraw`. Update the JSDoc, the changeset, the radar and donut pages and the accessibility guide's label table (#226, negative donut and radar values). Done: `7b69ae7`.
2. State sentences as label functions, `noDataCount(count, n)` and `cannotDrawCount(count, n)`, built with `Intl.PluralRules`. `summary` joins them. `SummaryParts` gains the counts `missing` and `cannotDraw` and no term strings; `ResolvedSummaryParts` gets none. These replace "values missing" and "values out of range" (#186, missing values). Done: `8ba7317`, then `16b3dd9` (no full stop on the count sentences).
3. Mark names composed from parts: `MarkLabelParts` gains `value`, `state` and `share`, and the default `mark` composes them. `y` keeps 4.1's composed text (`40 (25%)`) so a 4.1 custom `mark` doesn't silently change; it is deprecated and removed in 5.0. The default output doesn't change. Done: `25c6cbe`, then `7c2d4c3` (`y` kept as 4.1 composed it).
4. Summary: the state sentences move to second place, after "what it is"; `points` counts the points drawn in the chart's full view (zoom doesn't reduce it; missing and cannot-be-drawn points aren't counted), and its JSDoc and the docs say "drawn" (the 4.1 JSDoc said "Total number of marks"); the bare `No data.` only when every point is missing; the gate is "none drawn", not `count === 0`; the counts are given whenever some point is drawn or cannot be drawn, so when every point is missing the summary is just `Bar chart. No data.` (a count of the missing adds nothing). The centred plot text when nothing can be drawn is the sentence (`2 points cannot be drawn`); remove the `toLocaleUpperCase` capitalising. Done: `8bf9dbb`; `f46d768` covers a donut with only a zero beside values that cannot be drawn.
5. Donut table: the value cell gives the real value (`-20`, with the hyphen-minus, as the table keeps it for spreadsheets) and the share cell says `cannot be drawn`, rather than the term twice. Done: `d638b7f`.
6. `noData` JSDoc and the accessibility guide's table: it now covers every chart, not only map regions. Done: `63b7e9a` (the accessibility guide and chart pages).
7. Development warnings reworded to the style above, with the value; radar's extra-values warning says "axes". Done: `84f47f5`.
8. #232 (negatives use a hyphen) and #231 (very small values read as 0), already in the 4.2 milestone, to the rules under Numbers, including no `−0` and the percentage rule. Include the Narrator pass; if it fails, apply the minus fallback (names keep the hyphen-minus). Done: `2f7d874`, `60e9e33` (tiny values keep three decimals), `35d4449` (docs and changesets). The Narrator pass is manual and not recorded; the fallback is unused.
9. #222 (gauges give invalid ARIA): a gauge with no value is `role="img"` named `{title}: No data`, not a meter, and one whose `min` is not below `max` is `role="img"` named `{title}: 60` with a warning; a finite value out of scale clamps `aria-valuenow` with the real value in `aria-valuetext`. Both gauges say `60 of 100` in `aria-valuetext`, and `45 on a scale of 20 to 100` when `min` isn't 0, from a new label function (decision 5); the visible text is the value alone. The LinearGauge default visible text changes from `60 / 100` to `60`: the changeset flags it. Gauges' `labels` widens from `locale` to also take `noData` and the new function. Done: `802280c`, `0becdbc` (warnings, a bad scale named with its value), `7c420f7` (visible text is the value only), `bf838f0` (the title below the ring).
10. Radar values above an author's `max` cannot be drawn (decision 1): draws nothing, named with the real value and "cannot be drawn", with the warning; every radar's summary says `Value axis from 0 to {max}.` The changeset flags it as a behaviour change: values drawn today disappear. Done: `c8bef8a`.
11. Map: a `NaN` region value reads as missing (not `NaN`), and the summary gives the count of regions with no data. Both are small. Done: `63bb696`, and `62fb745` (regions without a value are named when the map has no data).
12. Unplaced reference lines (off the plot or not finite): a development warning. Done: `421e0d8`.
13. Series group names count the points drawn, as the summary does (`Sales, 10 points`), while mark names keep `of N` over every stop (decision 2). Done: `df745ec`.
14. Docs: a donut is for parts of a whole that are all present and positive; authors shouldn't use one for data that has missing, zero or negative parts (decision 3). The donut page says so. Done: `ddb3e5a`.
15. Docs: render a chart only once its data has arrived, and show your own loading or error state; an empty array reads "No data", which is false while loading (decision 7). Done: `9b180c1`.
16. Docs: a stacked series with a missing value is counted as 0, so the layers above appear to fall. Say so honestly as a known exception to principle 8; the name does say "No data" (decision 8). Done: `a5e30fb`.

### Later in 4.x

Not obviously small, or needing a new string or design:

1. #196 (no-data map regions look like the lowest values; GeoChart's colours and region borders are recorded as known failures in `src/state-contrast.test.ts`): a distinct no-data fill with a non-colour cue such as hatching, and a legend swatch. Also warn for map data with no matching region, and add GeoChart to the invariant matrix.
2. Absent periods on a time axis: give each a position with no value, so it reads "No data" like any missing value, gets a gap label and is counted.
3. Unplaced reference lines disclosed in the summary (the warning is done).

### 5.0

1. Disclosure without the table, as in the table above: the donut legend as a value list; scatter points missing a coordinate, which keep their label and present coordinate and so need a stop or list entry; a visible note under the chart, with the same count sentences, when any value is missing or cannot be drawn and nothing when all is well (decision 4); donut legend as a value list with no ring stops for items with no segment (decision 3).
2. #200 (zoom): the summary or a status message gives the window (`Showing 1 January to 31 March.`), under a new key; never "range" in reader-facing text. With zoom, reference lines outside the window are still listed in the summary.
3. #198 (axis titles and units missing from names and summary), #208 (summary extremes and change), #176 (summary mentions values below zero, as `3 values below zero.`): new summary sentences slot into the order above, after "Values from".
4. Stacked series with a missing value: designed with the stacked chart in phase two, so the layers no longer fall (decision 8). Until then it's a documented exception.
5. The map marker's blank table cell goes with the table; no change before then.
6. Verbosity of names: the series name leads every mark's name though the group label already announces it, and the part that changes comes last. `mark` is shipped, so 4.2 can't change this; consider putting the changing part first, or dropping the series where the group says it.
7. Dimmed marks (#197): they fall to 1.4 to 1.6:1 against the surface, below WCAG 1.4.11's 3:1; a known failure in `src/state-contrast.test.ts` until the dimming is redesigned.
8. Strings still joined in a component, with no label function, so a translator can't reorder them: the RadarChart table cell `{value}, {cannotDraw}` (`-20, cannot be drawn`), and the name of a gauge that isn't a meter, `{title}: {value}` (or `{title}: No data`), in Gauge and LinearGauge. None of the existing keys fits (`mark` adds a place, `referenceLine` is for reference lines), and a new public key can't be added in a 4.x minor without being settled first, so 4.2 leaves them. In 5.0 the table goes, and one label function for a titled value (`{title}: {value}`) covers the gauge names.

## Decisions

Recorded 28 December 2026, from the maintainer's answers to the eight open questions.

1. **Radar values above an author's `max` cannot be drawn.** A chart with no visible numbers must not draw a value at the wrong place; the real value is in the name, and `Value axis from 0 to {max}.` is on every radar. 4.2, a behaviour change in the changeset.
2. **The summary's `points` counts the points drawn in the chart's full view.** The summary says how much is drawn and the place (`4 of 12`) says where you are; on a line, bar or radar chart, drawn plus state counts add up to the stops (a donut's zero, missing and cannot-be-drawn values have no stop, so there they don't). Zoom doesn't reduce it; missing and cannot-be-drawn points aren't counted, and their state sentences cover them.
3. **Donut items with no segment get no ring stop.** There is no angle to focus. The 5.0 legend becomes a value list covering zero, missing and cannot be drawn; in 4.2 the summary counts and the table cover them. Donuts are for parts of a whole that are all present and positive, and the docs say so.
4. **A visible note of states, in 5.0.** When any value is missing or cannot be drawn, the same count sentences appear under the chart, so sighted readers learn what the hidden summary says; nothing when all is well.
5. **Both gauges say `60 of 100` in `aria-valuetext`.** `45 on a scale of 20 to 100` when `min` isn't 0. The LinearGauge default visible text changes from `60 / 100` to `60`. 4.2, with #222. _Amended 29 December 2026:_ the visible text is the value only (`60`, `120`, or `No data`), because the fill shows the scale and the sentence was too detailed visually. `aria-valuetext` keeps the sentence. This overrides the earlier "visible and spoken text agree": see the note on principle 6.
6. **"Values from X to Y" covers only the values drawn.** It describes the picture; the state sentence flags the rest and each name gives its value.
7. **Loading and failed states are not a chart feature.** Authors render the chart once data has arrived and show their own loading or error state; no loading prop, no new term. Docs in 4.2.
8. **Stacked series with a missing value stay counted as 0 in 4.2.** The docs say so honestly; the real fix needs a design choice, so it's designed with the stacked chart in 5.0 phase two.

## Sources

- [UK Government Analysis Function: Using symbols and shorthand in tables](https://analysisfunction.civilservice.gov.uk/policy-store/symbols-in-tables-definitions-and-help/): `[x]` not available, `[z]` not applicable, `[c]` confidential, `[low]` "a low figure but not a real zero", `[high]` for percentages that round to 100% but aren't; 0 only for a true zero; avoid "NA".
- [Analysis Function: Releasing statistics in spreadsheets](https://analysisfunction.civilservice.gov.uk/policy-store/releasing-statistics-in-spreadsheets/): blank cells can confuse assistive technology, and readers may assume zero; no dots or dashes for missing values.
- [Analysis Function: Data visualisation: charts](https://analysisfunction.civilservice.gov.uk/policy-store/data-visualisation-charts/): breaks in a time series "must always be highlighted"; don't join a line across missing data.
- [GOV.UK A to Z style guide](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/style-guides/a-to-z-style-guide/): "no data" or "not applicable", not N/A; "500 to 900" not "500-900" (dashes allowed in tables); a minus sign for negatives (its example glyph is an en dash, so it doesn't support U+2212 specifically); commas over 999; % with numerals; don't abbreviate million; "Use cannot, instead of can't."
- [WAI-ARIA 1.2, meter](https://www.w3.org/TR/wai-aria-1.2/#meter): `aria-valuenow` required, and "MUST NOT fall below or exceed" `aria-valuemin` and `aria-valuemax`.
- [WAI-ARIA 1.2, aria-valuenow](https://www.w3.org/TR/wai-aria-1.2/#aria-valuenow): don't set it when the value is unknown.
- [ARIA Authoring Practices: meter pattern](https://www.w3.org/WAI/ARIA/apg/patterns/meter/): `aria-valuetext` makes the value understandable.
- [HTML: the meter element](https://html.spec.whatwg.org/multipage/form-elements.html#the-meter-element): a value outside min to max is clamped.
- [WCAG 2.2 Understanding 1.1.1 Non-text Content](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html), [1.3.1 Info and Relationships](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html), [1.4.1 Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html).
- [W3C WAI tutorial: Complex images](https://www.w3.org/WAI/tutorials/images/complex/): a long description gives scales, values, relationships and trends, ideally shown to everyone.
- [Chartability heuristics](https://chartability.github.io/POUR-CAF/): "No table", "No title, summary, or caption", "Data in text is not human-readable", "Metrics and variables are undefined", "Reading level inappropriate".
- Lundgard and Satyanarayan, [Accessible visualization via natural language descriptions: a four-level model of semantic content](https://vis.mit.edu/pubs/vis-text-model/), IEEE TVCG 28(1), 2022: statistical and perceptual content rated most useful; descriptions of encoding alone least.
- Sharif et al., [Understanding screen-reader users' experiences with online data visualizations](https://wildlab.cs.washington.edu/Publications_files/Sharif_ASSETS2021.pdf), ASSETS 2021: an overview first, then detail.
- Zong et al., [Rich screen reader experiences for accessible data visualization](https://arxiv.org/abs/2205.04917), Computer Graphics Forum 41(3), 2022: structure, navigation and description at several levels of detail.
- Deque, [Ensuring negative numbers are available for everyone](https://www.deque.com/blog/ensuring-negative-numbers-are-available-for-everyone/), 2023: U+2212 is the most robust minus across screen readers, except Narrator; tested with currency at default settings.
