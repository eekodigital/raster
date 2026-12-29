/**
 * The invariant matrix (#219): every chart, in every mode, on every awkward
 * fixture, server-rendered and checked against the invariants in
 * `test-utils/invariants.ts`.
 *
 * Known failures are listed in `KNOWN`, against their issues. Each runs as an
 * `it.fails`, so the suite stays green and the test fails (flips) when the fix
 * lands: then delete its entry.
 */
import type { ReactElement } from "react";
import { describe, expect, it } from "vite-plus/test";
import { BarChart } from "./components/BarChart/BarChart.js";
import type { BarChartProps } from "./components/BarChart/BarChart.js";
import { DonutChart } from "./components/DonutChart/DonutChart.js";
import { GeoChart } from "./components/GeoChart/GeoChart.js";
import { numberFormatter, plainNumberFormatter } from "./utils/number-format.js";
import { Gauge } from "./components/Gauge/Gauge.js";
import { LinearGauge } from "./components/LinearGauge/LinearGauge.js";
import { LineChart } from "./components/LineChart/LineChart.js";
import type { LineChartProps } from "./components/LineChart/LineChart.js";
import { RadarChart } from "./components/RadarChart/RadarChart.js";
import { ScatterChart } from "./components/ScatterChart/ScatterChart.js";
import { Sparkline } from "./components/Sparkline/Sparkline.js";
import {
  GAUGES,
  LOCALES,
  VALUE_FIXTURES,
  categoriesOf,
  isMissing,
  squaresTopology,
} from "./test-utils/fixtures.js";
import { capturing, reactSays } from "./test-utils/console.js";
import type { GaugeFixture, ValuesFixture } from "./test-utils/fixtures.js";
import {
  drawnAsNamed,
  insidePlot,
  insideViewBox,
  missingLabelsClear,
  namesDistinct,
  markNames,
  nameParts,
  namesAgree,
  oneTabStop,
  serverRender,
  sound,
  summaryAgrees,
  summaryText,
  tableAgrees,
  tableRows,
  ticksSound,
} from "./test-utils/invariants.js";

// Names, ticks and the summary use U+2212 for a negative; the data table keeps the hyphen-minus.
const format = numberFormatter("en");
const tableFormat = plainNumberFormatter("en");
const NO_DATA = "No data";
const cell = (v: number | null) => (v === null ? NO_DATA : tableFormat(v));

/** A fixture's values over its categories: missing as `null`, extras dropped (decision D3). */
const over = (f: ValuesFixture): (number | null)[] =>
  categoriesOf(f).map((_, i) => (isMissing(f.values[i]) ? null : (f.values[i] as number)));

/** The second series of a two-series mode: present everywhere. */
const companion = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

const extentOf = (values: (number | null)[]) => {
  const present = values.filter((v): v is number => v !== null);
  return present.length ? [Math.min(...present), Math.max(...present)] : null;
};

/** The value range stacked series reach: positives and negatives stack apart from zero. */
function stackedExtent(rows: (number | null)[][], count: number): [number, number] {
  let [lo, hi] = [0, 0];
  for (let i = 0; i < count; i++) {
    const vs = rows.map((r) => r[i]).filter((v): v is number => v !== null);
    lo = Math.min(
      lo,
      vs.filter((v) => v < 0).reduce((a, b) => a + b, 0),
    );
    hi = Math.max(
      hi,
      vs.filter((v) => v > 0).reduce((a, b) => a + b, 0),
    );
  }
  return [lo, hi];
}

/** Running sums across series, a missing value counting as nothing (decision D2). */
function cumulativeExtent(rows: (number | null)[][], count: number): [number, number] {
  let [lo, hi] = [0, 0];
  for (let i = 0; i < count; i++) {
    let run = 0;
    for (const r of rows) {
      run += r[i] ?? 0;
      [lo, hi] = [Math.min(lo, run), Math.max(hi, run)];
    }
  }
  return [lo, hi];
}

type Check =
  | "sound"
  | "distinct"
  | "labels"
  | "plot"
  | "drawn"
  | "table"
  | "names"
  | "summary"
  | "tabs"
  | "ticks";
