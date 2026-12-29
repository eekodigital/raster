/** Formats a number for display. */
export type NumberFormat = (value: number) => string;

export type ChartType = "line" | "bar" | "donut" | "scatter" | "radar" | "map" | "sparkline";

export type MarkLabelParts = {
  /** Series name; omitted for single-series charts. */
  series?: string;
  /** Category, axis or position, already formatted. */
  x: string;
  /** The formatted value, or `labels.noData` for a missing one; omitted for marks with no value (e.g. map markers). */
  value?: string;
  /**
   * The value with its state and share composed in English, as 4.1 passed it: "40 (25%)" for a
   * donut segment, "-20, cannot be drawn" for a value the chart cannot draw, "No data" for a
   * missing one. Kept so a 4.1 custom `mark` still conveys everything.
   * @deprecated Compose `value`, `state` and `share` instead. Removed in 5.0.
   */
  y?: string;
  /** `labels.cannotDraw`, when the mark has a real value the chart cannot draw. */
  state?: string;
  /** A donut segment's share of the whole, already formatted ("25%"); omitted elsewhere. */
  share?: string;
  /** Zero-based position within the series. */
  index: number;
  /** Number of marks in the series. */
  count: number;
};

/** The parts of a mark's name, with the deprecated `y` composed from `value`, `state` and `share`. */
export function markParts(parts: Omit<MarkLabelParts, "y">): MarkLabelParts {
  const { value, state, share } = parts;
  return {
    ...parts,
    y:
      value === undefined
        ? undefined
        : `${value}${state ? `, ${state}` : ""}${share ? ` (${share})` : ""}`,
  };
}

/** What `labels.gaugeValue` receives: the value and its scale, each already formatted. */
export type GaugeValueParts = {
  /** The real value, also when the gauge pins it at an end of the scale. */
  value: string;
  min: string;
  max: string;
  /** The scale starts at 0, so "60 of 100" says it all. */
  fromZero: boolean;
};

/**
 * What a summary describes. A raster `type` (worded by `labels.chartNames`),
 * a `name` for any other chart ("Heatmap"), or both: `name` wins.
 */
export type SummaryParts = (
  | { type: ChartType; name?: string }
  | { type?: undefined; name: string }
) & {
  series: number;
  /**
   * The points drawn, in the chart's full view. A missing value and a value that cannot be drawn
   * aren't points (`missing` and `cannotDraw` count them); a donut's zero is one.
   */
  points: number;
  /** How many points have no data (missing); said in the summary when there are any. */
  missing?: number;
  /** How many points cannot be drawn (a negative donut or radar value, or a radar value above an author-set `max`); said in the summary when there are any. */
  cannotDraw?: number;
  /** First and last category, or the x range, formatted. */
  x?: [string, string];
  /** Smallest and largest value, formatted. */
  y?: [string, string];
  /** The value axis's ends, formatted, when the axis doesn't include 0, and on every radar ("0" to its max). */
  yAxis?: [string, string];
  first?: string;
  last?: string;
  /** Reference lines, each already worded by `referenceLine` ("Target: 90"). */
  references?: string[];
};

/** What `labels.summary` receives: the parts, with the chart's `name` worked out. */
export type ResolvedSummaryParts = SummaryParts & {
  name: string;
  /** `labels.noData`, for a chart with no values to describe. */
  noData: string;
};

/**
 * Every string a chart generates. Pass a partial object as the `labels` prop to
 * translate or reword; anything omitted keeps its English default. Functions
 * receive `n`, an `Intl.NumberFormat` for `locale`, for counts.
 */
