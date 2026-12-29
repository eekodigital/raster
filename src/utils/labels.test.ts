import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_LABELS, markParts, numberFormatter, resolveLabels, summarize } from "./labels.js";

const n = numberFormatter("en");

describe("labels", () => {
  it("has English defaults", () => {
    expect(DEFAULT_LABELS.chart).toBe("chart");
    expect(DEFAULT_LABELS.showTable).toBe("Show data table");
    expect(DEFAULT_LABELS.hideTable).toBe("Hide data table");
    expect(DEFAULT_LABELS.tableCaption("Sales")).toBe("Data for Sales");
    expect(DEFAULT_LABELS.selectionCleared).toBe("Selection cleared");
    expect(DEFAULT_LABELS.noData).toBe("No data");
    expect(DEFAULT_LABELS.cannotDraw).toBe("cannot be drawn");
  });

  it("words the state counts as sentences, plural-aware", () => {
    expect(DEFAULT_LABELS.noDataCount(1, n)).toBe("No data for 1 point");
    expect(DEFAULT_LABELS.noDataCount(2, n)).toBe("No data for 2 points");
    expect(DEFAULT_LABELS.noDataCount(1200, n)).toBe("No data for 1,200 points");
    expect(DEFAULT_LABELS.cannotDrawCount(1, n)).toBe("1 point cannot be drawn");
    expect(DEFAULT_LABELS.cannotDrawCount(3, n)).toBe("3 points cannot be drawn");
  });

  it("says how many values aren't shown, apart from the missing ones", () => {
    const base = { type: "donut", series: 1, points: 2 } as const;
    expect(summarize({ ...base, cannotDraw: 1 }, DEFAULT_LABELS, n)).toBe(
      "Donut chart, 2 points. 1 point cannot be drawn.",
    );
    expect(summarize({ ...base, missing: 1, cannotDraw: 3 }, DEFAULT_LABELS, n)).toBe(
      "Donut chart, 2 points. No data for 1 point. 3 points cannot be drawn.",
    );
  });

  it("puts the state sentences second, before where the chart runs and its values", () => {
    expect(
      summarize(
        {
          type: "line",
          series: 2,
          points: 21,
          missing: 2,
          cannotDraw: 1,
          x: ["1 January", "31 December"],
          y: ["−40", "412"],
        },
        DEFAULT_LABELS,
        n,
      ),
    ).toBe(
      "Line chart, 2 series, 21 points. No data for 2 points. 1 point cannot be drawn. 1 January to 31 December. Values from −40 to 412.",
    );
  });

  it("says a bare No data only when every point is missing", () => {
    const base = { type: "bar", series: 1, points: 0 } as const;
    expect(summarize({ ...base, missing: 3 }, DEFAULT_LABELS, n)).toBe("Bar chart. No data.");
    expect(summarize(base, DEFAULT_LABELS, n)).toBe("Bar chart. No data.");
  });

  it("never says No data for points that exist but cannot be drawn", () => {
    const base = { type: "donut", series: 1, points: 0 } as const;
    expect(summarize({ ...base, cannotDraw: 2 }, DEFAULT_LABELS, n)).toBe(
      "Donut chart. 2 points cannot be drawn.",
    );
    expect(summarize({ ...base, missing: 1, cannotDraw: 2 }, DEFAULT_LABELS, n)).toBe(
      "Donut chart. No data for 1 point. 2 points cannot be drawn.",
    );
  });

  it("leaves out the values sentences when none is drawn", () => {
    expect(
      summarize(
        { type: "donut", series: 1, points: 0, cannotDraw: 1, x: ["a", "b"], y: ["1", "2"] },
        DEFAULT_LABELS,
        n,
      ),
    ).toBe("Donut chart. 1 point cannot be drawn.");
  });

  it("uses an author's own count sentences in the summary", () => {
    const labels = {
      ...DEFAULT_LABELS,
      noDataCount: (c: number) => `Keine Daten: ${c}`,
      cannotDrawCount: (c: number) => `Nicht zeichenbar: ${c}`,
    };
    expect(
      summarize({ type: "donut", series: 1, points: 2, missing: 1, cannotDraw: 2 }, labels, n),
    ).toBe("Donut chart, 2 points. Keine Daten: 1. Nicht zeichenbar: 2.");
  });

  it("labels a mark as {series}, {x}: {y}, n of m", () => {
    expect(
      DEFAULT_LABELS.mark({ series: "Pass", x: "Feb", value: "12", index: 2, count: 12 }, n),
    ).toBe("Pass, Feb: 12, 3 of 12");
    expect(DEFAULT_LABELS.mark({ x: "Feb", value: "12", index: 0, count: 1200 }, n)).toBe(
      "Feb: 12, 1 of 1,200",
    );
    expect(DEFAULT_LABELS.mark({ x: "London", index: 1, count: 3 }, n)).toBe("London, 2 of 3");
  });

  it("composes a mark's state and share from its parts", () => {
    const name = (parts: Parameters<typeof DEFAULT_LABELS.mark>[0]) =>
      DEFAULT_LABELS.mark(parts, n);
    expect(name({ x: "Rent", value: "40", share: "25%", index: 0, count: 3 })).toBe(
      "Rent: 40 (25%), 1 of 3",
    );
    expect(
      name({
        series: "Team A",
        x: "Speed",
        value: "-20",
        state: "cannot be drawn",
        index: 1,
        count: 5,
      }),
    ).toBe("Team A, Speed: -20, cannot be drawn, 2 of 5");
    expect(
      name({
        x: "Refunds",
        value: "-20",
        state: "cannot be drawn",
        share: "0%",
        index: 2,
        count: 4,
      }),
    ).toBe("Refunds: -20, cannot be drawn (0%), 3 of 4");
  });

  it("keeps `y` as 4.1 composed it: the value, then the state, then the share", () => {
    const base = { x: "a", index: 0, count: 1 };
    expect(markParts({ ...base, value: "40", share: "25%" }).y).toBe("40 (25%)");
    expect(markParts({ ...base, value: "-20", state: "cannot be drawn" }).y).toBe(
      "-20, cannot be drawn",
    );
    expect(markParts({ ...base, value: "No data" }).y).toBe("No data");
    expect(markParts(base).y).toBeUndefined();
  });

  it("lets a translation reorder the parts of a mark", () => {
    const reordered = {
      ...DEFAULT_LABELS,
      mark: ({ x, value, state }: { x: string; value?: string; state?: string }) =>
        `${state ? `${state}: ` : ""}${value} @ ${x}`,
    };
    expect(reordered.mark({ x: "Speed", value: "-20", state: "n/a" })).toBe("n/a: -20 @ Speed");
  });

  it("labels a series with its point count", () => {
    expect(DEFAULT_LABELS.series("Pass", 1, n)).toBe("Pass, 1 point");
    expect(DEFAULT_LABELS.series("Pass", 1500, n)).toBe("Pass, 1,500 points");
  });

  it("summarises a chart", () => {
    expect(
      summarize(
        { type: "line", series: 2, points: 12, x: ["Jan", "Jun"], y: ["0", "42"] },
        DEFAULT_LABELS,
        n,
      ),
    ).toBe("Line chart, 2 series, 12 points. Jan to Jun. Values from 0 to 42.");
    expect(summarize({ type: "bar", series: 1, points: 1 }, DEFAULT_LABELS, n)).toBe(
      "Bar chart, 1 point.",
    );
    expect(
      summarize(
        { type: "sparkline", series: 1, points: 5, y: ["1", "9"], first: "3", last: "9" },
        DEFAULT_LABELS,
        n,
      ),
    ).toBe("Sparkline, 5 points. Values from 1 to 9. First 3, last 9.");
    for (const type of ["donut", "scatter", "radar", "map"] as const) {
      expect(summarize({ type, series: 1, points: 2 }, DEFAULT_LABELS, n)).toMatch(/^\w+/);
    }
  });

  it("works out the chart's name from chartNames, or takes a given name", () => {
    expect(summarize({ name: "Heatmap", series: 1, points: 3 }, DEFAULT_LABELS, n)).toBe(
      "Heatmap, 3 points.",
    );
    expect(
      summarize({ type: "bar", name: "Heatmap", series: 1, points: 3 }, DEFAULT_LABELS, n),
    ).toBe("Heatmap, 3 points.");
    // One name translated on its own; the rest keep their defaults.
    const de = resolveLabels({ chartNames: { line: "Liniendiagramm" } });
    expect(summarize({ type: "line", series: 1, points: 3 }, de, n)).toBe(
      "Liniendiagramm, 3 points.",
    );
    expect(de.chartNames.bar).toBe("Bar chart");
  });

  it("gives a custom summary the resolved name, so it never looks up the type", () => {
    const labels = resolveLabels({ summary: ({ name, points }) => `${name}: ${points}` });
    expect(summarize({ name: "Heatmap", series: 1, points: 3 }, labels, n)).toBe("Heatmap: 3");
    expect(summarize({ type: "donut", series: 1, points: 3 }, labels, n)).toBe("Donut chart: 3");
  });

  it("keeps a default chart name when an override leaves it undefined", () => {
    const labels = resolveLabels({ chartNames: { line: undefined, bar: "Balkendiagramm" } });
    expect(labels.chartNames.line).toBe("Line chart");
    expect(labels.chartNames.bar).toBe("Balkendiagramm");
  });

  it("keeps the default for any label an override leaves undefined", () => {
    const labels = resolveLabels({ noDataCount: undefined, locale: undefined, noData: "Gap" });
    expect(labels.noDataCount).toBe(DEFAULT_LABELS.noDataCount);
    expect(labels.locale).toBe(DEFAULT_LABELS.locale);
    expect(labels.noData).toBe("Gap");
    expect(labels.noDataCount(2, numberFormatter("en"))).toBe(
      DEFAULT_LABELS.noDataCount(2, numberFormatter("en")),
    );
  });

  it("falls back to the generic chart label with neither a type nor a name", () => {
    // Only reachable from plain JS or a cast: the type needs one or the other.
    const parts = { series: 1, points: 2 } as Parameters<typeof summarize>[0];
    expect(summarize(parts, DEFAULT_LABELS, n)).toBe("chart, 2 points.");
  });

  it("merges overrides over the defaults", () => {
    const labels = resolveLabels({ showTable: "Tabelle anzeigen", locale: "de" });
    expect(labels.showTable).toBe("Tabelle anzeigen");
    expect(labels.hideTable).toBe("Hide data table");
    expect(labels.locale).toBe("de");
    expect(resolveLabels()).toBe(DEFAULT_LABELS);
  });

  it("formats numbers with Intl for the locale", () => {
    expect(numberFormatter("en")(1234.5)).toBe("1,234.5");
    expect(numberFormatter("de")(1234.5)).toBe("1.234,5");
  });
});