type Checks = Partial<Record<Check, () => string[]>>;

type Mode = {
  render: (f: ValuesFixture) => ReactElement;
  checks: (root: HTMLElement, f: ValuesFixture) => Checks;
  /** Fixtures that don't apply: short and long series need categories apart from values. */
  series?: boolean;
};

/** Checks shared by the category charts (Line, Bar, Radar): `rows` are series × categories. */
function categoryChecks(
  root: HTMLElement,
  f: ValuesFixture,
  rows: (number | null)[][],
  {
    cover,
    stacked = false,
    missingNamed = false,
    drawn = true,
    names = true,
    hideNegative = false,
  }: {
    cover?: [number, number] | null;
    stacked?: boolean;
    missingNamed?: boolean;
    drawn?: boolean;
    names?: boolean;
    /** Radar: a negative value isn't drawn; it reads its real value and "cannot be drawn". */
    hideNegative?: boolean;
  },
): Checks {
  const categories = categoriesOf(f);
  const negative = (v: number | null): v is number => hideNegative && v !== null && v < 0;
  const all = rows.flat().map((v) => (negative(v) ? null : v));
  const cannotDraw = rows.flat().filter(negative).length;
  const nameFormat = (v: number) =>
    hideNegative && v < 0 ? `${format(v)}, cannot be drawn` : format(v);
  return {
    sound: () => sound(root),
    distinct: () => namesDistinct(root),
    plot: () => insidePlot(root),
    labels: () => missingLabelsClear(root),
    ...(drawn && {
      drawn: () => drawnAsNamed(root, { stacked, marks: all.filter((v) => v !== null).length }),
    }),
    table: () =>
      tableAgrees(
        root,
        categories.map((c, i) => [
          c,
          ...rows.map((r) =>
            negative(r[i]) ? `${tableFormat(r[i])}, cannot be drawn` : cell(r[i]),
          ),
        ]),
      ),
    ...(names && {
      names: () =>
        namesAgree(root, hideNegative ? rows.flat() : all, { format: nameFormat, missingNamed }),
    }),
    summary: () => summaryAgrees(root, all, { format, cannotDraw }),
    tabs: () => oneTabStop(root),
    ...(cover !== undefined && cover && { ticks: () => ticksSound(root, cover) }),
  };
}

const withZero = (e: number[] | null): [number, number] | null =>
  e && [Math.min(0, e[0]), Math.max(0, e[1])];

const lineSeries = (f: ValuesFixture, two: boolean) => [
  { name: "s", data: f.values as number[] },
  ...(two ? [{ name: "t", data: companion(categoriesOf(f).length) }] : []),
];
const lineRows = (f: ValuesFixture, two: boolean) => [
  over(f),
  ...(two ? [companion(categoriesOf(f).length)] : []),
];

function lineMode(
  props: Pick<LineChartProps, "area" | "stacked" | "curve" | "yRange" | "dense">,
  { two = false, dense = false } = {},
): Mode {
  const stacked = !!props.stacked;
  return {
    series: true,
    render: (f) => (
      <LineChart
        title="T"
        categories={categoriesOf(f)}
        series={lineSeries(f, two)}
        grid="both"
        {...props}
      />
    ),
    checks: (root, f) => {
      const rows = lineRows(f, two);
      const e = extentOf(rows.flat());
      return categoryChecks(root, f, rows, {
        stacked,
        missingNamed: true,
        cover: !e
          ? null
          : stacked
            ? cumulativeExtent(rows, categoriesOf(f).length)
            : props.yRange === "data"
              ? (e as [number, number])
              : withZero(e),
        // A dense chart names one point at a time, on its slider.
        drawn: !dense,
        names: !dense,
      });
    },
  };
}

function barMode(props: Pick<BarChartProps, "direction" | "stacked">, two: boolean): Mode {
  const stacked = !!props.stacked;
  return {
    series: two,
    render: (f) =>
      two ? (
        <BarChart
          title="T"
          categories={categoriesOf(f)}
          series={lineSeries(f, true)}
          grid="both"
          {...props}
        />
      ) : (
        <BarChart
          title="T"
          data={f.values.map((v, i) => ({ label: categoriesOf(f)[i], value: v as number }))}
          grid="both"
          {...props}
        />
      ),
    checks: (root, f) => {
      const rows = two ? lineRows(f, true) : [over(f)];
      const e = extentOf(rows.flat());
      return categoryChecks(root, f, rows, {
        stacked,
        missingNamed: true,
        cover: !e ? null : stacked ? stackedExtent(rows, categoriesOf(f).length) : withZero(e),
      });
    },
  };
}

