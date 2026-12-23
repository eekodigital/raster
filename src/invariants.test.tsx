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
import { Gauge } from "./components/Gauge/Gauge.js";
import { LinearGauge } from "./components/LinearGauge/LinearGauge.js";
import { LineChart } from "./components/LineChart/LineChart.js";
import type { LineChartProps } from "./components/LineChart/LineChart.js";
import { RadarChart } from "./components/RadarChart/RadarChart.js";
import { ScatterChart } from "./components/ScatterChart/ScatterChart.js";
import { Sparkline } from "./components/Sparkline/Sparkline.js";
import { GAUGES, VALUE_FIXTURES, categoriesOf, isMissing } from "./test-utils/fixtures.js";
import type { GaugeFixture, ValuesFixture } from "./test-utils/fixtures.js";
import {
  drawnAsNamed,
  insidePlot,
  markNames,
  nameParts,
  namesAgree,
  oneTabStop,
  serverRender,
  sound,
  summaryAgrees,
  tableAgrees,
  tableRows,
  ticksSound,
} from "./test-utils/invariants.js";

const format = new Intl.NumberFormat("en").format;
const NO_DATA = "No data";
const cell = (v: number | null) => (v === null ? NO_DATA : format(v));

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

type Check = "sound" | "plot" | "drawn" | "table" | "names" | "summary" | "tabs" | "ticks";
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
  }: {
    cover?: [number, number] | null;
    stacked?: boolean;
    missingNamed?: boolean;
    drawn?: boolean;
    names?: boolean;
  },
): Checks {
  const categories = categoriesOf(f);
  const all = rows.flat();
  const present = all.filter((v) => v !== null);
  return {
    sound: () => sound(root),
    plot: () => insidePlot(root),
    ...(drawn && { drawn: () => drawnAsNamed(root, { stacked }) }),
    table: () =>
      tableAgrees(
        root,
        categories.map((c, i) => [c, ...rows.map((r) => cell(r[i]))]),
      ),
    ...(names && { names: () => namesAgree(root, all, { format, missingNamed }) }),
    // An all-missing chart: whether it's "no data" (D6) or "0 points" isn't decided.
    ...((present.length || !all.length) && { summary: () => summaryAgrees(root, all, { format }) }),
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
    checks: (root, f) => categoryChecks(root, f, [over(f)], {}),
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
        data={f.values.map((v, i) => ({ label: `d${i}`, value: v as number, color: "red" }))}
      />
    ),
    checks: donutChecks,
  },
  Sparkline: {
    render: (f) => <Sparkline title="T" data={f.values as number[]} fill />,
    checks: (root, f) => {
      const values = over(f);
      const present = values.filter((v) => v !== null);
      return {
        sound: () => sound(root),
        plot: () => insidePlot(root),
        // With fewer than two present values, what a sparkline shows isn't decided.
        ...(present.length >= 2 && { summary: () => summaryAgrees(root, values, { format }) }),
      };
    },
  },
};

/** Scatter: one point per value, the value on `axis` and its index on the other. */
function scatterChecks(root: HTMLElement, f: ValuesFixture, axis: "x" | "y"): Checks {
  const values = f.values.map((v) => (isMissing(v) ? null : (v as number)));
  const missing = values.some((v) => v === null);
  const ys = axis === "y" ? values : values.map((_, i) => i);
  const e = extentOf(ys);
  return {
    sound: () => sound(root),
    plot: () => insidePlot(root),
    drawn: () => drawnAsNamed(root),
    table: () =>
      tableAgrees(
        root,
        values.map((v, i) => (axis === "y" ? [format(i), cell(v)] : [cell(v), format(i)])),
      ),
    // A point with a missing coordinate: whether it is named, and counted in
    // the summary, isn't decided. Its y is never named as another number.
    ...((axis === "y" || !missing) && { names: () => namesAgree(root, ys, { format }) }),
    ...(!missing && { summary: () => summaryAgrees(root, ys, { format }) }),
    tabs: () => oneTabStop(root),
    ...(e && { ticks: () => ticksSound(root, e as [number, number]) }),
  };
}

/**
 * Donut: shares are never negative or above 100%, the drawn ones sum to 100%,
 * and a missing value reads "No data" in the table. Decision D4: a negative
 * value is treated as missing.
 */
function donutChecks(root: HTMLElement, f: ValuesFixture): Checks {
  const values = f.values.map((v) => (isMissing(v) ? null : (v as number)));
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
  const present = values.filter((v): v is number => v !== null);
  return {
    sound: () => sound(root),
    drawn: shares,
    table: () =>
      tableRows(root).flatMap((row, i) =>
        values[i] === null && row[1] !== NO_DATA
          ? [`I6: table row ${i + 1} gives "${row[1]}" for a missing value`]
          : [],
      ),
    // Zero and negative segments: which set the summary counts isn't decided (#226).
    ...(present.every((v) => v > 0) &&
      (present.length || !values.length) && {
        summary: () => summaryAgrees(root, values, { format }),
      }),
    tabs: () => oneTabStop(root),
  };
}

