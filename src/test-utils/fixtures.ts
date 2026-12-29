/**
 * Awkward data, shared by every chart's tests (#219).
 *
 * A case one chart learned the hard way is tried on all of them: add a new
 * awkward case here, not as one chart's private fixture, and the invariant
 * matrix (`src/invariants.test.tsx`) runs it through every chart and mode.
 *
 * Values are typed `Value` (`number | null | undefined`): data from an API or
 * plain JavaScript can hold any of them, whatever the TypeScript types say.
 * "Missing" means `null`, `undefined`, `NaN`, `Infinity` or `-Infinity` (#186).
 */

export type Value = number | null | undefined;

/** A single series of values over `categories` categories (default: one per value). */
export type ValuesFixture = {
  values: Value[];
  /** How many categories the chart has, where it differs from `values.length`. */
  categories?: number;
  /** The names of the categories, axes or segments, where they should not be a, b, c… (the awkward `LABELS`, or repeats). */
  labels?: string[];
};

/** The five kinds of missing value. Each should give the same output (#186). */
export const MISSING_KINDS: readonly { name: string; value: Value }[] = [
  { name: "null", value: null },
  { name: "undefined", value: undefined },
  { name: "NaN", value: NaN },
  { name: "Infinity", value: Infinity },
  { name: "-Infinity", value: -Infinity },
];

/** Whether `v` is missing: not a finite number. */
export const isMissing = (v: Value): v is null | undefined => v == null || !Number.isFinite(v);

/** Ordinary and awkward present values. */
export const VALUES = {
  ordinary: { values: [12, 30, 7, 22, 15, 9] },
  withZero: { values: [12, 0, 7, 22, 15, 9] },
  allZero: { values: [0, 0, 0, 0, 0, 0] },
  flat: { values: [5, 5, 5, 5, 5, 5] },
  mixedSign: { values: [50, -40, 30, -10, 0, 20] },
  allNegative: { values: [-5, -40, -12, -30, -8, -20] },
  /** Crosses zero without touching it. */
  crossingZero: { values: [-3, -1, 2, 4] },
  single: { values: [42] },
  empty: { values: [] },
  huge: { values: [1e15, 3e15, 2.5e15, 4e15] },
  tiny: { values: [1e-9, 3e-9, 2.5e-9, 4e-9] },
  hugeAndTiny: { values: [1e15, 1e-9, 5e14, 2] },
  /** Rises and holds: a smoothed line through it must not bulge past the hold. */
  plateau: { values: [0, 100, 100, 0] },
  /** 0.1 + 0.2 is 0.30000000000000004. */
  fractional: { values: [0.1 + 0.2, 0.7, 0.1, 0.45] },
} satisfies Record<string, ValuesFixture>;

/** Missing values, gaps, and series that don't match the categories. */
export const MISSING = {
  withNull: { values: [12, null, 7, 22, 15, 9] },
  withUndefined: { values: [12, undefined, 7, 22, 15, 9] },
  withNaN: { values: [12, NaN, 7, 22, 15, 9] },
  withInfinity: { values: [12, Infinity, 7, 22, 15, 9] },
  withNegativeInfinity: { values: [12, -Infinity, 7, 22, 15, 9] },
  allMissing: { values: [null, NaN, undefined] },
  missingAtEnds: { values: [null, 30, 7, 22, 15, NaN] },
  /** 2 values over 6 categories: the last 4 are missing. */
  shortSeries: { values: [12, 30], categories: 6 },
  /** 8 values over 6 categories: the last 2 have no category (decision D3: ignored). */
  longSeries: { values: [12, 30, 7, 22, 15, 9, 40, 3], categories: 6 },
} satisfies Record<string, ValuesFixture>;

/** Category labels that are hard to fit, read or escape. */
export const LABELS = {
  latinShort: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"],
  latinLong: [
    "Operating revenue from subscriptions",
    "Professional services and consulting",
    "Hardware sales and maintenance",
    "Licensing fees from partners abroad",
    "Advertising and sponsorship income",
    "Grants, donations and other income",
  ],
  cjk: ["売上高", "営業利益", "経常利益", "純利益", "総資産", "自己資本"],
  rtlText: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو"],
  unbroken: ["Pneumonoultramicroscopicsilicovolcanoconiosis"],
  duplicate: ["North", "North", "South"],
  emptyString: ["", "b", ""],
  markup: ['<b>&"', "a < b", "x & y"],
} satisfies Record<string, string[]>;