const MODES: Record<string, Mode> = {
  "LineChart linear": lineMode({}),
  "LineChart smooth area": lineMode({ curve: "smooth", area: true }),
  "LineChart area": lineMode({ area: true }),
  "LineChart fitted": lineMode({ yRange: "data" }),
  "LineChart two series": lineMode({}, { two: true }),
  "LineChart stacked": lineMode({ stacked: true, area: true }, { two: true }),
  "LineChart dense": lineMode({ dense: true }, { dense: true }),
  "BarChart vertical": barMode({}, false),
  "BarChart horizontal": barMode({ direction: "horizontal" }, false),
  "BarChart grouped": barMode({}, true),
  "BarChart horizontal grouped": barMode({ direction: "horizontal" }, true),
  "BarChart stacked": barMode({ stacked: true }, true),
  "BarChart horizontal stacked": barMode({ stacked: true, direction: "horizontal" }, true),
  RadarChart: {
    series: true,
    render: (f) => (
      <RadarChart
        title="T"
        axes={categoriesOf(f)}
        series={[{ name: "s", data: f.values as number[] }]}
      />
    ),
    checks: (root, f) => categoryChecks(root, f, [over(f)], { hideNegative: true }),
  },
  "ScatterChart missing y": {
    render: (f) => (
      <ScatterChart title="T" data={f.values.map((v, i) => ({ x: i, y: v as number }))} />
    ),
    checks: (root, f) => scatterChecks(root, f, "y"),
  },
  "ScatterChart missing x": {
    render: (f) => (
      <ScatterChart title="T" data={f.values.map((v, i) => ({ x: v as number, y: i }))} />
    ),
    checks: (root, f) => scatterChecks(root, f, "x"),
  },
  DonutChart: {
    render: (f) => (
      <DonutChart
        title="T"
        data={f.values.map((v, i) => ({
          label: f.labels?.[i] ?? `d${i}`,
          value: v as number,
          color: "red",
        }))}
      />
    ),
    checks: donutChecks,
  },
  // One region per value, named d0, d1…; a missing value reads "No data", like a region with no datum.
  GeoChart: {
    render: (f) => (
      <GeoChart
        title="T"
        topology={squaresTopology(f.values.length)}
        data={f.values.map((v, i) => ({ id: `d${i}`, value: v as number }))}
      />
    ),
    checks: (root, f) => {
      const values = over(f);
      return {
        sound: () => sound(root),
        distinct: () => namesDistinct(root),
        plot: () => insideViewBox(root),
        table: () =>
          tableAgrees(
            root,
            values.map((v, i) => [`d${i}`, "Region", cell(v)]),
          ),
        names: () => namesAgree(root, values, { format, missingNamed: true }),
        // A map has no centred text for "nothing to draw"; its summary says it.
        summary: () =>
          values.some((v) => v !== null)
            ? summaryAgrees(root, values, { format })
            : summaryText(root).includes(NO_DATA)
              ? []
              : [`I7: with no data the summary "${summaryText(root)}" doesn't say "${NO_DATA}"`],
        tabs: () => oneTabStop(root),
      };
    },
  },
  Sparkline: {
    render: (f) => <Sparkline title="T" data={f.values as number[]} fill />,
    checks: (root, f) => {
      const values = over(f);
      return {
        sound: () => sound(root),
        plot: () => insidePlot(root),
        summary: () => summaryAgrees(root, values, { format }),
      };
    },
  },
};