export type ChartLabels = {
  /** BCP 47 locale for the default `formatValue` and for counts. */
  locale: string;
  /** `aria-roledescription` of the SVG. */
  chart: string;
  showTable: string;
  hideTable: string;
  tableCaption: (title: string) => string;
  /** Appended to a dense chart's current point when it's selected. */
  selected: string;
  /** Announced (off focus) when Escape clears a selection. */
  selectionCleared: string;
  /** A value that is missing (`null`, `undefined`, `NaN`, `±Infinity`) or a map region without one: in marks, the data table, the summary and the plot. */
  noData: string;
  /** DonutChart only: centred in the empty ring when every value is 0 (and none cannot be drawn): "All values are 0". */
  allZero: string;
  /** Follows the real value of a mark that isn't drawn because the chart cannot draw it (a negative donut or radar value, or a radar value above an author-set `max`): "-20, cannot be drawn". */
  cannotDraw: string;
  /**
   * The sentence for `count` missing points, without its full stop (the summary adds it, and
   * the plot's centred text uses it as it is): "No data for 2 points"
   * Wording a term in English means rewording its sentence too; translations build
   * theirs with `Intl.PluralRules`.
   */
  noDataCount: (count: number, n: NumberFormat) => string;
  /** The sentence for `count` points that cannot be drawn, without its full stop: "1 point cannot be drawn". */
  cannotDrawCount: (count: number, n: NumberFormat) => string;
  /**
   * A gauge's value against its scale, in `aria-valuetext` only (the visible text is the value
   * alone): "60 of 100", or "45 on a scale of 20 to 100" when the scale doesn't start at 0.
   */
  gaugeValue: (parts: GaugeValueParts, n: NumberFormat) => string;
  /** Map: names of the region and marker groups, and the table's Type column. */
  regions: string;
  markers: string;
  region: string;
  marker: string;
  /** Data table column headers. Series columns use the series names. */
  categoryColumn: string;
  valueColumn: string;
  percentageColumn: string;
  periodColumn: string;
  /** First column of a LineChart with a time axis. */
  dateColumn: string;
  axisColumn: string;
  nameColumn: string;
  typeColumn: string;
  seriesColumn: string;
  labelColumn: string;
  /** Scatter x/y columns when `xLabel`/`yLabel` aren't given. */
  xColumn: string;
  yColumn: string;
  /** A reference line's text, in the SVG and the summary: "Target: 90". */
  referenceLine: (label: string, value: string) => string;
  /** The data table caption when a chart has reference lines: `caption` plus a note of them. */
  referenceNote: (caption: string, lines: string[]) => string;
  series: (name: string, count: number, n: NumberFormat) => string;
  mark: (parts: MarkLabelParts, n: NumberFormat) => string;
  /** Names of raster's chart types, for summaries ("Line chart"). */
  chartNames: Record<ChartType, string>;
  /**
   * The text summary. `name` is already worked out (from `chartNames`, or the
   * name a wrapped chart gives), so translations word it once, in `chartNames`.
   */
  summary: (parts: ResolvedSummaryParts, n: NumberFormat, labels: ChartLabels) => string;
};

const CHART_NAMES: Record<ChartType, string> = {
  line: "Line chart",
  bar: "Bar chart",
  donut: "Donut chart",
  scatter: "Scatter chart",
  radar: "Radar chart",
  map: "Map",
  sparkline: "Sparkline",
};

const englishPlurals = new Intl.PluralRules("en");
const points = (count: number, n: NumberFormat) =>
  `${n(count)} ${englishPlurals.select(count) === "one" ? "point" : "points"}`;