// The issues behind the known failures.
const NEGATIVE_BARS = "#185 (BarChart does not draw negative values)";
const MISSING_VALUES = "#186 (missing values are shown as zero or break the chart)";
const GAUGE_ARIA = "#222 (gauges: invalid ARIA from data)";
const RADAR_DONUT_NEGATIVES = "#226 (RadarChart and DonutChart: negative values)";
const SCATTER_TICKS = "#227 (ScatterChart with one point has one tick per axis)";
const TINY_TICKS =
  "not filed: the default format writes values under 0.0005 as 0, so a fitted axis on tiny values labels every tick 0";
const SMOOTH_BULGE = "not filed: a smooth area bulges past the plot's edge";

const LINE = Object.keys(MODES).filter((m) => m.startsWith("LineChart"));
const BAR = Object.keys(MODES).filter((m) => m.startsWith("BarChart"));
const BAR_SERIES = ["BarChart grouped", "BarChart stacked", "BarChart horizontal stacked"];
const SCATTER = ["ScatterChart missing y", "ScatterChart missing x"];
const ALL_MISSING = [
  "withNull",
  "withUndefined",
  "withNaN",
  "withInfinity",
  "withNegativeInfinity",
  "allMissing",
  "missingAtEnds",
  "shortSeries",
  "longSeries",
  "empty",
];
const NEGATIVES = ["mixedSign", "allNegative", "crossingZero"];
const except = (list: string[], ...out: string[]) => list.filter((x) => !out.includes(x));

/**
 * Known failures: [issue, modes, fixtures]. Each listed case runs as one
 * `it.fails` that checks all its invariants, so it flips when the issue's fix
 * makes the whole case hold: then delete its row. A fixture a mode doesn't run
 * (short and long series on single-series charts) is skipped.
 */
const KNOWN: [string, string[], string[]][] = [
  [NEGATIVE_BARS, BAR, NEGATIVES],
  [
    MISSING_VALUES,
    [...LINE, "BarChart vertical", "BarChart horizontal", ...SCATTER, "DonutChart"],
    ALL_MISSING,
  ],
  // Values beyond the categories are already ignored here (decision D3).
  [MISSING_VALUES, [...BAR_SERIES, "RadarChart"], except(ALL_MISSING, "longSeries")],
  // With no values a sparkline renders nothing; what it should show isn't decided.
  [MISSING_VALUES, ["Sparkline"], except(ALL_MISSING, "empty")],
  [RADAR_DONUT_NEGATIVES, ["RadarChart", "DonutChart"], NEGATIVES],
  [SCATTER_TICKS, ["ScatterChart missing y"], ["allZero", "flat", "single"]],
  [SCATTER_TICKS, ["ScatterChart missing x"], ["single"]],
  [TINY_TICKS, ["LineChart fitted", "ScatterChart missing y"], ["tiny"]],
  // The curve overshoots a hold (plateau) and the floor (hugeAndTiny).
  [SMOOTH_BULGE, ["LineChart smooth area"], ["plateau", "hugeAndTiny"]],
];

const knownIssue = (mode: string, fixture: string) =>
  KNOWN.find(([, modes, fixtures]) => modes.includes(mode) && fixtures.includes(fixture))?.[0];

describe.each(Object.entries(MODES))("%s", (modeName, mode) => {
  const fixtures = Object.entries(VALUE_FIXTURES).filter(
    ([, f]) => mode.series || f.categories === undefined,
  );
  const holding = fixtures.filter(([name]) => !knownIssue(modeName, name));
  const known = fixtures.filter(([name]) => knownIssue(modeName, name));
  it.each(holding)("%s", (_, f) => {
    const checks = mode.checks(serverRender(mode.render(f)), f);
    expect(Object.values(checks).flatMap((check) => check())).toEqual([]);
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

describe.each(Object.entries(GAUGES))("gauges › %s", (name, g: GaugeFixture) => {
  const invalid = !Number.isFinite(g.value) || (g.min ?? 0) >= g.max;
  const meter = (root: HTMLElement) => {
    const out = sound(root);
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
    // Decision D7: a non-finite value, or min ≥ max, renders an empty track
    // named "No data", with no aria-valuenow.
    if (invalid) {
      if (now !== undefined) out.push(`D7: aria-valuenow is ${now}; expected none`);
      if (el.getAttribute("aria-valuetext") !== NO_DATA)
        out.push(`D7: aria-valuetext is "${el.getAttribute("aria-valuetext")}"`);
    }
    return out;
  };
  // Out of range, non-finite, and min ≥ max all fail today.
  const issue = ["ordinary", "atMin", "atMax", "negativeRange"].includes(name)
    ? undefined
    : GAUGE_ARIA;
  const cases: [string, (g: GaugeFixture) => ReactElement][] = [
    ["Gauge", (g) => <Gauge title="G" {...g} />],
    ["LinearGauge", (g) => <LinearGauge title="G" {...g} />],
  ];
  for (const [chart, render] of cases) {
    if (issue)
      it.fails(`${chart}: known, ${issue}`, () => {
        expect(meter(serverRender(render(g)))).toEqual([]);
      });
    else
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