/** Scatter: one point per value, the value on `axis` and its index on the other. */
function scatterChecks(root: HTMLElement, f: ValuesFixture, axis: "x" | "y"): Checks {
  const values = f.values.map((v) => (isMissing(v) ? null : (v as number)));
  const ys = axis === "y" ? values : values.map((_, i) => i);
  // A point with a missing coordinate isn't drawn or named, and is counted as missing.
  const complete = values.map((v, i) => (v === null ? null : ys[i]));
  const e = extentOf(complete);
  return {
    sound: () => sound(root),
    distinct: () => namesDistinct(root),
    plot: () => insidePlot(root),
    drawn: () => drawnAsNamed(root, { marks: complete.filter((v) => v !== null).length }),
    table: () =>
      tableAgrees(
        root,
        values.map((v, i) => (axis === "y" ? [format(i), cell(v)] : [cell(v), format(i)])),
      ),
    names: () => namesAgree(root, complete, { format }),
    summary: () => summaryAgrees(root, complete, { format }),
    tabs: () => oneTabStop(root),
    ...(e && { ticks: () => ticksSound(root, e as [number, number]) }),
  };
}

/**
 * Donut: shares are never negative or above 100%, the drawn ones sum to 100%,
 * and a missing value reads "No data" in the table. A negative value is
 * treated as missing, but its table row keeps the real value and "cannot be drawn"
 * (#226).
 */
function donutChecks(root: HTMLElement, f: ValuesFixture): Checks {
  const values = f.values.map((v) => (isMissing(v) ? null : (v as number)));
  const cannotDraw = values.filter((v) => v !== null && v < 0).length;
  const shares = () => {
    const out: string[] = [];
    const named = markNames(root).map((n) => nameParts(n)?.value ?? n);
    const pcts = named.map((v) => Number(/\((-?[\d.]+)%\)$/.exec(v)?.[1]));
    for (const [i, p] of pcts.entries()) {
      if (!(p >= 0 && p <= 100)) out.push(`share: segment "${named[i]}" is not 0–100%`);
    }
    const total = pcts.reduce((a, b) => a + b, 0);
    if (pcts.length && Math.abs(total - 100) > pcts.length / 2)
      out.push(`share: drawn segments sum to ${total}%`);
    for (const [i, row] of tableRows(root).entries()) {
      const p = Number(/^(-?[\d.]+)%$/.exec(row[2] ?? "")?.[1]);
      if (values[i] !== null && values[i]! >= 0 && !(p >= 0 && p <= 100))
        out.push(`share: table row ${i + 1} has "${row[2]}"`);
    }
    return out;
  };
  return {
    sound: () => sound(root),
    plot: () => insideViewBox(root),
    distinct: () => namesDistinct(root),
    drawn: shares,
    table: () =>
      tableRows(root).flatMap((row, i) =>
        values[i] === null && row[1] !== NO_DATA
          ? [`I6: table row ${i + 1} gives "${row[1]}" for a missing value`]
          : values[i] !== null &&
              values[i]! < 0 &&
              (row[1] !== tableFormat(values[i]!) || row[2] !== "cannot be drawn")
            ? [`I6: table row ${i + 1} gives "${row[1]}", "${row[2]}" for a negative value`]
            : [],
      ),
    // The summary counts the points drawn: a zero is one (it has no stop), a missing or negative value is not.
    summary: () => {
      const drawn = markNames(root).length;
      // Only a value of exactly 0 has no segment; a tiny positive value is real data.
      const want = values.filter((v) => v !== null && v > 0).length;
      if (drawn !== want) return [`I7: ${drawn} segments drawn for ${want} positive values`];
      return summaryAgrees(
        root,
        values.map((v) => (v !== null && v < 0 ? null : v)),
        { format, cannotDraw },
      );
    },
    tabs: () => oneTabStop(root),
  };
}

// The issues behind the known failures.

/**
 * Known failures: [issue, modes, fixtures]. Each listed case runs as one
 * `it.fails` that checks all its invariants, so it flips when the issue's fix
 * makes the whole case hold: then delete its row. A fixture a mode doesn't run
 * (short and long series on single-series charts) is skipped.
 */
const KNOWN: [string, string[], string[]][] = [];

/**
 * The development warnings a chart should log for a fixture, in order: values with no category
 * or axis to sit on are ignored, and a negative value a radar or donut cannot draw is said once.
 */