const SIX = [12, 30, 7, 22, 15, 9];

/**
 * Names that are hard to fit, read or escape, over values to match (one per name): the labels of
 * `LABELS`, and names repeated (two "North"s, two "East"s), which must still be named apart by
 * their place, and keyed apart.
 */
export const LABELLED: Record<string, ValuesFixture> = {
  ...Object.fromEntries(
    Object.entries(LABELS).map(([name, labels]) => [
      `labels: ${name}`,
      { values: SIX.slice(0, labels.length), labels },
    ]),
  ),
  "labels: repeated": {
    values: SIX,
    labels: ["North", "North", "South", "North", "South", "South"],
  },
  "labels: repeated with a gap": {
    values: [12, null, 7, 22, null, 9],
    labels: ["East", "East", "East", "West", "West", "West"],
  },
};

/** Every value fixture, by name. */
export const VALUE_FIXTURES: Record<string, ValuesFixture> = { ...VALUES, ...MISSING, ...LABELLED };

/** Categories a, b, c… (then a1, b1…) for `count` values. */
export function categoryNames(count: number): string[] {
  return Array.from(
    { length: count },
    (_, i) => `${String.fromCharCode(97 + (i % 26))}${i >= 26 ? Math.floor(i / 26) : ""}`,
  );
}

/** The categories a fixture is drawn over. */
export const categoriesOf = (f: ValuesFixture) =>
  f.labels ?? categoryNames(f.categories ?? f.values.length);

/** Named series, as LineChart, BarChart and RadarChart take them. */
export type SeriesFixture = {
  categories: string[];
  series: { name: string; data: Value[] }[];
};

export const SERIES = {
  one: { categories: categoryNames(3), series: [{ name: "North", data: [1, 2, 3] }] },
  sameName: {
    categories: categoryNames(3),
    series: [
      { name: "Sales", data: [1, 2, 3] },
      { name: "Sales", data: [4, 5, 6] },
    ],
  },
  /** The palette repeats after eight colours. */
  nine: {
    categories: categoryNames(3),
    series: Array.from({ length: 9 }, (_, i) => ({ name: `S${i + 1}`, data: [i, i + 1, i + 2] })),
  },
  /** Stacked bars with mixed signs (#185). */
  stackedMixedSign: {
    categories: ["a", "b"],
    series: [
      { name: "N", data: [10, -20] },
      { name: "S", data: [5, -10] },
      { name: "T", data: [-5, 15] },
    ],
  },
} satisfies Record<string, SeriesFixture>;

/** `count` values of a gentle wave: for the dense threshold (200, 201) and large data (730, 10,000). */
export function longValues(count: number): number[] {
  return Array.from({ length: count }, (_, i) => Math.round(50 + 40 * Math.sin(i / 7)));
}

/** Locales whose numbers read differently: grouping, decimal mark, digits, minus sign. */
export const LOCALES = ["en", "de", "ar-EG", "ja", "fa", "sv"] as const;

/** Gauge inputs, ordinary and awkward (#222). */
export type GaugeFixture = { value: number; min?: number; max: number };

export const GAUGES = {
  ordinary: { value: 40, min: 0, max: 100 },
  atMin: { value: 0, min: 0, max: 100 },
  atMax: { value: 100, min: 0, max: 100 },
  negativeRange: { value: -20, min: -50, max: 0 },
  belowMin: { value: -10, min: 0, max: 100 },
  aboveMax: { value: 150, min: 0, max: 100 },
  nan: { value: NaN, min: 0, max: 100 },
  infinity: { value: Infinity, min: 0, max: 100 },
  minEqualsMax: { value: 50, min: 50, max: 50 },
  minAboveMax: { value: 50, min: 100, max: 0 },
} satisfies Record<string, GaugeFixture>;

/** A topology of `count` unit squares in a row, with ids `d0`, `d1`…: a map with one region per value. */
export function squaresTopology(count: number) {
  return {
    type: "Topology" as const,
    objects: {
      regions: {
        type: "GeometryCollection" as const,
        geometries: Array.from({ length: count }, (_, i) => ({
          type: "Polygon" as const,
          id: `d${i}`,
          properties: { name: `d${i}` },
          arcs: [[i]],
        })),
      },
    },
    arcs: Array.from({ length: count }, (_, i) => [
      [i * 2, 0],
      [i * 2 + 1, 0],
      [i * 2 + 1, 1],
      [i * 2, 1],
      [i * 2, 0],
    ]),
  };
}