export const DEFAULT_LABELS: ChartLabels = {
  locale: "en",
  chart: "chart",
  showTable: "Show data table",
  hideTable: "Hide data table",
  tableCaption: (title) => `Data for ${title}`,
  selected: "selected",
  selectionCleared: "Selection cleared",
  noData: "No data",
  allZero: "All values are 0",
  cannotDraw: "cannot be drawn",
  noDataCount: (count, n) => `No data for ${points(count, n)}`,
  cannotDrawCount: (count, n) => `${points(count, n)} cannot be drawn`,
  gaugeValue: ({ value, min, max, fromZero }) =>
    fromZero ? `${value} of ${max}` : `${value} on a scale of ${min} to ${max}`,
  regions: "Regions",
  markers: "Markers",
  region: "Region",
  marker: "Marker",
  categoryColumn: "Category",
  valueColumn: "Value",
  percentageColumn: "Percentage",
  periodColumn: "Period",
  dateColumn: "Date",
  axisColumn: "Axis",
  nameColumn: "Name",
  typeColumn: "Type",
  seriesColumn: "Series",
  labelColumn: "Label",
  xColumn: "X",
  yColumn: "Y",
  referenceLine: (label, value) => `${label}: ${value}`,
  referenceNote: (caption, lines) =>
    `${caption}, with ${lines.length === 1 ? "a reference line" : "reference lines"} (${lines.join("; ")})`,
  series: (name, count, n) => `${name}, ${points(count, n)}`,
  mark: ({ series, x, value, state, share, index, count }, n) =>
    `${series ? `${series}, ` : ""}${x}${value === undefined ? "" : `: ${value}`}${state ? `, ${state}` : ""}${share ? ` (${share})` : ""}, ${n(index + 1)} of ${n(count)}`,
  chartNames: CHART_NAMES,
  summary: (
    {
      name,
      series,
      points: count,
      missing = 0,
      cannotDraw = 0,
      noData,
      x,
      y,
      yAxis,
      first,
      last,
      references = [],
    },
    n,
    labels = DEFAULT_LABELS,
  ) =>
    [
      // Only a chart whose every point is missing (or that has none) says a bare "No data".
      // Points that exist but cannot be drawn are counted below, and are not "no data".
      count === 0 && cannotDraw === 0
        ? `${[name, series > 1 && `${n(series)} series`].filter(Boolean).join(", ")}. ${noData}.`
        : `${[name, series > 1 && `${n(series)} series`, count > 0 && points(count, n)]
            .filter(Boolean)
            .join(", ")}.`,
      missing > 0 && (count > 0 || cannotDraw > 0) && `${labels.noDataCount(missing, n)}.`,
      cannotDraw > 0 && `${labels.cannotDrawCount(cannotDraw, n)}.`,
      count > 0 && x && `${x[0]} to ${x[1]}.`,
      count > 0 && y && `Values from ${y[0]} to ${y[1]}.`,
      yAxis && `Value axis from ${yAxis[0]} to ${yAxis[1]}.`,
      count > 0 && first !== undefined && `First ${first}, last ${last}.`,
      ...references.map((r) => `${r}.`),
    ]
      .filter(Boolean)
      .join(" "),
};

/**
 * The `labels` prop: any of `ChartLabels`, with `chartNames` merged (so one
 * name can be overridden on its own).
 */
export type ChartLabelOverrides = Partial<Omit<ChartLabels, "chartNames">> & {
  chartNames?: Partial<Record<ChartType, string>>;
};

export function resolveLabels(overrides?: ChartLabelOverrides): ChartLabels {
  return overrides
    ? {
        ...DEFAULT_LABELS,
        ...overrides,
        // A name left undefined (say, a missing translation) keeps its default.
        chartNames: {
          ...DEFAULT_LABELS.chartNames,
          ...Object.fromEntries(
            Object.entries(overrides.chartNames ?? {}).filter(([, name]) => name !== undefined),
          ),
        },
      }
    : DEFAULT_LABELS;
}

/** A chart's summary in `labels`' words, with its name worked out. */
export function summarize(parts: SummaryParts, labels: ChartLabels, n: NumberFormat): string {
  const name = parts.name ?? (parts.type && labels.chartNames[parts.type]) ?? labels.chart;
  return labels.summary({ ...parts, name, noData: labels.noData }, n, labels);
}

/**
 * Raster's generated summary ("Line chart, 2 series, 730 points. 1 Jan to 31
 * Dec. Values from 3 to 412."), for a chart raster doesn't draw, so it reads
 * like raster's own. Uses `labels.summary`, with counts in `labels.locale`.
 */
export function describeChart(parts: SummaryParts, labels?: ChartLabelOverrides): string {
  const resolved = resolveLabels(labels);
  return summarize(parts, resolved, numberFormatter(resolved.locale));
}

const formatters = new Map<string, NumberFormat>();

/** Cached `Intl.NumberFormat(locale).format`. */
export function numberFormatter(locale: string): NumberFormat {
  let f = formatters.get(locale);
  if (!f) {
    f = new Intl.NumberFormat(locale).format;
    formatters.set(locale, f);
  }
  return f;
}