function expectedWarnings(mode: string, f: ValuesFixture): RegExp[] {
  const extra = f.categories !== undefined && f.values.length > f.categories;
  const negatives = over(f).filter((v) => v !== null && v < 0).length;
  const each = (n: number, re: RegExp) => Array.from({ length: n }, () => re);
  if (mode === "DonutChart") return each(negatives, /a donut cannot draw a negative value/);
  const ignored = extra ? [/the extra \d+ (is|are) ignored/] : [];
  // A radar says the ignored values first, then each negative as it draws.
  return mode === "RadarChart"
    ? [...ignored, ...each(negatives, /the scale starts at 0/)]
    : ignored;
}

const knownIssue = (mode: string, fixture: string) =>
  KNOWN.find(([, modes, fixtures]) => modes.includes(mode) && fixtures.includes(fixture))?.[0];

describe.each(Object.entries(MODES))("%s", (modeName, mode) => {
  const fixtures = Object.entries(VALUE_FIXTURES).filter(
    ([, f]) => mode.series || f.categories === undefined,
  );
  const holding = fixtures.filter(([name]) => !knownIssue(modeName, name));
  const known = fixtures.filter(([name]) => knownIssue(modeName, name));
  it.each(holding)("%s", (_, f) => {
    const { result: root, errors, warnings } = capturing(() => serverRender(mode.render(f)));
    // I11: React logs nothing (no repeated key, no invalid prop); the library warns only where it should.
    expect(errors).toEqual([]);
    const expected = expectedWarnings(modeName, f);
    expect(warnings).toHaveLength(expected.length);
    for (const [i, warning] of warnings.entries()) expect(warning).toMatch(expected[i]);
    const checks = mode.checks(root, f);
    expect(Object.values(checks).flatMap((check) => check())).toEqual([]);
  });
  // I11: in a browser, React renders it (no repeated key) and hydrates it (no mismatch) quietly.
  it.each(holding)("%s: renders and hydrates with no React warning", async (_, f) => {
    const { errors, warnings } = await reactSays(mode.render(f));
    expect(errors).toEqual([]);
    // Each render repeats the library's warnings; none but the expected kinds.
    const expected = expectedWarnings(modeName, f);
    for (const warning of warnings) expect(expected.some((re) => re.test(warning))).toBe(true);
  });
  // Known failures, in their own `it.fails` so they flip when fixed.
  if (known.length)
    it.fails.each(known.map(([name, f]) => [name, knownIssue(modeName, name)!, f] as const))(
      "%s: known, %s",
      (_, __, f) => {
        const checks = mode.checks(serverRender(mode.render(f)), f);
        expect(Object.values(checks).flatMap((check) => check())).toEqual([]);
      },
    );
});

/**
 * A number as `locale` writes it, read back: its own digits, group and decimal marks, and either
 * minus sign. `NaN` when it isn't one.
 */
function parseLocaleNumber(text: string, locale: string): number {
  const f = new Intl.NumberFormat(locale, { useGrouping: true });
  const digit = new Map(Array.from({ length: 10 }, (_, d) => [f.format(d), String(d)]));
  const parts = new Intl.NumberFormat(locale).formatToParts(-12345.5);
  const symbol = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const [group, decimal] = [symbol("group"), symbol("decimal")];
  let negative = false;
  let out = "";
  for (const ch of text.replace(/[\u200e\u200f\u061c]/g, "")) {
    if (digit.has(ch)) out += digit.get(ch);
    else if (ch === "-" || ch === "\u2212") negative = true;
    else if (ch === decimal) out += ".";
    else if (ch !== group && ch !== " " && ch !== "\u00a0" && ch !== "\u202f") return NaN;
  }
  return out ? (negative ? -1 : 1) * Number(out) : NaN;
}

