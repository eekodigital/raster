import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { axe } from "../../test-utils/axe.js";
import { focusedName, openTable, press, tableText, tabStops } from "../../test-utils/chart.js";
import { renderToString } from "react-dom/server";
import { timeAxis } from "../../utils/time.js";
import { SERIES as FIXTURE_SERIES, VALUES } from "../../test-utils/fixtures.js";
import {
  at,
  insidePlot,
  markNames,
  markerCentre,
  pathPoints,
  serverRender,
  sound,
  summaryText,
  tableRows,
  valueAxis,
} from "../../test-utils/invariants.js";
import { eachMissing } from "../../test-utils/known.js";
import { LineChart } from "./LineChart.js";
import type { LineSeries, ReferenceLine } from "./LineChart.js";

const SAME = FIXTURE_SERIES.sameName;

const SERIES = [{ name: "Assessed", data: [10, 25, 40, 60, 86] }];
const CATEGORIES = ["Week 1", "Week 2", "Week 3", "Week 4", "Week 5"];
const MULTI = [
  { name: "Pass", data: [5, 10, 15] },
  { name: "Fail", data: [1, 2, 3] },
];
const MONTHS = ["Jan", "Feb", "Mar"];

describe("LineChart structure", () => {
  it("is a figure named by its visible title and described by a summary", () => {
    render(<LineChart series={MULTI} categories={MONTHS} title="Results" />);
    const figure = screen.getByRole("figure", { name: "Results" });
    const summary = document.getElementById(figure.getAttribute("aria-describedby")!);
    expect(summary?.textContent).toBe(
      "Line chart, 2 series, 6 points. Jan to Mar. Values from 1 to 15.",
    );
    expect(screen.getByText("Results")).toBeTruthy();
  });

  it("renders the SVG as a chart group and each series as a group", () => {
    const { container } = render(<LineChart series={MULTI} categories={MONTHS} title="Results" />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("role")).toBe("group");
    expect(svg.getAttribute("aria-roledescription")).toBe("chart");
    screen.getByRole("group", { name: "Pass, 3 points" });
    screen.getByRole("group", { name: "Fail, 3 points" });
    expect(container.innerHTML).not.toMatch(/graphics-/);
  });

  it("labels static marks as images: {series}, {x}: {y}, n of m", () => {
    render(<LineChart series={SERIES} categories={CATEGORIES} title="Progress" />);
    screen.getByRole("img", { name: "Week 1: 10, 1 of 5" });
    screen.getByRole("img", { name: "Week 5: 86, 5 of 5" });
    expect(screen.queryAllByRole("button", { name: /Assessed/ })).toHaveLength(0);
  });

  it("makes marks toggle buttons when selectable", () => {
    const onSelect = vi.fn();
    render(
      <LineChart series={SERIES} categories={CATEGORIES} title="Progress" onSelect={onSelect} />,
    );
    const mark = screen.getByRole("button", { name: "Week 3: 40, 3 of 5" });
    expect(mark.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(mark);
    expect(mark.getAttribute("aria-pressed")).toBe("true");
    expect(onSelect).toHaveBeenCalledWith({ series: 0, point: 2 });
    fireEvent.click(mark);
    expect(mark.getAttribute("aria-pressed")).toBe("false");
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it("fires onMarkClick and makes marks buttons", () => {
    const onClick = vi.fn();
    render(
      <LineChart series={SERIES} categories={CATEGORIES} title="Click" onMarkClick={onClick} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Week 3: 40, 3 of 5" }));
    expect(onClick).toHaveBeenCalledWith({
      index: { series: 0, point: 2 },
      value: 40,
      datum: undefined,
    });
  });

  it("follows a controlled selection", () => {
    const { rerender } = render(
      <LineChart
        series={SERIES}
        categories={CATEGORIES}
        title="P"
        selectedIndex={null}
        onSelect={() => {}}
      />,
    );
    const mark = () => screen.getByRole("button", { name: /Week 2/ });
    expect(mark().getAttribute("aria-pressed")).toBe("false");
    rerender(
      <LineChart
        series={SERIES}
        categories={CATEGORIES}
        title="P"
        selectedIndex={{ series: 0, point: 1 }}
        onSelect={() => {}}
      />,
    );
    expect(mark().getAttribute("aria-pressed")).toBe("true");
    expect(mark().hasAttribute("data-selected")).toBe(true);
    expect(screen.getByRole("button", { name: /Week 1/ }).hasAttribute("data-dimmed")).toBe(true);
  });

  it("doesn't point marks at the tooltip with aria-describedby", () => {
    const { container } = render(<LineChart series={SERIES} categories={CATEGORIES} title="P" />);
    expect(container.querySelector("[aria-describedby^='chart-tooltip']")).toBeNull();
    const mark = screen.getByRole("img", { name: /Week 2/ });
    fireEvent.mouseEnter(mark);
    const tip = container.querySelector(".raster-tooltip")!;
    expect(tip.textContent).toBe("Week 2: 25, 2 of 5");
    expect(tip.getAttribute("aria-hidden")).toBe("true");
    fireEvent.mouseLeave(mark);
  });

  it("draws a different marker shape per series", () => {
    render(<LineChart series={MULTI} categories={MONTHS} title="Results" />);
    const a = screen.getByRole("img", { name: /^Pass, Jan/ }).getAttribute("d");
    const b = screen.getByRole("img", { name: /^Fail, Jan/ }).getAttribute("d");
    expect(a).toMatch(/a/); // circle arcs
    expect(b).toMatch(/^M[^a]+Z$/); // square
  });

  it("renders a legend with marker shapes for multi-series only", () => {
    const { container, rerender } = render(
      <LineChart series={MULTI} categories={MONTHS} title="Results" />,
    );
    expect(container.querySelectorAll(".raster-legend__marker")).toHaveLength(2);
    rerender(<LineChart series={SERIES} categories={CATEGORIES} title="P" />);
    expect(container.querySelector(".raster-legend")).toBeNull();
  });

  it("formats numbers with Intl by default", () => {
    render(
      <LineChart
        series={[{ name: "Views", data: [1200, 3400] }]}
        categories={["A", "B"]}
        title="V"
      />,
    );
    screen.getByRole("img", { name: "A: 1,200, 1 of 2" });
  });

  it("takes generated strings and the locale from labels", () => {
    render(
      <LineChart
        series={[{ name: "Aufrufe", data: [1200, 3400] }]}
        categories={["A", "B"]}
        title="V"
        labels={{
          locale: "de",
          chart: "Diagramm",
          showTable: "Tabelle anzeigen",
          tableCaption: (t) => `Daten für ${t}`,
          mark: ({ series, x, y, index, count }) =>
            `${series ? `${series}, ` : ""}${x}: ${y}, ${index + 1} von ${count}`,
        }}
      />,
    );
    screen.getByRole("img", { name: "A: 1.200, 1 von 2" });
    fireEvent.click(screen.getByText("Tabelle anzeigen", { selector: "summary" }));
    screen.getByRole("table", { name: "Daten für V" });
  });
});

describe("LineChart data table", () => {
  it("is a disclosure with a caption, scoped headers and formatted values", () => {
    render(
      <LineChart series={MULTI} categories={MONTHS} title="Results" formatValue={(v) => `${v}%`} />,
    );
    const table = openTable();
    expect(screen.getByRole("table", { name: "Data for Results" })).toBe(table);
    expect(tableText(table)).toEqual([
      ["Period", "Pass", "Fail"],
      ["Jan", "5%", "1%"],
      ["Feb", "10%", "2%"],
      ["Mar", "15%", "3%"],
    ]);
    expect(table.querySelector("th[scope=row]")?.textContent).toBe("Jan");
  });

  it("can be visually hidden instead", () => {
    render(
      <LineChart series={SERIES} categories={CATEGORIES} title="P" dataTable="visually-hidden" />,
    );
    expect(document.querySelector("details")).toBeNull();
    expect(screen.getByRole("table", { name: "Data for P" }).classList).toContain("raster-sr-only");
  });
});

describe("LineChart keyboard", () => {
  const mark = (name: RegExp) => screen.getByRole("img", { name });

  it("has one tab stop that follows arrow keys", () => {
    render(<LineChart series={MULTI} categories={MONTHS} title="R" />);
    expect(tabStops()).toEqual(["Pass, Jan: 5, 1 of 3"]);
    press(mark(/^Pass, Jan/), "ArrowRight");
    expect(focusedName()).toBe("Pass, Feb: 10, 2 of 3");
    expect(tabStops()).toEqual(["Pass, Feb: 10, 2 of 3"]);
    press(mark(/^Pass, Feb/), "ArrowDown");
    expect(focusedName()).toBe("Fail, Feb: 2, 2 of 3");
    press(mark(/^Fail, Feb/), "ArrowUp");
    expect(focusedName()).toBe("Pass, Feb: 10, 2 of 3");
    press(mark(/^Pass, Feb/), "End");
    expect(focusedName()).toBe("Pass, Mar: 15, 3 of 3");
    press(mark(/^Pass, Mar/), "Home");
    expect(focusedName()).toBe("Pass, Jan: 5, 1 of 3");
    press(mark(/^Pass, Jan/), "PageDown");
    expect(focusedName()).toBe("Pass, Mar: 15, 3 of 3");
    press(mark(/^Pass, Mar/), "PageUp");
    expect(focusedName()).toBe("Pass, Jan: 5, 1 of 3");
  });

  it("toggles selection with Enter and Space, and Escape clears it within the chart", () => {
    const onSelect = vi.fn();
    const outer = vi.fn();
    render(
      <div onKeyDown={outer}>
        <LineChart series={MULTI} categories={MONTHS} title="R" onSelect={onSelect} />
      </div>,
    );
    const feb = screen.getByRole("button", { name: /^Pass, Feb/ });
    press(feb, "Enter");
    expect(feb.getAttribute("aria-pressed")).toBe("true");
    press(feb, " ");
    expect(feb.getAttribute("aria-pressed")).toBe("false");
    press(feb, "Enter");
    outer.mockClear();
    press(feb, "Escape");
    expect(feb.getAttribute("aria-pressed")).toBe("false");
    expect(outer).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("Selection cleared");
    // Escape elsewhere on the page doesn't touch the chart.
    press(feb, "Enter");
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(feb.getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps the tooltip for the selected mark on blur", () => {
    const { container } = render(
      <LineChart series={SERIES} categories={CATEGORIES} title="P" onSelect={() => {}} />,
    );
    const m = screen.getByRole("button", { name: /Week 2/ });
    fireEvent.focus(m);
    fireEvent.click(m);
    fireEvent.blur(m);
    fireEvent.mouseLeave(m);
    expect(container.querySelector(".raster-tooltip")?.hasAttribute("data-visible")).toBe(true);
  });

  it("dismisses the tooltip with Escape, including a pinned one, without leaving the chart", () => {
    const outer = vi.fn();
    const { container } = render(
      <div onKeyDown={outer}>
        <LineChart series={SERIES} categories={CATEGORIES} title="P" onSelect={() => {}} />
      </div>,
    );
    const tip = () => container.querySelector(".raster-tooltip")!.hasAttribute("data-visible");
    const m = screen.getByRole("button", { name: /Week 2/ });
    // Hover/focus tooltip (WCAG 1.4.13: dismissible without moving focus).
    fireEvent.mouseEnter(m);
    expect(tip()).toBe(true);
    press(m, "Escape");
    expect(tip()).toBe(false);
    expect(outer).not.toHaveBeenCalled();
    // Pinned by a selection: Escape clears both.
    fireEvent.focus(m);
    fireEvent.click(m);
    fireEvent.blur(m);
    expect(tip()).toBe(true);
    press(m, "Escape");
    expect(tip()).toBe(false);
    expect(m.getAttribute("aria-pressed")).toBe("false");
    // Nothing left to dismiss: Escape passes through.
    press(m, "Escape");
    expect(outer).toHaveBeenCalledTimes(1);
  });
});

describe("LineChart sizing", () => {
  it("sizes the plot box in CSS from height", () => {
    const { container } = render(
      <LineChart series={SERIES} categories={CATEGORIES} title="P" height={180} />,
    );
    const plot = container.querySelector<HTMLElement>(".raster-chart__plot")!;
    expect(plot.style.height).toBe("180px");
    expect(container.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 720 180");
  });

  it("accepts aspectRatio instead of height", () => {
    const { container } = render(
      <LineChart series={SERIES} categories={CATEGORIES} title="P" aspectRatio={4} />,
    );
    const plot = container.querySelector<HTMLElement>(".raster-chart__plot")!;
    expect(plot.style.aspectRatio).toMatch(/^4/);
    expect(container.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 720 180");
  });
});

describe("LineChart category labels", () => {
  it("thin so they don't overlap at phone widths, keeping the first and last", () => {
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    const { container } = render(
      <LineChart
        series={[{ name: "A", data: [1, 2, 3, 4, 5, 6] }]}
        categories={["Week 1", "Week 2", "Week 3", "Week 4", "Week 5", "Week 6"]}
        title="T"
      />,
    );
    width.mockRestore();
    expect(
      [...container.querySelectorAll(".raster-chart__tick")]
        .map((t) => t.textContent)
        .filter((t) => t?.startsWith("Week")),
    ).toEqual(["Week 1", "Week 3", "Week 6"]);
  });
});

describe("LineChart drawing", () => {
  it("renders grid lines per the grid prop", () => {
    const { container, rerender } = render(
      <LineChart series={SERIES} categories={CATEGORIES} grid="both" title="G" />,
    );
    const count = () => container.querySelectorAll("line.raster-chart__grid").length;
    expect(count()).toBeGreaterThan(5);
    rerender(<LineChart series={SERIES} categories={CATEGORIES} grid="vertical" title="G" />);
    expect(count()).toBe(5);
    rerender(<LineChart series={SERIES} categories={CATEGORIES} grid="none" title="G" />);
    expect(count()).toBe(0);
  });

  it("renders an area path under the line", () => {
    const { container } = render(
      <LineChart series={SERIES} categories={CATEGORIES} area title="A" />,
    );
    expect(container.querySelectorAll(".raster-line__area")).toHaveLength(1);
  });

  it('renders a smooth curve when curve="smooth"', () => {
    const { container } = render(
      <LineChart series={SERIES} categories={CATEGORIES} curve="smooth" area title="S" />,
    );
    // One cubic per segment, none straight.
    const d = container.querySelector(".raster-line__line")!.getAttribute("d")!;
    expect(d.match(/C/g)).toHaveLength(CATEGORIES.length - 1);
    expect(d).not.toContain("L");
  });

  it("stacks areas, linear and smooth", () => {
    for (const curve of ["linear", "smooth"] as const) {
      const { container, unmount } = render(
        <LineChart series={MULTI} categories={MONTHS} stacked area curve={curve} title="S" />,
      );
      expect(container.querySelectorAll(".raster-line__area")).toHaveLength(2);
      // Stacked marks keep the original (unstacked) values in their labels.
      screen.getByRole("img", { name: "Fail, Mar: 3, 3 of 3" });
      unmount();
    }
  });

  it("closes stacked smooth areas along the series below, right to left", () => {
    const { container } = render(
      <LineChart series={MULTI} categories={MONTHS} stacked area curve="smooth" title="S" />,
    );
    // Fail (stacked on Pass, drawn first) runs out left to right, then back from the right.
    const d = container.querySelector(".raster-line__area")!.getAttribute("d")!;
    const back = /\sL ([\d.]+) /.exec(d)!;
    expect(Number(back[1])).toBe(686);
  });

  it("renders axis titles", () => {
    render(
      <LineChart series={SERIES} categories={CATEGORIES} title="P" xLabel="Week" yLabel="Count" />,
    );
    expect(screen.getByText("Week")).toBeTruthy();
    expect(screen.getByText("Count")).toBeTruthy();
  });

  it("anchors the first and last visible labels so they don't extend past the plot", () => {
    const { container } = render(<LineChart series={SERIES} categories={CATEGORIES} title="E" />);
    const texts = Array.from(container.querySelectorAll("svg text"));
    expect(texts.find((t) => t.textContent === "Week 1")?.getAttribute("text-anchor")).toBe(
      "start",
    );
    expect(texts.find((t) => t.textContent === "Week 5")?.getAttribute("text-anchor")).toBe("end");
  });

  it("omits empty-string categories from the axis so consumers can decimate", () => {
    const data = Array.from({ length: 10 }, (_, i) => i);
    const decimated = data.map((_, i) => (i % 5 === 0 ? `D${i}` : ""));
    const { container } = render(
      <LineChart series={[{ name: "Series", data }]} categories={decimated} title="Sparse" />,
    );
    const texts = Array.from(container.querySelectorAll("svg text")).map((el) => el.textContent);
    expect(texts).toContain("D0");
    expect(texts).toContain("D5");
    expect(texts.some((t) => /^D[1-46-9]$/.test(t ?? ""))).toBe(false);
  });

  describe("x-axis ticks", () => {
    const DAYS = Array.from({ length: 30 }, (_, i) => `2026-09-${String(i + 1).padStart(2, "0")}`);
    const DATA = [{ name: "Visitors", data: DAYS.map((_, i) => i * 10) }];
    const ticksOf = (root: Element) =>
      [...root.querySelectorAll("text.raster-chart__tick")]
        .filter((t) => t.getAttribute("y") !== null && !t.hasAttribute("dy"))
        .map((t) => [t.textContent, t.getAttribute("text-anchor")]);

    it("thins ticks with xTickFilter but keeps full categories in point names and the table", () => {
      const { container } = render(
        <LineChart
          series={DATA}
          categories={DAYS}
          title="Visits"
          xTickFilter={(i) => i % 7 === 0}
        />,
      );
      expect(ticksOf(container).map(([t]) => t)).toEqual([
        "2026-09-01",
        "2026-09-08",
        "2026-09-15",
        "2026-09-22",
        "2026-09-29",
      ]);
      // A point whose tick is hidden still has its x value.
      screen.getByRole("img", { name: "2026-09-02: 10, 2 of 30" });
      const rows = tableText(openTable());
      expect(rows[2]).toEqual(["2026-09-02", "10"]);
    });

    it("formats tick text with formatXTick, and hides ticks it returns '' for", () => {
      const { container } = render(
        <LineChart
          series={DATA}
          categories={DAYS}
          title="Visits"
          xTickFilter={() => true}
          formatXTick={(c, i) => (i % 10 === 0 ? c.slice(8) : "")}
        />,
      );
      expect(ticksOf(container).map(([t]) => t)).toEqual(["01", "11", "21"]);
      screen.getByRole("img", { name: "2026-09-11: 100, 11 of 30" });
    });

    it("anchors only the true first and last categories to the plot edges", () => {
      const { container } = render(
        <LineChart
          series={DATA}
          categories={DAYS}
          title="Visits"
          xTickFilter={(i) => i % 7 === 0}
        />,
      );
      // 2026-09-29 is the last *visible* tick but not the last category: it centres.
      expect(ticksOf(container)).toEqual([
        ["2026-09-01", "start"],
        ["2026-09-08", "middle"],
        ["2026-09-15", "middle"],
        ["2026-09-22", "middle"],
        ["2026-09-29", "middle"],
      ]);
    });

    it("always labels the last category when thinning automatically", () => {
      const { container } = render(
        <LineChart series={DATA} categories={DAYS} title="Visits" xLabelMinSpacing={100} />,
      );
      const ticks = ticksOf(container);
      expect(ticks[0]).toEqual(["2026-09-01", "start"]);
      expect(ticks.at(-1)).toEqual(["2026-09-30", "end"]);
      expect(ticks.slice(1, -1).every(([, a]) => a === "middle")).toBe(true);
      expect(ticks.length).toBeLessThan(10);
    });

    it("centres a lone category", () => {
      const { container } = render(
        <LineChart series={[{ name: "One", data: [3] }]} categories={["Only"]} title="One" />,
      );
      expect(ticksOf(container)).toEqual([["Only", "middle"]]);
    });
  });

  it("handles a single point and no data", () => {
    const { container } = render(
      <LineChart series={[{ name: "One", data: [3] }]} categories={["Only"]} title="One" />,
    );
    screen.getByRole("img", { name: "Only: 3, 1 of 1" });
    const { container: empty } = render(<LineChart series={[]} categories={[]} title="Empty" />);
    expect(empty.querySelector("svg")).toBeTruthy();
    expect(container).toBeTruthy();
  });
});

describe("LineChart axe", () => {
  it("has no violations when static", async () => {
    const { container } = render(<LineChart series={MULTI} categories={MONTHS} title="R" />);
    openTable();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no violations when interactive and selected", async () => {
    const { container } = render(
      <LineChart series={MULTI} categories={MONTHS} title="R" onSelect={() => {}} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Pass, Feb/ }));
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("LineChart with a time axis", () => {
  const VIEWS = [{ name: "Views", data: [10, 20, 30] }];
  const DATES = ["2026-10-01", "2026-10-02", "2026-10-04"];
  const GB = { locale: "en-GB" };
  /** x of each point, from its marker path (a circle starts 3.5 left of centre). */
  const pointXs = (root: Element) =>
    [...root.querySelectorAll(".raster-line__point")].map(
      (p) => Number(/^M([\d.-]+)/.exec(p.getAttribute("d")!)![1]) + 3.5,
    );

  it("spaces points by elapsed time, not index", () => {
    const { container } = render(
      <LineChart series={VIEWS} xAxis={timeAxis(DATES)} title="Views" labels={GB} />,
    );
    // Plot is 720 - 34 = 686 wide over 3 days.
    expect(pointXs(container).map(Math.round)).toEqual([0, 229, 686]);
  });

  it("names points, the summary and the table with formatted dates", () => {
    render(<LineChart series={VIEWS} xAxis={timeAxis(DATES)} title="Views" labels={GB} />);
    screen.getByRole("img", { name: "2 October 2026: 20, 2 of 3" });
    const figure = screen.getByRole("figure", { name: "Views" });
    expect(document.getElementById(figure.getAttribute("aria-describedby")!)?.textContent).toBe(
      "Line chart, 3 points. 1 October 2026 to 4 October 2026. Values from 10 to 30.",
    );
    expect(tableText(openTable())).toEqual([
      ["Date", "Views"],
      ["1 October 2026", "10"],
      ["2 October 2026", "20"],
      ["4 October 2026", "30"],
    ]);
  });

  it("draws calendar ticks, anchoring labels at the plot edges, with grid lines at ticks", () => {
    const { container } = render(
      <LineChart
        series={VIEWS}
        xAxis={timeAxis(DATES)}
        title="Views"
        labels={GB}
        grid="vertical"
      />,
    );
    const ticks = [...container.querySelectorAll("text.raster-chart__tick")]
      .filter((t) => !t.hasAttribute("dy"))
      .map((t) => [t.textContent, t.getAttribute("text-anchor")]);
    expect(ticks).toEqual([
      ["1 Oct", "start"],
      ["2 Oct", "middle"],
      ["3 Oct", "middle"],
      ["4 Oct", "end"],
    ]);
    expect(container.querySelectorAll("line.raster-chart__grid")).toHaveLength(4);
  });

  it("gives formatXTick each date tick's original index, after xTickFilter", () => {
    const seen: number[] = [];
    render(
      <LineChart
        series={VIEWS}
        xAxis={timeAxis(DATES)}
        labels={GB}
        title="Views"
        xTickFilter={(i) => i % 2 === 0}
        formatXTick={(text, i) => (seen.push(i), text)}
      />,
    );
    // Ticks 0–3 (1–4 Oct); the filter keeps 0 and 2, and formatXTick sees those indices.
    expect(seen.slice(-2)).toEqual([0, 2]);
  });

  it("filters and formats date ticks with xTickFilter and formatXTick", () => {
    const { container } = render(
      <LineChart
        series={VIEWS}
        xAxis={timeAxis(DATES)}
        labels={GB}
        title="Views"
        xTickFilter={(i) => i % 2 === 0}
        formatXTick={(text) => text.toUpperCase()}
      />,
    );
    const ticks = [...container.querySelectorAll("text.raster-chart__tick")]
      .filter((t) => !t.hasAttribute("dy"))
      .map((t) => t.textContent);
    // Daily ticks 1–4 Oct, every other one kept, then formatted.
    expect(ticks).toEqual(["1 OCT", "3 OCT"]);
  });

  it("breaks the line and area where a point is missing at the interval", () => {
    const x = timeAxis(["2026-10-01", "2026-10-02", "2026-10-04", "2026-10-05"], {
      interval: "day",
    });
    for (const curve of ["linear", "smooth"] as const) {
      const { container, unmount } = render(
        <LineChart
          series={[
            { name: "A", data: [1, 2, 3, 4] },
            { name: "B", data: [1, 1, 1, 1] },
          ]}
          xAxis={x}
          area
          stacked
          curve={curve}
          title="Gaps"
        />,
      );
      for (const line of container.querySelectorAll(".raster-line__line"))
        expect(line.getAttribute("d")!.match(/M/g)).toHaveLength(2);
      for (const area of container.querySelectorAll(".raster-line__area"))
        expect(area.getAttribute("d")!.match(/Z/g)).toHaveLength(2);
      unmount();
    }
    // Without an interval, the same data joins up.
    const { container } = render(
      <LineChart series={VIEWS} xAxis={timeAxis(DATES)} title="Joined" />,
    );
    expect(
      container.querySelector(".raster-line__line")!.getAttribute("d")!.match(/M/g),
    ).toHaveLength(1);
  });

  it("keeps one tab stop and moves point by point across gaps", () => {
    const { container } = render(
      <LineChart
        series={VIEWS}
        xAxis={timeAxis(DATES, { interval: "day" })}
        title="Views"
        labels={GB}
      />,
    );
    expect(tabStops(container)).toEqual(["1 October 2026: 10, 1 of 3"]);
    press(screen.getByRole("img", { name: /1 of 3/ }), "ArrowRight");
    expect(focusedName()).toBe("2 October 2026: 20, 2 of 3");
    press(document.activeElement!, "ArrowRight");
    expect(focusedName()).toBe("4 October 2026: 30, 3 of 3");
    press(document.activeElement!, "Home");
    expect(focusedName()).toBe("1 October 2026: 10, 1 of 3");
  });

  it("server-renders the summary, table, names and one tab stop", () => {
    const html = renderToString(
      <LineChart
        series={VIEWS}
        xAxis={timeAxis(DATES, { interval: "day" })}
        title="Views"
        labels={GB}
      />,
    );
    expect(html).toContain("1 October 2026 to 4 October 2026. Values from 10 to 30.");
    expect(html).toContain('aria-label="4 October 2026: 30, 3 of 3"');
    expect(html).toContain('<th scope="row">2 October 2026</th>');
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
  });

  it("has no axe violations", async () => {
    const { container } = render(
      <LineChart
        series={VIEWS}
        xAxis={timeAxis(DATES, { interval: "day" })}
        title="Views"
        onSelect={() => {}}
      />,
    );
    openTable();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("LineChart dense mode", () => {
  const big = (n: number, name = "Views") => ({
    name,
    data: Array.from({ length: n }, (_, i) => 100 + (i % 10)),
  });
  const days = (n: number) => Array.from({ length: n }, (_, i) => `Day ${i + 1}`);
  const slider = () => screen.getByRole("slider") as HTMLInputElement;
  const valueText = () => slider().getAttribute("aria-valuetext");

  it("switches on above 200 points, or as set by `dense`", () => {
    const { unmount } = render(<LineChart series={[big(201)]} categories={days(201)} title="V" />);
    expect(slider().getAttribute("aria-label")).toBe("Views");
    expect(screen.queryAllByRole("img", { name: /Views, Day/ })).toHaveLength(0);
    unmount();
    const cases: [number, boolean | number | undefined, boolean][] = [
      [200, undefined, false],
      [300, false, false],
      [10, true, true],
      [60, 50, true],
      [40, 50, false],
    ];
    for (const [count, dense, expected] of cases) {
      const r = render(
        <LineChart series={[big(count)]} categories={days(count)} dense={dense} title="V" />,
      );
      expect(screen.queryAllByRole("slider")).toHaveLength(expected ? 1 : 0);
      r.unmount();
    }
  });

  it("is one focusable control that names the current point", () => {
    const { container } = render(
      <LineChart series={[big(300)]} categories={days(300)} title="V" />,
    );
    const plot = container.querySelector(".raster-chart__plot")!;
    expect(plot.querySelectorAll("input, [tabindex]")).toHaveLength(1);
    expect(slider().value).toBe("0");
    expect(slider().max).toBe("299");
    expect(valueText()).toBe("Day 1: 100, 1 of 300");
  });

  it("moves with the keyboard: arrows, Home/End, PageUp/PageDown, and ↑/↓ between series", () => {
    render(<LineChart series={[big(300), big(250, "Visits")]} categories={days(300)} title="V" />);
    const key = (k: string) => fireEvent.keyDown(slider(), { key: k });
    slider().focus();
    key("ArrowRight");
    expect(valueText()).toBe("Views, Day 2: 101, 2 of 300");
    key("PageDown");
    expect(valueText()).toBe("Views, Day 12: 101, 12 of 300");
    key("PageUp");
    key("ArrowLeft");
    expect(valueText()).toBe("Views, Day 1: 100, 1 of 300");
    key("End");
    expect(valueText()).toBe("Views, Day 300: 109, 300 of 300");
    key("ArrowDown");
    expect(slider().getAttribute("aria-label")).toBe("Visits");
    // A short series has a stop, saying No data, for each category it lacks: positions match the table.
    expect(valueText()).toBe("Visits, Day 300: No data, 300 of 300");
    key("ArrowUp");
    key("Home");
    expect(valueText()).toBe("Views, Day 1: 100, 1 of 300");
  });

  it("follows value changes from assistive technology (e.g. iOS swipes)", () => {
    render(<LineChart series={[big(300)]} categories={days(300)} title="V" />);
    fireEvent.change(slider(), { target: { value: "4" } });
    expect(valueText()).toBe("Day 5: 104, 5 of 300");
  });

  it("shows a marker and tooltip on focus, and hides them on blur", () => {
    const { container } = render(
      <LineChart series={[big(300)]} categories={days(300)} title="V" />,
    );
    const marker = () => container.querySelector(".raster-line__marker");
    expect(marker()).toBeNull();
    fireEvent.focus(slider());
    expect(marker()?.closest(".raster-line__overlay")?.getAttribute("aria-hidden")).toBe("true");
    expect(marker()?.hasAttribute("data-focused")).toBe(true);
    expect(container.querySelectorAll(".raster-tooltip")).toHaveLength(1);
    expect(
      container
        .querySelector(".raster-line__overlay + .raster-tooltip")
        ?.hasAttribute("data-visible"),
    ).toBe(true);
    fireEvent.blur(slider());
    expect(marker()).toBeNull();
  });

  it("selects with Enter or Space when interactive, and says so in the value", () => {
    const onSelect = vi.fn();
    const onMarkClick = vi.fn();
    const { container } = render(
      <LineChart
        series={[big(300)]}
        categories={days(300)}
        title="V"
        onSelect={onSelect}
        onMarkClick={onMarkClick}
      />,
    );
    fireEvent.keyDown(slider(), { key: "ArrowRight" });
    fireEvent.keyDown(slider(), { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith({ series: 0, point: 1 });
    expect(onMarkClick).toHaveBeenCalledWith({
      index: { series: 0, point: 1 },
      value: 101,
      datum: undefined,
    });
    expect(valueText()).toBe("Day 2: 101, 2 of 300, selected");
    expect(container.querySelector(".raster-line__marker[data-selected]")).toBeTruthy();
    fireEvent.keyDown(slider(), { key: "Escape" });
    expect(valueText()).toBe("Day 2: 101, 2 of 300");
    expect(screen.getByRole("status").textContent).toBe("Selection cleared");
  });

  it("ignores Enter when static", () => {
    render(<LineChart series={[big(300)]} categories={days(300)} title="V" />);
    fireEvent.keyDown(slider(), { key: "Enter" });
    expect(valueText()).toBe("Day 1: 100, 1 of 300");
  });

  it("tracks the nearest point under the pointer, and selects it on click", () => {
    const onSelect = vi.fn();
    const { container } = render(
      <LineChart
        series={[big(300), { name: "Low", data: Array(300).fill(0) }]}
        categories={days(300)}
        title="V"
        onSelect={onSelect}
      />,
    );
    const hit = container.querySelector(".raster-line__hit")!;
    expect(hit.closest(".raster-line__overlay")?.getAttribute("aria-hidden")).toBe("true");
    // happy-dom rects are at 0,0: the plot starts after the 33 px left margin
    // (fitting "120"). Point 150 of 300 sits at 150 / 299 × 679 ≈ 341 px; y near
    // the top is the Views line.
    fireEvent.pointerMove(hit, { clientX: 33 + 341, clientY: 20 });
    expect(container.querySelector(".raster-line__marker")).toBeTruthy();
    fireEvent.click(hit, { clientX: 33 + 341, clientY: 20 });
    expect(onSelect).toHaveBeenCalledWith({ series: 0, point: 150 });
    // Near the bottom, the Low series is nearer.
    fireEvent.click(hit, { clientX: 33 + 341, clientY: 150 });
    expect(onSelect).toHaveBeenLastCalledWith({ series: 1, point: 150 });
    fireEvent.pointerLeave(hit);
    expect(container.querySelector(".raster-line__marker:not([data-selected])")).toBeNull();
  });

  it("keeps the tooltip a moment after the pointer leaves, so it can be hovered (WCAG 1.4.13)", () => {
    vi.useFakeTimers();
    try {
      const { container } = render(
        <LineChart series={[big(300)]} categories={days(300)} title="V" />,
      );
      const hit = container.querySelector(".raster-line__hit")!;
      const tip = () => container.querySelector(".raster-line__overlay + .raster-tooltip")!;
      fireEvent.pointerMove(hit, { clientX: 33 + 341, clientY: 20 });
      expect(tip().hasAttribute("data-visible")).toBe(true);
      // Leaving the plot doesn't hide it at once.
      fireEvent.pointerLeave(hit);
      expect(tip().hasAttribute("data-visible")).toBe(true);
      // Reaching the tooltip keeps it open.
      act(() => void vi.advanceTimersByTime(100));
      fireEvent.mouseEnter(tip());
      act(() => void vi.advanceTimersByTime(1000));
      expect(tip().hasAttribute("data-visible")).toBe(true);
      // Leaving the tooltip hides it after the delay.
      fireEvent.mouseLeave(tip());
      expect(tip().hasAttribute("data-visible")).toBe(true);
      act(() => void vi.advanceTimersByTime(1000));
      expect(tip().hasAttribute("data-visible")).toBe(false);
      // Without going to the tooltip, it hides after the delay too.
      fireEvent.pointerMove(hit, { clientX: 33 + 341, clientY: 20 });
      fireEvent.pointerLeave(hit);
      act(() => void vi.advanceTimersByTime(1000));
      expect(tip().hasAttribute("data-visible")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("finds the point under the pointer from the SVG's box when it has no screen transform", () => {
    const onSelect = vi.fn();
    const { container } = render(
      <LineChart
        series={[big(300), { name: "Low", data: Array(300).fill(0) }]}
        categories={days(300)}
        title="V"
        onSelect={onSelect}
      />,
    );
    const hit = container.querySelector<SVGRectElement>(".raster-line__hit")!;
    const svg = hit.ownerSVGElement!;
    // No getScreenCTM (as in an old browser or a detached SVG): the SVG sits at (10, 5) on the page.
    Object.defineProperty(svg, "getScreenCTM", { value: undefined, configurable: true });
    svg.getBoundingClientRect = () => ({ left: 10, top: 5 }) as DOMRect;
    fireEvent.click(hit, { clientX: 10 + 33 + 341, clientY: 5 + 20 });
    expect(onSelect).toHaveBeenCalledWith({ series: 0, point: 150 });
    fireEvent.click(hit, { clientX: 10 + 33 + 341, clientY: 5 + 150 });
    expect(onSelect).toHaveBeenLastCalledWith({ series: 1, point: 150 });
  });

  it("keeps pointer and keyboard apart: hovering doesn't move the slider, blur keeps the hover", () => {
    const { container } = render(
      <LineChart series={[big(300)]} categories={days(300)} title="V" />,
    );
    const hit = container.querySelector(".raster-line__hit")!;
    fireEvent.focus(slider());
    fireEvent.pointerMove(hit, { clientX: 33 + 341, clientY: 20 });
    expect(valueText()).toBe("Day 1: 100, 1 of 300");
    // The focused point and the hovered point both show.
    expect(container.querySelectorAll(".raster-line__marker")).toHaveLength(2);
    fireEvent.blur(slider());
    expect(container.querySelectorAll(".raster-line__marker")).toHaveLength(1);
  });

  it("gives an empty series a stop for each category, saying No data", () => {
    render(
      <LineChart
        series={[{ name: "Empty", data: [] }, big(300, "Visits")]}
        categories={days(300)}
        title="V"
      />,
    );
    expect(slider().getAttribute("aria-label")).toBe("Empty");
    expect(valueText()).toBe("Empty, Day 1: No data, 1 of 300");
  });

  it("announces selection changes in the live region", () => {
    render(<LineChart series={[big(300)]} categories={days(300)} title="V" onSelect={() => {}} />);
    fireEvent.keyDown(slider(), { key: "Enter" });
    expect(screen.getByRole("status").textContent).toBe("Day 1: 100, 1 of 300, selected");
    fireEvent.keyDown(slider(), { key: " " });
    expect(screen.getByRole("status").textContent).toBe("Selection cleared");
  });

  it("doesn't re-render the chart while hovering", () => {
    // A full render formats every table row; hovering should only name the hovered point.
    const format = vi.fn((v: number) => String(v));
    const { container } = render(
      <LineChart series={[big(300)]} categories={days(300)} title="V" formatValue={format} />,
    );
    const hit = container.querySelector(".raster-line__hit")!;
    format.mockClear();
    for (const clientX of [100, 200, 300, 400])
      fireEvent.pointerMove(hit, { clientX, clientY: 20 });
    expect(format.mock.calls.length).toBeLessThan(20);
  });

  it("draws straight, compact, downsampled lines with no per-point marks", () => {
    const { container } = render(
      <LineChart series={[big(5000)]} categories={days(5000)} curve="smooth" area title="V" />,
    );
    const d = container.querySelector(".raster-line__line")!.getAttribute("d")!;
    expect(d).not.toMatch(/[CL]/);
    expect(d).not.toMatch(/\.\d\d/);
    // At most four points (first, lowest, highest, last) per pixel column of the plot.
    expect(d.split(" ").length / 2).toBeLessThanOrEqual(4 * 663);
    expect(container.querySelectorAll(".raster-line__point")).toHaveLength(0);
    expect(container.querySelector(".raster-line__area")).toBeTruthy();
  });

  it("dots points a gap leaves on their own", () => {
    const dates = Array.from({ length: 300 }, (_, i) =>
      Date.UTC(2026, 0, 1 + i + (i >= 150 ? 1 : 0) + (i >= 151 ? 1 : 0)),
    );
    const { container } = render(
      <LineChart series={[big(300)]} xAxis={timeAxis(dates, { interval: "day" })} title="V" />,
    );
    expect(
      container.querySelector(".raster-line__line")!.getAttribute("d")!.match(/M/g),
    ).toHaveLength(3);
    expect(container.querySelector(".raster-line__dots")?.getAttribute("d")).toMatch(/^M/);
  });

  it("server-renders small HTML: one control, the summary and the table", () => {
    const html = renderToString(
      <LineChart series={[big(1000)]} categories={days(1000)} title="V" />,
    );
    const svg = html.slice(html.indexOf("<svg"), html.indexOf("</svg>") + 6);
    expect(svg.length).toBeLessThan(20_000);
    expect(html.match(/<input/g)).toHaveLength(1);
    expect(html).not.toMatch(/tabindex="0"/);
    expect(html).toContain('aria-valuetext="Day 1: 100, 1 of 1,000"');
    expect(html).toContain("Line chart, 1,000 points.");
    expect(html.match(/<tr>/g)).toHaveLength(1001);
  });

  it("has no axe violations, static and interactive", async () => {
    // `dense` forces the same markup on a short series, keeping axe quick.
    const { container, unmount } = render(
      <LineChart series={[big(20)]} categories={days(20)} dense title="V" />,
    );
    openTable();
    expect(await axe(container)).toHaveNoViolations();
    unmount();
    const r = render(
      <LineChart series={[big(20)]} categories={days(20)} dense title="V" onSelect={() => {}} />,
    );
    fireEvent.keyDown(slider(), { key: "Enter" });
    expect(await axe(r.container)).toHaveNoViolations();
  });
});

describe("LineChart yRange option", () => {
  const raw = (v: number) => String(v);

  /**
   * The value axis as drawn: tick values with their y, the plot height, every
   * line vertex's y and every marker's centre y.
   */
  function axis(container: HTMLElement) {
    const ticks = [...container.querySelectorAll("g[transform^='translate(0,']")]
      .filter((g) => g.querySelector("text.raster-chart__tick"))
      .map((g) => ({
        value: Number(g.querySelector("text")!.textContent),
        y: Number(/translate\(0, ([-\d.e]+)\)/.exec(g.getAttribute("transform")!)![1]),
      }));
    const plotHeight = Number(
      container.querySelector("line.raster-chart__axis")!.getAttribute("y1"),
    );
    const pointYs = [...container.querySelectorAll("path.raster-line__line")].flatMap((p) =>
      [...p.getAttribute("d")!.matchAll(/[ML] ([-\d.e]+) ([-\d.e]+)/g)].map((m) => Number(m[2])),
    );
    // Series 1's markers are circles: "M{x - r} {y}a…". A value that isn't
    // finite has no place, so it's left out.
    const markerYs = [...container.querySelectorAll("[data-series='1'] > .raster-line__point")]
      .map((p) => Number(/^M\S+ (\S+)a/.exec(p.getAttribute("d")!)![1]))
      .filter(Number.isFinite);
    const values = ticks.map((t) => t.value);
    return {
      ticks,
      values,
      plotHeight,
      pointYs,
      markerYs,
      lo: Math.min(...values),
      hi: Math.max(...values),
    };
  }

  const draw = (
    props: Partial<{
      yRange: "zero" | "data";
      height: number;
      dataTable: "none";
      area: boolean;
      stacked: boolean;
      grid: "horizontal" | "none";
      series: LineSeries[];
      categories: string[];
      referenceLines: ReferenceLine[];
    }>,
  ) =>
    render(
      <LineChart
        series={[{ name: "Price", data: [10000, 10500, 11200, 12500] }]}
        categories={["a", "b", "c", "d"]}
        formatValue={raw}
        title="Prices"
        {...props}
      />,
    ).container;

  /** Every vertex and marker is in the plot, and there are some to check. */
  const inside = (a: ReturnType<typeof axis>) => {
    expect(a.pointYs.length).toBeGreaterThan(0);
    for (const y of [...a.pointYs, ...a.markerYs]) {
      expect(y).toBeGreaterThanOrEqual(-1e-6);
      expect(y).toBeLessThanOrEqual(a.plotHeight + 1e-6);
    }
  };

  /**
   * Every vertex and marker is at least a twentieth of the plot's height off
   * the axis line and the top gridline (7.6 px at the default height).
   */
  const clear = (a: ReturnType<typeof axis>) => {
    inside(a);
    const room = a.plotHeight / 20;
    for (const y of [...a.pointYs, ...a.markerYs]) {
      expect(y).toBeGreaterThanOrEqual(room - 1e-6);
      expect(y).toBeLessThanOrEqual(a.plotHeight - room + 1e-6);
    }
  };

  it('pins today\'s domain: yRange omitted and yRange="zero" both start at 0', () => {
    const omitted = axis(draw({}));
    const explicit = axis(draw({ yRange: "zero" }));
    expect(omitted.values).toEqual([0, 2000, 4000, 6000, 8000, 10000, 12000, 14000]);
    expect(explicit.values).toEqual(omitted.values);
    expect(explicit.ticks.map((t) => t.y)).toEqual(omitted.ticks.map((t) => t.y));
    expect(axis(draw({ series: [{ name: "x", data: [-30, 10, 40] }] })).values).toEqual([
      -40, -20, 0, 20, 40,
    ]);
  });

  it('fits the domain to the data with yRange="data", clear of the axis line and top gridline', () => {
    // 10,000 and 12,500 fall on ticks, so each end gets more room.
    const a = axis(draw({ yRange: "data" }));
    expect(a.values).toEqual([9000, 10000, 11000, 12000, 13000]);
    clear(a);
  });

  it("gives room below a low point near a tick (10,010 on a 10,000 axis)", () => {
    const a = axis(
      draw({ yRange: "data", series: [{ name: "P", data: [10010, 11000, 12300, 11800] }] }),
    );
    expect(a.values).toEqual([9500, 10000, 10500, 11000, 11500, 12000, 12500]);
    clear(a);
  });

  it("spans the lowest to the highest value across all series", () => {
    const a = axis(
      draw({
        yRange: "data",
        series: [
          { name: "A", data: [100, 101, 102] },
          { name: "B", data: [120, 125, 130] },
        ],
        categories: ["a", "b", "c"],
      }),
    );
    expect(a.values).toEqual([90, 100, 110, 120, 130, 140]);
    clear(a);
  });

  it("puts a flat series on the middle gridline, two ticks either side", () => {
    const a = axis(
      draw({
        yRange: "data",
        series: [{ name: "Flat", data: [5000, 5000, 5000] }],
        categories: ["a", "b", "c"],
      }),
    );
    expect(a.values).toEqual([4000, 4500, 5000, 5500, 6000]);
    const middle = a.ticks.find((t) => t.value === 5000)!.y;
    expect(a.pointYs.every((y) => Math.abs(y - middle) < 1e-6)).toBe(true);
    clear(a);
  });

  it("gives all-zero data and a single point the same kind of span", () => {
    expect(
      axis(draw({ yRange: "data", series: [{ name: "Z", data: [0, 0] }], categories: ["a", "b"] }))
        .values,
    ).toEqual([-1, -0.5, 0, 0.5, 1]);
    const one = axis(
      draw({ yRange: "data", series: [{ name: "One", data: [1.1] }], categories: ["a"] }),
    );
    expect(one.values).toEqual([0.9, 1, 1.1, 1.2, 1.3]);
    expect(one.pointYs).toHaveLength(1);
    clear(one);
  });

  it("draws no value axis for no data, and for data with no finite values", () => {
    expect(axis(draw({ yRange: "data", series: [], categories: [] })).values).toEqual([]);
    const container = draw({
      yRange: "data",
      series: [{ name: "Gaps", data: [NaN, NaN] }],
      categories: ["a", "b"],
    });
    expect(axis(container).values).toEqual([]);
    expect(container.querySelector("[transform*='NaN']")).toBeNull();
  });

  it("ignores values that aren't finite, as the default axis does", () => {
    const container = draw({
      yRange: "data",
      series: [{ name: "I", data: [100, Infinity, 104, NaN, 115] }],
      categories: ["a", "b", "c", "d", "e"],
    });
    expect(axis(container).values).toEqual(
      axis(
        draw({
          yRange: "data",
          series: [{ name: "F", data: [100, 104, 115] }],
          categories: ["a", "b", "c"],
        }),
      ).values,
    );
    expect(container.querySelector("[transform*='NaN']")).toBeNull();
  });

  it("includes negative values and data that crosses zero", () => {
    const neg = axis(
      draw({
        yRange: "data",
        series: [{ name: "N", data: [-50, -42, -45] }],
        categories: ["a", "b", "c"],
      }),
    );
    expect(neg.values).toEqual([-52, -50, -48, -46, -44, -42, -40]);
    clear(neg);
    const cross = axis(
      draw({
        yRange: "data",
        series: [{ name: "C", data: [-300, -120, 0, 90, 200] }],
        categories: ["a", "b", "c", "d", "e"],
      }),
    );
    expect(cross.values).toEqual([-400, -200, 0, 200, 400]);
    clear(cross);
  });

  it("stops at 0 when the data does: the axis never crosses it unless the data does", () => {
    const a = axis(
      draw({
        yRange: "data",
        series: [{ name: "P", data: [0, 40, 86] }],
        categories: ["a", "b", "c"],
      }),
    );
    expect(a.lo).toBe(0);
    inside(a);
  });

  it("keeps small fractional values distinguishable", () => {
    const a = axis(
      draw({
        yRange: "data",
        series: [{ name: "S", data: [0.0101, 0.0125, 0.011] }],
        categories: ["a", "b", "c"],
      }),
    );
    // 0.0101 is too near the 0.01 tick and 0.0125 is one, so both ends get room.
    expect(a.values).toEqual([0.009, 0.01, 0.011, 0.012, 0.013]);
    clear(a);
  });

  it("keeps tiny and huge-magnitude spans inside the plot, with unique ticks", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const data of [
      [0.01899254506, 0.01899254512, 0.01899254498],
      [-2.18e-11, 8.36e-11],
      [1e-12, 2e-12],
      [1e15, 1e15 + 3],
      [0.00001, 0.00003],
    ]) {
      const a = axis(
        draw({ yRange: "data", series: [{ name: "T", data }], categories: data.map(String) }),
      );
      expect(new Set(a.values).size, String(data)).toBe(a.values.length);
      expect(a.values.length, String(data)).toBeGreaterThanOrEqual(3);
      // The axis ends are labelled.
      expect(a.ticks.find((t) => t.value === a.lo)?.y, String(data)).toBeCloseTo(a.plotHeight);
      expect(a.ticks.find((t) => t.value === a.hi)?.y, String(data)).toBeCloseTo(0);
      inside(a);
    }
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("still reaches reference lines, inside the plot", () => {
    const container = draw({ yRange: "data", referenceLines: [{ value: 9000, label: "Floor" }] });
    const a = axis(container);
    expect(a.lo).toBeLessThanOrEqual(9000);
    expect(a.hi).toBeGreaterThanOrEqual(12500);
    const y = Number(container.querySelector(".raster-chart__reference-line")!.getAttribute("y1"));
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(a.plotHeight);
  });

  it('ignores yRange="data" for an area: its size must show the value', () => {
    expect(axis(draw({ yRange: "data", area: true })).values).toEqual(
      axis(draw({ area: true })).values,
    );
    expect(axis(draw({ yRange: "data", area: true })).lo).toBe(0);
  });

  it('ignores yRange="data" when stacked: every band\'s thickness must show its value', () => {
    const stack = {
      stacked: true,
      series: [
        { name: "A", data: [100, 110] },
        { name: "B", data: [50, 60] },
      ],
      categories: ["a", "b"],
    };
    const fitted = axis(draw({ ...stack, yRange: "data" }));
    expect(fitted.values).toEqual(axis(draw(stack)).values);
    expect(fitted.lo).toBe(0);
    expect(fitted.hi).toBeGreaterThanOrEqual(170);
  });

  it("names marks by their real value and says where a fitted axis starts", () => {
    draw({ yRange: "data" });
    screen.getByRole("img", { name: /^a: 10000/ });
    const figure = screen.getByRole("figure");
    expect(document.getElementById(figure.getAttribute("aria-describedby")!)?.textContent).toBe(
      "Line chart, 4 points. a to d. Values from 10000 to 12500. Value axis from 9000 to 13000.",
    );
  });

  it("doesn't mention the axis in the summary when it includes 0", () => {
    const summary = () =>
      document.getElementById(screen.getByRole("figure").getAttribute("aria-describedby")!)
        ?.textContent;
    const cases: { yRange?: "data"; series?: LineSeries[] }[] = [
      {},
      // Fitted, but the axis stops at 0 or crosses it: nothing is cut off.
      { yRange: "data", series: [{ name: "P", data: [0, 3, 7] }] },
      { yRange: "data", series: [{ name: "C", data: [-8, 3, 12] }] },
    ];
    for (const props of cases) {
      cleanup();
      const a = axis(draw({ ...props, categories: ["a", "b", "c"] }));
      expect(a.lo <= 0 && a.hi >= 0).toBe(true);
      expect(summary()).not.toMatch(/axis/);
    }
  });

  it("gives the same data the same axis at any size", () => {
    for (const data of [
      [1012, 1018, 1009, 1024, 1031, 1027, 1036],
      [0.971, 0.984, 0.99],
      [10010, 11000, 12300, 11800],
    ]) {
      const at = (height: number) => {
        cleanup();
        const a = axis(
          draw({
            yRange: "data",
            height,
            series: [{ name: "P", data }],
            categories: data.map(String),
          }),
        );
        clear(a);
        return a.values;
      };
      expect(at(400), String(data)).toEqual(at(100));
    }
  });

  it("draws the gridline at 0 solid where a fitted axis crosses 0", () => {
    const cross = draw({
      yRange: "data",
      series: [{ name: "C", data: [-8, 3, 12] }],
      categories: ["a", "b", "c"],
    });
    expect(cross.querySelectorAll(".raster-chart__grid--zero")).toHaveLength(1);
    const a = axis(cross);
    const tick = cross.querySelector(".raster-chart__grid--zero")!.parentElement!;
    expect(tick.getAttribute("transform")).toBe(
      `translate(0, ${a.ticks.find((t) => t.value === 0)!.y})`,
    );
  });
});

describe("LineChart lineStyle option", () => {
  const styled: LineSeries[] = [
    { name: "Buy", data: [5, 10, 15], lineStyle: "dashed" },
    { name: "Sell", data: [1, 2, 3], lineStyle: "dotted" },
    { name: "Mid", data: [3, 4, 5] },
    { name: "Low", data: [0, 1, 1], lineStyle: "solid" },
  ];
  const lines = (c: HTMLElement) => [...c.querySelectorAll("path.raster-line__line")];
  const swatches = (c: HTMLElement) => [...c.querySelectorAll("svg.raster-legend__swatch line")];

  it("marks each styled line with a modifier; the stylesheet draws the pattern", () => {
    const { container } = render(<LineChart series={styled} categories={MONTHS} title="D" />);
    expect(lines(container).map((l) => l.getAttribute("class"))).toEqual([
      "raster-line__line raster-line__line--dashed",
      "raster-line__line raster-line__line--dotted",
      "raster-line__line",
      // "solid" is the same as unset, so it keeps the forced-colours pattern.
      "raster-line__line",
    ]);
    const [buy, sell, mid, low] = lines(container).map((l) => l.getAttribute("style") ?? "");
    // Dashed and dotted lines carry no inline dash array to fight the pattern.
    expect(buy).not.toMatch(/stroke-dasharray/);
    expect(sell).not.toMatch(/stroke-dasharray/);
    // Solid lines keep their draw-in length.
    expect(mid).toMatch(/stroke-dasharray: \d/);
    expect(low).toMatch(/stroke-dasharray: \d/);
  });

  it("treats an unknown lineStyle (from plain JS) as unset", () => {
    const { container } = render(
      <LineChart
        series={[{ name: "A", data: [1, 2, 3], lineStyle: "dashdot" as "dashed" }]}
        categories={MONTHS}
        title="S"
      />,
    );
    expect(lines(container)[0].getAttribute("class")).toBe("raster-line__line");
    expect(lines(container)[0].getAttribute("style")).toMatch(/stroke-dasharray: \d/);
  });

  it("repeats each line style in the legend swatch, beside the series marker", () => {
    const { container } = render(<LineChart series={styled} categories={MONTHS} title="D" />);
    expect(swatches(container).map((l) => l.getAttribute("class"))).toEqual([
      "raster-legend__line raster-legend__line--dashed",
      "raster-legend__line raster-legend__line--dotted",
      "raster-legend__line",
      "raster-legend__line",
    ]);
    // Wide enough for a whole period after the marker, for every series.
    for (const svg of container.querySelectorAll("svg.raster-legend__swatch"))
      expect(svg.getAttribute("width")).toBe("32");
    expect(container.querySelectorAll(".raster-legend__marker")).toHaveLength(4);
  });

  it("keeps the 16 px legend swatch when every series is solid", () => {
    const { container } = render(
      <LineChart
        series={MULTI.map((s) => ({ ...s, lineStyle: "solid" as const }))}
        categories={MONTHS}
        title="S"
      />,
    );
    const plain = render(<LineChart series={MULTI} categories={MONTHS} title="S" />).container;
    expect(container.querySelector(".raster-legend")!.innerHTML).toBe(
      plain.querySelector(".raster-legend")!.innerHTML,
    );
    for (const svg of container.querySelectorAll("svg.raster-legend__swatch"))
      expect(svg.getAttribute("width")).toBe("16");
  });

  it('draws "solid" exactly as unset', () => {
    const solid = render(
      <LineChart
        series={MULTI.map((s) => ({ ...s, lineStyle: "solid" as const }))}
        categories={MONTHS}
        title="S"
      />,
    ).container.innerHTML;
    cleanup();
    const unset = render(<LineChart series={MULTI} categories={MONTHS} title="S" />).container
      .innerHTML;
    // Ids differ between renders; nothing else may.
    const strip = (html: string) => html.replace(/(id|aria-\w+|for)="[^"]*"/g, "");
    expect(strip(solid)).toBe(strip(unset));
  });

  it("styles dense lines too, with the same legend", () => {
    const data = Array.from({ length: 300 }, (_, i) => i);
    const { container } = render(
      <LineChart
        series={[
          { name: "A", data, lineStyle: "dashed" },
          { name: "B", data },
        ]}
        categories={data.map(String)}
        title="Dense"
      />,
    );
    expect(lines(container)[0].getAttribute("class")).toBe(
      "raster-line__line raster-line__line--dense raster-line__line--dashed",
    );
    expect(swatches(container)[0].getAttribute("class")).toBe(
      "raster-legend__line raster-legend__line--dashed",
    );
  });

  it("widens a dense chart's legend, whose lines have no markers, with no lineStyle", () => {
    const data = Array.from({ length: 300 }, (_, i) => i);
    const { container } = render(
      <LineChart
        series={[
          { name: "A", data },
          { name: "B", data },
        ]}
        categories={data.map(String)}
        title="Dense"
      />,
    );
    for (const svg of container.querySelectorAll("svg.raster-legend__swatch"))
      expect(svg.getAttribute("width")).toBe("32");
  });

  it("has no axe violations", async () => {
    const { container } = render(<LineChart series={styled} categories={MONTHS} title="D" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("LineChart value axis", () => {
  /** The value axis's tick values, and whether anything was placed at NaN. */
  const axis = (container: HTMLElement) => ({
    values: [...container.querySelectorAll("g[transform^='translate(0,']")]
      .filter((g) => g.querySelector("text.raster-chart__tick"))
      .map((g) => Number(g.querySelector("text")!.textContent)),
    nan: container.querySelector("[transform*='NaN']") !== null,
  });
  const draw = (data: number[], props: { dataTable?: "none"; yRange?: "data" } = {}) =>
    render(
      <LineChart
        series={[{ name: "P", data }]}
        categories={data.map(String)}
        formatValue={String}
        title="P"
        {...props}
      />,
    ).container;

  it("leaves values that aren't finite out of the range", () => {
    const a = axis(draw([100, Infinity, 104, NaN, 115]));
    cleanup();
    expect(a.values).toEqual(axis(draw([100, 104, 115])).values);
    expect(a.nan).toBe(false);
  });

  it("draws very long series on either axis without spreading them into arguments", () => {
    // Math.min(...values) throws a RangeError above about 125,000 values.
    const data = Array.from({ length: 140_000 }, (_, i) => 1000 + (i % 97));
    // No data table: 140,000 rows would exhaust happy-dom's memory.
    expect(axis(draw(data, { dataTable: "none" })).values).toEqual([
      0, 200, 400, 600, 800, 1000, 1200,
    ]);
    cleanup();
    expect(axis(draw(data, { dataTable: "none", yRange: "data" })).values).toEqual([
      980, 1000, 1020, 1040, 1060, 1080, 1100, 1120,
    ]);
  });

  it("draws the gridline at 0 solid when the axis crosses 0", () => {
    const zeroLine = (c: HTMLElement) => c.querySelectorAll(".raster-chart__grid--zero");
    const cross = draw([-30, 10, 40]);
    expect(zeroLine(cross)).toHaveLength(1);
    expect(cross.querySelector(".raster-chart__grid--zero")!.parentElement!.textContent).toBe("0");
    cleanup();
    // At the bottom, 0 is the axis line itself.
    expect(zeroLine(draw([10, 20, 30]))).toHaveLength(0);
    cleanup();
    // No gridlines, no zero line.
    expect(
      zeroLine(
        render(
          <LineChart
            series={[{ name: "x", data: [-30, 10, 40] }]}
            categories={["a", "b", "c"]}
            grid="none"
            title="G"
          />,
        ).container,
      ),
    ).toHaveLength(0);
  });
});

// Known bugs, written red first (#219). Each `it.fails` names its issue and
// flips when the fix lands: then make it a plain `it`.
describe("LineChart missing values (#186)", () => {
  const FIVE = ["a", "b", "c", "d", "e"];
  const abc = (missing: number) =>
    serverRender(
      <LineChart
        title="T"
        categories={["a", "b", "c"]}
        series={[{ name: "s", data: [1, missing, 3] }]}
      />,
    );
  const gap = (missing: number, props: Partial<React.ComponentProps<typeof LineChart>> = {}) =>
    serverRender(
      <LineChart
        title="T"
        categories={FIVE}
        series={[{ name: "s", data: [1, 2, missing, 4, 5] }]}
        {...(props as object)}
      />,
    );
  const d = (root: Element, selector = ".raster-line__line") =>
    root.querySelector(selector)!.getAttribute("d")!;
  /** Markers with a shape drawn. */
  const drawnMarkers = (root: Element) =>
    [...root.querySelectorAll(".raster-line__point")].filter((m) => m.getAttribute("d"));

  eachMissing("is sound", undefined, (m) => {
    expect(sound(abc(m))).toEqual([]);
  });

  eachMissing("says No data in the table", undefined, (m) => {
    expect(tableRows(abc(m))[1]).toEqual(["b", "No data"]);
  });

  eachMissing("never names it as 0, NaN or ∞", undefined, (m) => {
    for (const name of markNames(abc(m))) expect(name).not.toMatch(/: 0,|NaN|∞/);
  });

  eachMissing("leaves it out of the summary", undefined, (m) => {
    expect(summaryText(abc(m))).toBe(
      "Line chart, 2 points. No data for 1 point. a to c. Values from 1 to 3.",
    );
  });

  eachMissing("breaks the line at it", undefined, (m) => {
    const runs = d(gap(m)).split("M").filter(Boolean);
    expect(runs).toHaveLength(2);
    for (const run of runs) expect(pathPoints(`M${run}`)).toHaveLength(2);
  });

  eachMissing("draws no marker for it", undefined, (m) => {
    const markers = drawnMarkers(gap(m)).map((el) => el.getAttribute("aria-label"));
    expect(markers).toEqual(["a: 1, 1 of 5", "b: 2, 2 of 5", "d: 4, 4 of 5", "e: 5, 5 of 5"]);
  });

  // Decision D1: the keyboard stops on it and says "No data".
  eachMissing("stops on it and says No data", undefined, (m) => {
    render(
      <LineChart title="T" categories={FIVE} series={[{ name: "s", data: [1, 2, m, 4, 5] }]} />,
    );
    press(screen.getByRole("img", { name: /a: 1, 1 of 5$/ }), "ArrowRight");
    press(document.activeElement!, "ArrowRight");
    expect(focusedName()).toMatch(/c: No data, 3 of 5$/);
  });

  eachMissing("closes one area per run", undefined, (m) => {
    const area = d(gap(m, { area: true }), ".raster-line__area");
    expect(area.match(/Z/g)).toHaveLength(2);
  });

  eachMissing("breaks a smooth curve, with nothing drawn across the gap", undefined, (m) => {
    const root = gap(m, { curve: "smooth" });
    expect(sound(root)).toEqual([]);
    const line = d(root);
    expect(line.match(/M/g)).toHaveLength(2);
    const xs = drawnMarkers(root).map((el) => markerCentre(el.getAttribute("d")!).x);
    const [bx, dx] = [xs[1], xs[2]];
    // Markers and the line share a group, so their x values compare directly.
    for (const { x } of pathPoints(line))
      expect(x > bx + 0.5 && x < dx - 0.5, `${x} is in the gap`).toBe(false);
  });

  // Decision D2: a missing value counts as nothing; the series above rest on what's present.
  eachMissing("stacks the next series on what is present", undefined, (m) => {
    const root = serverRender(
      <LineChart
        title="T"
        stacked
        categories={["a", "b", "c"]}
        series={[
          { name: "s", data: [1, m, 3] },
          { name: "t", data: [4, 5, 6] },
        ]}
      />,
    );
    expect(sound(root)).toEqual([]);
    const tb = drawnMarkers(root).find((el) => el.getAttribute("aria-label")!.startsWith("t, b:"))!;
    expect(markerCentre(tb.getAttribute("d")!).y + at(tb, "y", "y")).toBeCloseTo(
      valueAxis(root)!.posOf(5),
      0,
    );
  });

  eachMissing("dense: is sound, and dots a point the gap leaves alone", undefined, (m) => {
    const root = serverRender(
      <LineChart
        title="T"
        dense
        categories={["a", "b", "c", "d"]}
        series={[{ name: "s", data: [1, m, 3, 4] }]}
      />,
    );
    expect(sound(root)).toEqual([]);
    expect(root.querySelector(".raster-line__dots")).not.toBeNull();
  });

  describe("No data label in a gap", () => {
    const labelsOf = (root: Element) => [...root.querySelectorAll("text.raster-line__gap")];
    const plotWidthOf = (root: Element) =>
      Number(root.querySelector("line.raster-chart__axis")!.getAttribute("x2"));
    const markerX = (el: Element) => markerCentre(el.getAttribute("d")!).x + at(el, "x", "x");
    const markerY = (el: Element) => markerCentre(el.getAttribute("d")!).y + at(el, "y", "y");
    const markerOf = (root: Element, name: RegExp) =>
      drawnMarkers(root).find((m) => name.test(m.getAttribute("aria-label")!))!;
    const line = (data: (number | null)[], name = "s") => ({ name, data });
    const cats = (n: number) => Array.from({ length: n }, (_, i) => `c${i}`);

    it("centres a small No data between the points before and after the gap", () => {
      const root = serverRender(
        <LineChart title="T" categories={FIVE} series={[line([1, 2, null, 4, 5])]} />,
      );
      const [label] = labelsOf(root);
      expect(labelsOf(root)).toHaveLength(1);
      expect(label.textContent).toBe("No data");
      expect(label.getAttribute("aria-hidden")).toBe("true");
      expect(label.getAttribute("text-anchor")).toBe("middle");
      expect(label.getAttribute("class")).toContain("raster-chart__tick");
      const [before, after] = [markerOf(root, /^b:/), markerOf(root, /^d:/)];
      expect(at(label, "x", "x")).toBeCloseTo((markerX(before) + markerX(after)) / 2, 0);
      // In the plot, clear of the axis labels below it.
      expect(at(label, "y", "y")).toBeLessThan(
        at(root.querySelector("line.raster-chart__axis")!, "y1", "y"),
      );
      expect(sound(root)).toEqual([]);
      expect(insidePlot(root)).toEqual([]);
    });

    it("centres it over the missing categories at the start and the end", () => {
      const root = serverRender(
        <LineChart
          title="T"
          categories={cats(6)}
          series={[line([null, null, 3, 4, null, null])]}
        />,
      );
      const w = plotWidthOf(root);
      const [first, last] = labelsOf(root);
      expect(labelsOf(root)).toHaveLength(2);
      // Categories 0 and 1 sit at 0 and w / 5; 4 and 5 at 4w / 5 and w.
      expect(at(first, "x", "x")).toBeCloseTo(
        at(root.querySelector("line.raster-chart__axis")!, "x1", "x") + w / 10,
        0,
      );
      expect(at(last, "x", "x")).toBeCloseTo(
        at(root.querySelector("line.raster-chart__axis")!, "x1", "x") + (9 * w) / 10,
        0,
      );
    });

    it("keeps a label for a single missing end category inside the plot", () => {
      const root = serverRender(
        <LineChart title="T" categories={cats(6)} series={[line([null, 2, 3, 4, 5, 6])]} />,
      );
      const [label] = labelsOf(root);
      expect(label).toBeDefined();
      const w = plotWidthOf(root);
      const x = at(label, "x", "x") - at(root.querySelector("line.raster-chart__axis")!, "x1", "x");
      expect(x - (7 * 7) / 2).toBeGreaterThanOrEqual(0);
      expect(x + (7 * 7) / 2).toBeLessThanOrEqual(w / 5);
    });

    it("says it once when several series are missing the same place", () => {
      const root = serverRender(
        <LineChart
          title="T"
          categories={cats(6)}
          series={[line([1, 2, null, null, 5, 6], "a"), line([2, 3, null, null, 6, 7], "b")]}
        />,
      );
      expect(labelsOf(root)).toHaveLength(1);
    });

    it("keeps different gaps' labels apart", () => {
      const root = serverRender(
        <LineChart
          title="T"
          categories={cats(8)}
          series={[line([1, 2, null, 4, 5, 6, 7, 8], "a"), line([2, 3, 4, 5, 6, null, 8, 9], "b")]}
        />,
      );
      expect(labelsOf(root)).toHaveLength(2);
    });

    it("keeps clear of another series' line", () => {
      const root = serverRender(
        <LineChart
          title="T"
          categories={FIVE}
          series={[line([50, 60, null, 40, 50], "a"), line([0, 0, 0, 0, 0], "b")]}
        />,
      );
      const [label] = labelsOf(root);
      const y = at(label, "y", "y");
      const lineY = markerY(markerOf(root, /^b, c:/));
      // The text sits above the baseline of the flat line, not on it.
      expect(Math.abs(y - lineY)).toBeGreaterThan(12);
    });

    it("turns the label to read upwards when the gap is too narrow for the words", () => {
      const root = serverRender(
        <LineChart
          title="T"
          categories={cats(60)}
          series={[line(Array.from({ length: 60 }, (_, i) => (i === 30 ? null : i)))]}
        />,
      );
      const [label] = labelsOf(root);
      expect(label.getAttribute("transform")).toMatch(/^rotate\(-90/);
      expect(sound(root)).toEqual([]);
    });

    it("leaves the label out when there is no room at all", () => {
      const root = serverRender(
        <LineChart
          title="T"
          dense={false}
          categories={cats(200)}
          series={[line(Array.from({ length: 200 }, (_, i) => (i === 100 ? null : i)))]}
        />,
      );
      expect(labelsOf(root)).toHaveLength(0);
    });

    it("draws none when every value is missing (one centred No data instead), or nothing is missing", () => {
      const all = serverRender(
        <LineChart title="T" categories={FIVE} series={[line([null, null, null, null, null])]} />,
      );
      expect(labelsOf(all)).toHaveLength(0);
      const none = serverRender(
        <LineChart title="T" categories={FIVE} series={[line([1, 2, 3, 4, 5])]} />,
      );
      expect(labelsOf(none)).toHaveLength(0);
    });
  });

  it("reads No data for the values a short series lacks", () => {
    const root = serverRender(
      <LineChart
        title="T"
        categories={["a", "b", "c"]}
        series={[
          { name: "s", data: [1, 2, 3] },
          { name: "t", data: [4] },
        ]}
      />,
    );
    expect(sound(root)).toEqual([]);
    expect(tableRows(root)).toEqual([
      ["a", "1", "4"],
      ["b", "2", "No data"],
      ["c", "3", "No data"],
    ]);
  });

  it("stacks on a short series soundly", () => {
    const root = serverRender(
      <LineChart
        title="T"
        stacked
        area
        categories={["a", "b", "c"]}
        series={[
          { name: "s", data: [1] },
          { name: "t", data: [4, 5, 6] },
        ]}
      />,
    );
    expect(sound(root)).toEqual([]);
  });

  it("draws nothing, soundly, when every value is missing", () => {
    const root = serverRender(
      <LineChart
        title="T"
        categories={["a", "b", "c"]}
        series={[{ name: "s", data: [null, NaN, undefined] as (number | null)[] }]}
      />,
    );
    expect(sound(root)).toEqual([]);
    expect(drawnMarkers(root)).toHaveLength(0);
  });

  // Decision D3: values beyond the categories are ignored, with a development warning.
  it("ignores values beyond the categories, and warns in development", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const root = serverRender(
      <LineChart
        title="T"
        categories={["a", "b", "c"]}
        series={[{ name: "s", data: [1, 2, 3, 4, 5] }]}
      />,
    );
    expect(insidePlot(root)).toEqual([]);
    expect(markNames(root)).toEqual(["a: 1, 1 of 3", "b: 2, 2 of 3", "c: 3, 3 of 3"]);
    expect(summaryText(root)).toBe("Line chart, 3 points. a to c. Values from 1 to 3.");
    expect(warn).toHaveBeenCalledWith(
      '[raster] LineChart series "s" has 5 values for 3 categories: the extra 2 are ignored.',
    );
    warn.mockRestore();
  });

  it("says No data in the plot and the summary when every value is missing, or there are none", () => {
    const all = serverRender(
      <LineChart title="T" categories={["a", "b"]} series={[{ name: "s", data: [null, NaN] }]} />,
    );
    expect(all.querySelector(".raster-chart__no-data")?.textContent).toBe("No data");
    expect(summaryText(all)).toBe("Line chart. No data.");
    expect(tableRows(all)).toEqual([
      ["a", "No data"],
      ["b", "No data"],
    ]);
    const none = serverRender(<LineChart title="T" categories={[]} series={[]} />);
    expect(none.querySelector(".raster-chart__no-data")?.textContent).toBe("No data");
    expect(summaryText(none)).toBe("Line chart. No data.");
  });

  it("draws no reference lines when every value is missing", () => {
    const root = serverRender(
      <LineChart
        title="T"
        categories={["a", "b"]}
        series={[{ name: "s", data: [null, NaN] }]}
        referenceLines={[{ value: 5, label: "Target" }]}
      />,
    );
    expect(root.querySelectorAll(".raster-chart__reference-line")).toHaveLength(0);
    expect(root.textContent).not.toContain("Target");
  });

  it("draws no value axis, gridlines or ticks when every value is missing, keeping the category labels", () => {
    const root = serverRender(
      <LineChart
        title="T"
        grid="both"
        yLabel="Visits"
        categories={["a", "b"]}
        series={[{ name: "s", data: [null, NaN] }]}
      />,
    );
    expect(root.querySelectorAll(".raster-chart__grid")).toHaveLength(0);
    const texts = [...root.querySelectorAll("text.raster-chart__tick")].map((t) => t.textContent);
    expect(texts.sort()).toEqual(["No data", "a", "b"]);
    expect(root.querySelectorAll(".raster-chart__no-data")).toHaveLength(1);
    expect(markNames(root)).toEqual(["a: No data, 1 of 2", "b: No data, 2 of 2"]);
    expect(sound(root)).toEqual([]);
  });

  it("reports a missing stop to onSelect, but not to onMarkClick (decision D1)", () => {
    const onSelect = vi.fn();
    const onMarkClick = vi.fn();
    render(
      <LineChart
        title="T"
        categories={["a", "b"]}
        series={[{ name: "s", data: [1, null] }]}
        onSelect={onSelect}
        onMarkClick={onMarkClick}
      />,
    );
    press(screen.getByRole("button", { name: /a: 1, 1 of 2$/ }), "ArrowRight");
    press(document.activeElement!, "Enter");
    expect(onSelect).toHaveBeenCalledWith({ series: 0, point: 1 });
    expect(onMarkClick).not.toHaveBeenCalled();
    press(document.activeElement!, "ArrowLeft");
    press(document.activeElement!, "Enter");
    expect(onMarkClick).toHaveBeenCalledTimes(1);
    expect(onMarkClick.mock.calls[0][0].value).toBe(1);
  });

  it("draws a missing first or last value as a line that starts late or ends early", () => {
    const root = serverRender(
      <LineChart
        title="T"
        categories={FIVE}
        series={[{ name: "s", data: [null, 2, 3, 4, NaN] }]}
      />,
    );
    expect(d(root).match(/M/g)).toHaveLength(1);
    expect(pathPoints(d(root))).toHaveLength(3);
    expect(sound(root)).toEqual([]);
  });

  it("keeps the dense slider's stop on a missing value, named No data", () => {
    const root = serverRender(
      <LineChart
        title="T"
        dense
        categories={["a", "b", "c"]}
        series={[{ name: "s", data: [1, null, 3] }]}
      />,
    );
    expect(root.querySelector("input[type=range]")?.getAttribute("max")).toBe("2");
  });

  // Paths are strings, so React doesn't warn of NaN in them (BarChart's numbers it does).
  it("renders NaN in the browser with no React warning", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      render(
        <LineChart
          title="T"
          categories={["a", "b", "c"]}
          series={[{ name: "s", data: [1, NaN, 3] }]}
        />,
      );
      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });

  it("accepts null in series data in the types", () => {
    const s: LineSeries = { name: "s", data: [1, null, 3] };
    expect(s.data).toHaveLength(3);
  });
});

describe("LineChart smooth curves (#230)", () => {
  // The line and its area use the same monotone curve, whichever run they are.
  it("draws a smooth line curved, along the top edge of its area", () => {
    const root = serverRender(
      <LineChart
        title="S"
        categories={CATEGORIES}
        series={[{ name: "s", data: [10, 80, 15, 90, 20] }]}
        curve="smooth"
        area
      />,
    );
    const line = root.querySelector(".raster-line__line")!.getAttribute("d")!;
    const area = root.querySelector(".raster-line__area")!.getAttribute("d")!;
    expect(area.startsWith(line)).toBe(true);
    // A control point off the straight line between its segment's ends.
    const [, c1y, , , , y1] = line
      .split(/C/)[2]
      .match(/-?[\d.]+/g)!
      .map(Number);
    const y0 = pathPoints(line.split(/C/).slice(0, 2).join("C")).at(-1)!.y;
    expect(Math.abs(c1y - (y0 + (y1 - y0) / 3))).toBeGreaterThan(0.5);
  });

  it("draws every run with the same curve for the same data", () => {
    // Two runs of identical data, split by a missing value: the same shape, shifted.
    const root = serverRender(
      <LineChart
        title="S"
        categories={["a", "b", "c", "d", "e", "f", "g"]}
        series={[{ name: "s", data: [1, 5, 2, null, 1, 5, 2] }]}
        curve="smooth"
        area
      />,
    );
    const line = root.querySelector(".raster-line__line")!.getAttribute("d")!;
    const [first, second] = line.split(/M/).filter(Boolean);
    const dx = (m: string) => m.match(/-?[\d.]+/g)!.map(Number);
    const [a, b] = [dx(first), dx(second)];
    expect(b).toHaveLength(a.length);
    const shift = b[0] - a[0];
    b.forEach((v, i) => expect(i % 2 ? v : v - shift).toBeCloseTo(a[i], 6));
    // Each run's area starts with its own line.
    const area = root.querySelector(".raster-line__area")!.getAttribute("d")!;
    expect(area).toContain(`M ${first.trim()}`);
    expect(area).toContain(`M ${second.trim()}`);
  });

  it("draws a smooth line in full: its draw-in dash is at least as long as the curve", () => {
    const root = serverRender(
      <LineChart
        title="S"
        categories={["a", "b", "c", "d", "e", "f", "g"]}
        series={[{ name: "s", data: [10, 80, 15, 90, 20, 85, 12] }]}
        curve="smooth"
      />,
    );
    const line = root.querySelector<SVGPathElement>(".raster-line__line")!;
    const pts = pathPoints(line.getAttribute("d")!).filter((_, i) => i % 3 === 0);
    // The curve is longer than the straight line through its points.
    const straight = pts.reduce(
      (l, p, i) => (i ? l + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : l),
      0,
    );
    const dash = Number(line.style.strokeDasharray);
    expect(dash).toBeGreaterThan(straight * 1.05);
  });

  it("keeps a smooth curve inside the plot", () => {
    const root = serverRender(
      <LineChart
        title="S"
        categories={["a", "b", "c", "d"]}
        series={[{ name: "s", data: VALUES.plateau.values }]}
        curve="smooth"
        area
      />,
    );
    expect(insidePlot(root)).toEqual([]);
  });
});

const groupNames = (root: Element) =>
  [...root.querySelectorAll("g[role=group]")].map((g) => g.getAttribute("aria-label"));

describe("LineChart series group names", () => {
  it("count the points drawn, while mark places count every stop", () => {
    const root = serverRender(
      <LineChart
        title="T"
        categories={["a", "b", "c"]}
        series={[
          { name: "s", data: [1, null, 3] },
          { name: "t", data: [1, 2, 3] },
        ]}
      />,
    );
    expect(groupNames(root)).toEqual(["s, 2 points", "t, 3 points"]);
    expect(markNames(root)[1]).toBe("s, b: No data, 2 of 3");
  });
});

describe("LineChart duplicate series names (#227)", () => {
  it("draws both series, with no duplicate-key warning", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { container } = render(
        <LineChart title="D" categories={SAME.categories} series={SAME.series as LineSeries[]} />,
      );
      expect(container.querySelectorAll("g[role=group]")).toHaveLength(2);
      expect(tableText(openTable())[0]).toEqual(["Period", "Sales", "Sales"]);
      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });
});

describe("LineChart single series names (#175)", () => {
  it("leaves the series out of a mark's name when there is one series, and keeps it for two", () => {
    const one = serverRender(
      <LineChart title="T" categories={["a", "b"]} series={[{ name: "Sales", data: [1, 2] }]} />,
    );
    expect(markNames(one)).toEqual(["a: 1, 1 of 2", "b: 2, 2 of 2"]);
    const two = serverRender(
      <LineChart
        title="T"
        categories={["a"]}
        series={[
          { name: "Sales", data: [1] },
          { name: "Costs", data: [2] },
        ]}
      />,
    );
    expect(markNames(two)).toEqual(["Sales, a: 1, 1 of 1", "Costs, a: 2, 1 of 1"]);
  });

  it("passes no series to a custom mark label for one series", () => {
    const mark = vi.fn(() => "m");
    serverRender(
      <LineChart
        title="T"
        categories={["a"]}
        series={[{ name: "Sales", data: [1] }]}
        labels={{ mark }}
      />,
    );
    expect(mark).toHaveBeenCalled();
    expect(mark.mock.calls[0]).toEqual([
      expect.objectContaining({ series: undefined }),
      expect.anything(),
    ]);
  });
});
