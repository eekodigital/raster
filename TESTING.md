# Testing

What must be true of any chart on any data, how the tests check it, and how to review a new test. From #219 (test practices).

## Invariants

Checked by the helpers in `src/test-utils/invariants.ts`, on server-rendered charts.

| #   | Invariant                                                                                                                                                                | Helper                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| I1  | No attribute or text in the chart says `NaN`, `Infinity`, `∞` or `undefined`.                                                                                            | `sound`                                                 |
| I2  | No `rect` has a negative width or height; no circle a negative `r`.                                                                                                      | `sound`                                                 |
| I3  | Every bar, marker, line and area lies inside the plot, to within 1 px.                                                                                                   | `insidePlot`                                            |
| I4  | Length is proportional to value, and direction matches sign: bars run from 0 to their value, points sit at their value, radar points lie on their own axis at one scale. | `drawnAsNamed`                                          |
| I5  | When the value axis crosses zero, a zero line is drawn.                                                                                                                  | BarChart scenarios                                      |
| I6  | The picture, the names and the table agree. A missing value reads `labels.noData`, never `0` or `NaN`.                                                                   | `tableAgrees`, `namesAgree`                             |
| I7  | The summary's count and range come from the present, finite values only. With no data, the summary and the plot say `labels.noData`.                                     | `summaryAgrees`                                         |
| I8  | One element in the tab order when the chart has marks, none when it has none; every focusable element is named.                                                          | `oneTabStop`                                            |
| I9  | The arrow keys reach every mark, and a move and its opposite return to the start.                                                                                        | roving-focus properties: positions exist, moves reverse |
| I10 | Value-axis ticks are increasing, unique, and cover the data.                                                                                                             | `ticksSound`                                            |
| I11 | Rendering in the browser logs no React warning.                                                                                                                          | scenarios (console spy)                                 |
| I12 | axe reports no violation.                                                                                                                                                | each chart's axe tests                                  |

## Where the tests are

- **Awkward data**, `src/test-utils/fixtures.ts`: negative, all-negative, crossing zero, flat, huge, tiny, fractional, the five kinds of missing value (`null`, `undefined`, `NaN`, `Infinity`, `-Infinity`), short and long series, awkward labels, duplicate names, sizes and locales. A case one chart learned the hard way goes here, so every chart is tried on it.
- **The invariant matrix**, `src/invariants.test.tsx`: every chart, in every mode, on every value fixture, against the invariants. Gauges are checked for valid ARIA that agrees with the drawing.
- **Property tests**, `*.property.test.ts`, with fast-check: 100 cases with a fixed seed in the pull request tier, so a pull request is never failed by luck. `FC_RUNS=2000 FC_SEED=random vp test run` runs the full tier. A failure prints its seed and smallest case: add that case to the fixtures. In fast-check 5 `fc.assert` returns a promise: make the test `async` and `await` it, or a failing property fails nothing (it surfaces only as an unhandled rejection, and the test passes). Lint enforces it (`typescript/no-floating-promises`, in `vite.config.ts`).
- **Scenarios**: each chart's test file has blocks for its known bugs, named by issue.

## Known failures

A test for a known bug is written red first and marked `it.fails`, with a comment naming its issue, so the suite stays green. When the fix lands, the test fails (flips): make it a plain `it`. In the matrix, the `KNOWN` list gives each failing mode and fixture its issue; delete a row when its fix makes the cases hold. Scenarios run once per kind of missing value (`eachMissing`) list the kinds that fail today.

## Reviewing a test

A test that fails one of these goes back.

1. **Would it fail if the feature were broken?** Name the one-line change to the source that turns it red.
2. **Does it state a truth about the chart, or repeat the code's arithmetic?** "The label fits" is a truth; "the label is cut at 9 characters because 68 / 7 is 9" is the code.
3. **Did the awkward fixtures run through it?** A new chart, mode or option joins the invariant matrix, rather than getting its own tame data.
4. **Is it in an environment that can see the fault?** Layout, focus rings, colours and pointer travel need a browser; happy-dom can check structure, names and arithmetic only.
5. **Does a helper filter, round or mock away what is checked?** Look for `.filter(Number.isFinite)`, a pattern that can't match `NaN`, and a mocked `clientWidth`.
6. **Does it check the picture and the text together?** If the name says −40, the bar must point down.

A bug fix arrives with the test that was red before it.