/** I6 in every locale: names write a negative with U+2212, the table with a hyphen-minus, and both read back. */
describe.each(LOCALES)("numbers in %s", (locale) => {
  const display = numberFormatter(locale);
  const plain = plainNumberFormatter(locale);
  const renders: [string, (f: ValuesFixture) => ReactElement][] = [
    [
      "LineChart",
      (f) => (
        <LineChart
          title="T"
          labels={{ locale }}
          categories={categoriesOf(f)}
          series={[{ name: "s", data: f.values as number[] }]}
        />
      ),
    ],
    [
      "BarChart",
      (f) => (
        <BarChart
          title="T"
          labels={{ locale }}
          data={f.values.map((v, i) => ({ label: categoriesOf(f)[i], value: v as number }))}
        />
      ),
    ],
    [
      "BarChart horizontal",
      (f) => (
        <BarChart
          title="T"
          direction="horizontal"
          labels={{ locale }}
          data={f.values.map((v, i) => ({ label: categoriesOf(f)[i], value: v as number }))}
        />
      ),
    ],
  ];
  describe.each(renders)("%s", (_, render) => {
    it.each(["mixedSign", "allNegative", "fractional", "huge", "tiny", "withNull"])(
      "%s",
      (name) => {
        const f = VALUE_FIXTURES[name];
        const root = serverRender(render(f));
        const values = over(f);
        expect(sound(root)).toEqual([]);
        expect(namesAgree(root, values, { format: display, missingNamed: true })).toEqual([]);
        // Names: U+2212 for a negative, never the hyphen-minus.
        for (const [i, v] of values.entries()) {
          const name = markNames(root).find(
            (n) =>
              n.startsWith(`${categoriesOf(f)[i]}: `) || n.includes(`, ${categoriesOf(f)[i]}: `),
          )!;
          if (v !== null && v < 0) {
            expect(name).toContain("\u2212");
            expect(name).not.toContain("-");
          }
        }
        // The table: a hyphen-minus, and the cell reads back as the value.
        for (const [i, row] of tableRows(root).entries()) {
          const v = values[i];
          if (v === null) continue;
          const text = row[1];
          expect(text, text).not.toContain("\u2212");
          if (v < 0) expect(text).toContain("-");
          expect(text).toBe(plain(v));
          const read = parseLocaleNumber(text, locale);
          expect(Math.abs(read - v), `${text} for ${v}`).toBeLessThanOrEqual(
            Math.abs(v) * 0.01 + 1e-12,
          );
        }
      },
    );
  });
});

/** I7: a chart with nothing to draw has no axis, so a reference line has nothing to sit on: none is drawn or said. */
describe.each([
  [
    "LineChart",
    (f: ValuesFixture) => (
      <LineChart
        title="T"
        categories={categoriesOf(f)}
        series={[{ name: "s", data: f.values as number[] }]}
        referenceLines={[{ value: 5, label: "Target" }]}
      />
    ),
  ],
  [
    "BarChart vertical",
    (f: ValuesFixture) => (
      <BarChart
        title="T"
        data={f.values.map((v, i) => ({ label: categoriesOf(f)[i], value: v as number }))}
        referenceLines={[{ value: 5, label: "Target" }]}
      />
    ),
  ],
  [
    "BarChart horizontal",
    (f: ValuesFixture) => (
      <BarChart
        title="T"
        direction="horizontal"
        data={f.values.map((v, i) => ({ label: categoriesOf(f)[i], value: v as number }))}
        referenceLines={[{ value: 5, label: "Target" }]}
      />
    ),
  ],
  [
    "BarChart stacked",
    (f: ValuesFixture) => (
      <BarChart
        title="T"
        stacked
        categories={categoriesOf(f)}
        series={lineSeries(f, false).concat({ name: "u", data: f.values as number[] })}
        referenceLines={[{ value: 5, label: "Target" }]}
      />
    ),
  ],
  [
    "ScatterChart",
    (f: ValuesFixture) => (
      <ScatterChart
        title="T"
        data={f.values.map((v, i) => ({ x: i, y: v as number }))}
        referenceLines={[
          { value: 5, label: "Target" },
          { value: 1, label: "Start", axis: "x" },
        ]}
      />
    ),
  ],
])("%s with nothing to draw", (_, render) => {
  it("draws and says no reference line", () => {
    const root = serverRender(render(VALUE_FIXTURES.allMissing));
    expect(root.querySelector(".raster-chart__reference")).toBeNull();
    expect(summaryText(root)).not.toContain("Target");
    expect(root.textContent).not.toContain("Target");
    expect(root.textContent).not.toContain("Start");
  });
  it("still draws it once there is a value", () => {
    const root = serverRender(render({ values: [1, 2, 3] }));
    expect(root.querySelector(".raster-chart__reference")).not.toBeNull();
    expect(summaryText(root)).toContain("Target");
  });
});

describe.each(Object.entries(GAUGES))("gauges › %s", (_, g: GaugeFixture) => {
  const noValue = !Number.isFinite(g.value);
  const invalid = noValue || (g.min ?? 0) >= g.max;
  const meter = (root: HTMLElement) => {
    const out = sound(root);
    // Decision D7 and CONTENT.md: a non-finite value, or min ≥ max, is not a meter. It is an
    // image with an empty track. A missing value is named "{title}: No data"; a finite value on
    // a scale that isn't one is an author error, so it is named with its real value.
    if (invalid) {
      const said = noValue ? NO_DATA : String(g.value);
      if (root.querySelector("[role=meter]")) out.push("a gauge with no usable value is a meter");
      const img = root.querySelector("[role=img]:not(svg *)");
      if (img?.getAttribute("aria-label") !== `G: ${said}`)
        out.push(`gauge with no usable value is named "${img?.getAttribute("aria-label")}"`);
      if (img?.hasAttribute("aria-valuenow"))
        out.push("gauge with no usable value has aria-valuenow");
      if (!root.textContent?.includes(said)) out.push(`no visible "${said}"`);
      if (!noValue && root.textContent?.includes(NO_DATA))
        out.push(`a real value reads "${NO_DATA}"`);
      if (root.querySelector(".raster-gauge__fill, .raster-linear-gauge__fill"))
        out.push("gauge with no usable value draws a fill");
      return out;
    }
    const el = root.querySelector("[role=meter]")!;
    const [now, min, max] = ["aria-valuenow", "aria-valuemin", "aria-valuemax"].map((a) =>
      el.hasAttribute(a) ? Number(el.getAttribute(a)) : undefined,
    );
    if (min !== undefined && max !== undefined && min > max)
      out.push(`ARIA: aria-valuemin ${min} is above aria-valuemax ${max}`);
    if (now !== undefined && !(now >= (min ?? 0) && now <= (max ?? 100)))
      out.push(`ARIA: aria-valuenow ${now} is outside ${min}–${max}`);
    // The drawing shows the value ARIA gives.
    if (now !== undefined && min !== undefined && max !== undefined && max > min) {
      const want = (now - min) / (max - min);
      const fill = root.querySelector<HTMLElement>(".raster-linear-gauge__fill");
      const arc = root.querySelector(".raster-gauge__fill");
      const drawn = fill
        ? parseFloat(fill.style.width) / 100
        : 1 -
          Number(arc?.getAttribute("stroke-dashoffset")) /
            Number(arc?.getAttribute("stroke-dasharray"));
      if (Math.abs(drawn - want) > 0.001)
        out.push(
          `ARIA: aria-valuenow ${now} is ${want * 100}% of the range; the drawing shows ${drawn * 100}%`,
        );
    }
    // The real value is always in the text.
    if (!el.getAttribute("aria-valuetext")?.startsWith(format(g.value)))
      out.push(
        `aria-valuetext "${el.getAttribute("aria-valuetext")}" doesn't give ${format(g.value)}`,
      );
    return out;
  };
  const cases: [string, (g: GaugeFixture) => ReactElement][] = [
    ["Gauge", (g) => <Gauge title="G" {...g} />],
    ["LinearGauge", (g) => <LinearGauge title="G" {...g} />],
  ];
  for (const [chart, render] of cases) {
    it(`${chart}: ARIA is valid and agrees with the drawing`, () => {
      expect(meter(serverRender(render(g)))).toEqual([]);
    });
  }
});

/** Every known failure names real modes and fixtures, so a stale row is noticed. */
it("lists known failures only for modes and fixtures that exist", () => {
  for (const [, modes, fixtures] of KNOWN) {
    for (const m of modes) expect(MODES[m], m).toBeDefined();
    for (const f of fixtures) expect(VALUE_FIXTURES[f], f).toBeDefined();
  }
});
