import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";
import { axe } from "../../test-utils/axe.js";
import { focusedName, openTable, press, tableText, tabStops } from "../../test-utils/chart.js";
import { LABELS, SERIES as FIXTURE_SERIES } from "../../test-utils/fixtures.js";
import {
  at,
  bars,
  insidePlot,
  markNames,
  missingLabelsClear,
  serverRender,
  sound,
  summaryText,
  tableRows,
  valueAxis,
} from "../../test-utils/invariants.js";
import { eachMissing } from "../../test-utils/known.js";
import { BarChart } from "./BarChart.js";
import type { BarDatum, BarSeries } from "./BarChart.js";

const SERIES_MIXED = FIXTURE_SERIES.stackedMixedSign;
const SERIES_SAME = FIXTURE_SERIES.sameName;

const DATA = [
  { label: "Pass", value: 42 },
  { label: "Fail", value: 8 },
  { label: "N/A", value: 12 },
];
const CATEGORIES = ["Q1", "Q2"];
const SERIES = [
  { name: "North", data: [10, 30] },
  { name: "South", data: [20, 1500] },
];

describe("BarChart structure", () => {
  it("is a figure with a title, summary and chart group", () => {
    const { container } = render(<BarChart data={DATA} title="Results" />);
    const figure = screen.getByRole("figure", { name: "Results" });
    expect(document.getElementById(figure.getAttribute("aria-describedby")!)?.textContent).toBe(
      "Bar chart, 3 points. Pass to N/A. Values from 8 to 42.",
    );
    expect(container.querySelector("svg")?.getAttribute("aria-roledescription")).toBe("chart");
  });

  it("labels static bars as images: {x}: {y}, n of m", () => {
    render(<BarChart data={DATA} title="Results" />);
    expect(screen.getAllByRole("img").map((el) => el.getAttribute("aria-label"))).toEqual([
      "Pass: 42, 1 of 3",
      "Fail: 8, 2 of 3",
      "N/A: 12, 3 of 3",
    ]);
  });

  it("makes bars toggle buttons when selectable, dimming the rest", () => {
    const onSelect = vi.fn();
    const onMarkClick = vi.fn();
    render(<BarChart data={DATA} title="R" onSelect={onSelect} onMarkClick={onMarkClick} />);
    const fail = screen.getByRole("button", { name: "Fail: 8, 2 of 3" });
    fireEvent.click(fail);
    expect(fail.getAttribute("aria-pressed")).toBe("true");
    expect(onSelect).toHaveBeenCalledWith({ series: 0, point: 1 });
    expect(onMarkClick).toHaveBeenCalledWith({
      index: { series: 0, point: 1 },
      value: 8,
      datum: { label: "Fail", value: 8 },
    });
    expect(screen.getByRole("button", { name: /^Pass/ }).hasAttribute("data-dimmed")).toBe(true);
    fireEvent.click(fail);
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it("follows a controlled selectedIndex", () => {
    render(<BarChart data={DATA} title="R" selectedIndex={{ series: 0, point: 2 }} />);
    expect(screen.getByRole("button", { name: /^N\/A/ }).getAttribute("aria-pressed")).toBe("true");
  });

  it("renders horizontal bars with category labels", () => {
    const { container } = render(<BarChart data={DATA} direction="horizontal" title="H" />);
    expect(container.querySelectorAll(".raster-bar__bar--horizontal")).toHaveLength(3);
    expect(container.querySelector("svg")?.textContent).toContain("Fail");
    // Horizontal bars grow with the data by default.
    expect(container.querySelector<HTMLElement>(".raster-chart__plot")?.style.height).toBe("120px");
  });

  it("rotates crowded category labels", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ label: `Category ${i}`, value: i }));
    const { container } = render(<BarChart data={many} title="Many" />);
    expect(container.querySelector("text[transform^='rotate']")).toBeTruthy();
  });

  it("handles empty, zero and single-bar data", () => {
    render(<BarChart data={[]} title="Empty" />);
    render(<BarChart data={[{ label: "Zero", value: 0 }]} title="Zero" />);
    screen.getByRole("img", { name: "Zero: 0, 1 of 1" });
    expect(screen.getAllByRole("figure")).toHaveLength(2);
  });

  it("renders axis titles and grid variants", () => {
    const { container, rerender } = render(
      <BarChart data={DATA} title="G" xLabel="Status" yLabel="Count" grid="both" />,
    );
    expect(screen.getByText("Status")).toBeTruthy();
    expect(screen.getByText("Count")).toBeTruthy();
    expect(container.querySelectorAll(".raster-chart__grid").length).toBeGreaterThan(0);
    rerender(<BarChart data={DATA} title="G" direction="horizontal" grid="vertical" />);
    expect(container.querySelectorAll(".raster-chart__grid").length).toBeGreaterThan(0);
    rerender(<BarChart data={DATA} title="G" grid="none" />);
    expect(container.querySelectorAll(".raster-chart__grid")).toHaveLength(0);
  });

  it("shows a decorative tooltip on hover and focus", () => {
    const { container } = render(<BarChart data={DATA} title="T" />);
    const bar = screen.getByRole("img", { name: /^Pass/ });
    fireEvent.mouseEnter(bar);
    const tip = container.querySelector(".raster-tooltip")!;
    expect(tip.textContent).toBe("Pass: 42, 1 of 3");
    expect(tip.getAttribute("aria-hidden")).toBe("true");
    fireEvent.mouseLeave(bar);
    fireEvent.focus(bar);
    expect(tip.hasAttribute("data-visible")).toBe(true);
    fireEvent.blur(bar);
    expect(tip.hasAttribute("data-visible")).toBe(false);
    expect(bar.hasAttribute("aria-describedby")).toBe(false);
  });

  it("supports aspectRatio", () => {
    const { container } = render(<BarChart data={DATA} title="A" aspectRatio={3} />);
    expect(container.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 720 240");
  });
});

describe("BarChart category labels", () => {
  const LONG = [
    { label: "Perceivable", value: 18 },
    { label: "Operable", value: 24 },
    { label: "Understandable", value: 12 },
    { label: "Robust", value: 6 },
  ];
  const at = (px: number, ui: React.ReactElement) => {
    const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(px);
    const { container } = render(ui);
    width.mockRestore();
    return [...container.querySelectorAll(".raster-chart__tick")].filter((t) =>
      LONG.some((d) => d.label.startsWith(t.textContent!.replace("…", ""))),
    );
  };

  it("rotate when they're wider than a bar's slot, and only then", () => {
    expect(at(720, <BarChart data={LONG} title="T" />)[0].getAttribute("transform")).toBeNull();
    const narrow = at(300, <BarChart data={LONG} title="T" />);
    expect(narrow.map((t) => t.textContent)).toEqual(LONG.map((d) => d.label));
    expect(narrow[0].getAttribute("transform")).toMatch(/^rotate\(-45/);
  });

  it("get a left margin to fit when horizontal, cut with an ellipsis past 40% of the width", () => {
    const wide = at(720, <BarChart data={LONG} direction="horizontal" title="T" />);
    expect(wide.map((t) => t.textContent)).toEqual(LONG.map((d) => d.label));
    const narrow = at(200, <BarChart data={LONG} direction="horizontal" title="T" />);
    // 40% of 200 px, less a 12 px gap, is 68 px: 9 characters.
    expect(narrow.map((t) => t.textContent)).toEqual([
      "Perceiva…",
      "Operable",
      "Understa…",
      "Robust",
    ]);
  });
});

describe("BarChart multi-series", () => {
  for (const mode of ["stacked", "grouped"] as const) {
    it(`${mode}: series are groups of labelled bars`, () => {
      render(
        <BarChart
          series={SERIES}
          categories={CATEGORIES}
          stacked={mode === "stacked"}
          title="Sales"
        />,
      );
      const north = screen.getByRole("group", { name: "North, 2 points" });
      expect(
        [...north.querySelectorAll("[role=img]")].map((el) => el.getAttribute("aria-label")),
      ).toEqual(["North, Q1: 10, 1 of 2", "North, Q2: 30, 2 of 2"]);
      screen.getByRole("img", { name: "South, Q2: 1,500, 2 of 2" });
      expect(screen.getByRole("figure").textContent).toContain("Q1");
    });
  }

  it("stacked: marks the bars that touch, for their separator (#220)", () => {
    const stacked = (series = SERIES, on = true) =>
      render(<BarChart series={series} categories={CATEGORIES} stacked={on} title="S" />).container;
    expect(stacked().querySelectorAll(".raster-bar__bar--stacked")).toHaveLength(4);
    cleanup();
    // Nothing touches in grouped bars, or in a stack of one.
    expect(stacked(SERIES, false).querySelector(".raster-bar__bar--stacked")).toBeNull();
    cleanup();
    expect(stacked([SERIES[0]]).querySelector(".raster-bar__bar--stacked")).toBeNull();
  });

  it("stacked: arrows move along categories and up/down the stack", () => {
    render(<BarChart series={SERIES} categories={CATEGORIES} stacked title="S" />);
    expect(tabStops()).toEqual(["North, Q1: 10, 1 of 2"]);
    press(screen.getByRole("img", { name: /^North, Q1/ }), "ArrowRight");
    expect(focusedName()).toBe("North, Q2: 30, 2 of 2");
    press(screen.getByRole("img", { name: /^North, Q2/ }), "ArrowUp");
    expect(focusedName()).toBe("South, Q2: 1,500, 2 of 2");
    press(screen.getByRole("img", { name: /^South, Q2/ }), "ArrowDown");
    expect(focusedName()).toBe("North, Q2: 30, 2 of 2");
    press(screen.getByRole("img", { name: /^North, Q2/ }), "Home");
    expect(focusedName()).toBe("North, Q1: 10, 1 of 2");
  });

  it("grouped: arrows move along categories and between series", () => {
    render(<BarChart series={SERIES} categories={CATEGORIES} title="G" />);
    press(screen.getByRole("img", { name: /^North, Q1/ }), "ArrowDown");
    expect(focusedName()).toBe("South, Q1: 20, 1 of 2");
    press(screen.getByRole("img", { name: /^South, Q1/ }), "End");
    expect(focusedName()).toBe("South, Q2: 1,500, 2 of 2");
  });

  for (const mode of ["stacked", "grouped"] as const) {
    it(`horizontal ${mode}: bars lie along x, Up/Down move categories, Left/Right move series`, () => {
      const { container } = render(
        <BarChart
          series={SERIES}
          categories={CATEGORIES}
          direction="horizontal"
          stacked={mode === "stacked"}
          title="H"
        />,
      );
      const rects = [...container.querySelectorAll<SVGRectElement>("rect.raster-bar__bar")];
      expect(rects.every((r) => r.classList.contains("raster-bar__bar--horizontal"))).toBe(true);
      const at = (name: RegExp) => screen.getByRole("img", { name });
      const n1 = at(/^North, Q1/);
      const s1 = at(/^South, Q1/);
      // Same category: stacked bars share a row and sit end to end; grouped bars share x = 0.
      if (mode === "stacked") {
        expect(s1.getAttribute("y")).toBe(n1.getAttribute("y"));
        expect(Number(s1.getAttribute("x"))).toBeCloseTo(
          Number(n1.getAttribute("x")) + Number(n1.getAttribute("width")),
        );
      } else {
        expect(s1.getAttribute("x")).toBe("0");
        expect(Number(s1.getAttribute("y"))).toBeGreaterThan(Number(n1.getAttribute("y")));
      }
      press(n1, "ArrowDown");
      expect(focusedName()).toBe("North, Q2: 30, 2 of 2");
      press(at(/^North, Q2/), "ArrowRight");
      expect(focusedName()).toBe("South, Q2: 1,500, 2 of 2");
      press(at(/^South, Q2/), "ArrowLeft");
      expect(focusedName()).toBe("North, Q2: 30, 2 of 2");
    });
  }

  it("selecting a bar selects that bar, and reports its series, value and category", () => {
    const onMarkClick = vi.fn();
    const onSelect = vi.fn();
    render(
      <BarChart
        series={SERIES}
        categories={CATEGORIES}
        title="G"
        onMarkClick={onMarkClick}
        onSelect={onSelect}
      />,
    );
    const southQ2 = screen.getByRole("button", { name: /^South, Q2/ });
    press(southQ2, "Enter");
    expect(onMarkClick).toHaveBeenCalledWith({
      index: { series: 1, point: 1 },
      value: 1500,
      datum: { label: "Q2", value: 1500 },
    });
    expect(onSelect).toHaveBeenCalledWith({ series: 1, point: 1 });
    expect(southQ2.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: /^North, Q2/ }).getAttribute("aria-pressed")).toBe(
      "false",
    );
  });

  it("takes a colour per series and per bar", () => {
    const { container } = render(
      <BarChart
        series={[{ ...SERIES[0], color: "red" }, SERIES[1]]}
        categories={CATEGORIES}
        title="C"
      />,
    );
    expect(container.querySelector("rect")?.getAttribute("fill")).toBe("red");
    const single = render(<BarChart data={[{ label: "A", value: 1, color: "blue" }]} title="S" />);
    expect(single.container.querySelector("rect")?.getAttribute("fill")).toBe("blue");
  });

  it("renders a legend and a table of formatted values", () => {
    const { container } = render(
      <BarChart
        series={SERIES}
        categories={CATEGORIES}
        stacked
        title="Sales"
        formatValue={(v) => `£${v}`}
      />,
    );
    expect(container.querySelectorAll(".raster-legend__swatch")).toHaveLength(2);
    const table = openTable();
    expect(screen.getByRole("table", { name: "Data for Sales" })).toBe(table);
    expect(tableText(table)).toEqual([
      ["Category", "North", "South"],
      ["Q1", "£10", "£20"],
      ["Q2", "£30", "£1500"],
    ]);
  });
});

describe("BarChart keyboard", () => {
  it("vertical bars move with Left/Right, Home/End and PageUp/PageDown", () => {
    render(<BarChart data={DATA} title="K" />);
    const bar = (n: RegExp) => screen.getByRole("img", { name: n });
    press(bar(/^Pass/), "ArrowRight");
    expect(focusedName()).toBe("Fail: 8, 2 of 3");
    press(bar(/^Fail/), "ArrowLeft");
    expect(focusedName()).toBe("Pass: 42, 1 of 3");
    press(bar(/^Pass/), "End");
    expect(focusedName()).toBe("N/A: 12, 3 of 3");
    press(bar(/^N\/A/), "PageUp");
    expect(focusedName()).toBe("Pass: 42, 1 of 3");
    press(bar(/^Pass/), "PageDown");
    expect(focusedName()).toBe("N/A: 12, 3 of 3");
  });

  it("horizontal bars move with Up/Down and ignore Left/Right", () => {
    render(<BarChart data={DATA} direction="horizontal" title="K" />);
    const pass = screen.getByRole("img", { name: /^Pass/ });
    expect(press(pass, "ArrowRight")).toBe(true);
    press(pass, "ArrowDown");
    expect(focusedName()).toBe("Fail: 8, 2 of 3");
  });

  it("Escape clears the selection inside the chart only", () => {
    const outer = vi.fn();
    render(
      <div onKeyDown={outer}>
        <BarChart data={DATA} direction="horizontal" title="K" onSelect={() => {}} />
      </div>,
    );
    const pass = screen.getByRole("button", { name: /^Pass/ });
    press(pass, " ");
    expect(pass.getAttribute("aria-pressed")).toBe("true");
    outer.mockClear();
    press(pass, "Escape");
    expect(pass.getAttribute("aria-pressed")).toBe("false");
    expect(outer).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("Selection cleared");
  });
});

describe("BarChart axe", () => {
  it("has no violations: simple, static, table open", async () => {
    const { container } = render(<BarChart data={DATA} title="R" />);
    openTable();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("has no violations: stacked, interactive", async () => {
    const { container } = render(
      <BarChart series={SERIES} categories={CATEGORIES} stacked title="S" onMarkClick={() => {}} />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("BarChart data you pass", () => {
  it("gives a single series' own datum back to onMarkClick", () => {
    const onMarkClick = vi.fn();
    const data = [{ label: "Pass", value: 42, id: "p1" }];
    render(<BarChart data={data} title="R" onMarkClick={onMarkClick} />);
    fireEvent.click(screen.getByRole("button", { name: /^Pass/ }));
    expect(onMarkClick.mock.calls[0][0].datum).toBe(data[0]);
  });

  it("renders an empty chart, not a crash, for v3-style or missing props", () => {
    const v3 = { data: [{ label: "Q1", value: 0 }], series: ["North"], values: [[1]] };
    type Props = React.ComponentProps<typeof BarChart>;
    expect(() => render(<BarChart {...(v3 as unknown as Props)} title="Old" />)).not.toThrow();
    expect(() => render(<BarChart {...({} as Props)} title="Nothing" />)).not.toThrow();
  });
});

describe("BarChart negative values (#185)", () => {
  const PROFIT = [
    { label: "Q1", value: 50 },
    { label: "Q2", value: -40 },
    { label: "Q3", value: 30 },
  ];
  const draw = (props: Partial<React.ComponentProps<typeof BarChart>> = {}) =>
    serverRender(<BarChart data={PROFIT} title="Profit" {...(props as object)} />);
  /** The plot's bottom edge and width, from the value axis line. */
  const plot = (root: Element) => {
    const axis = root.querySelector("line.raster-chart__axis, line.raster-chart__edge")!;
    return { bottom: at(axis, "y1", "y"), left: at(axis, "x1", "x"), right: at(axis, "x2", "x") };
  };

  it("draws every bar with a positive width and height", () => {
    for (const dir of ["vertical", "horizontal"] as const)
      for (const b of bars(draw({ direction: dir }))) {
        expect(b.width, b.name).toBeGreaterThan(0);
        expect(b.height, b.name).toBeGreaterThan(0);
      }
  });

  it("extends the value axis below zero, with ticks at 0, -40 or below, and 50 or above", () => {
    const values = valueAxis(draw())!.ticks.map((t) => t.value);
    expect(values).toContain(0);
    expect(Math.min(...values)).toBeLessThanOrEqual(-40);
    expect(Math.max(...values)).toBeGreaterThanOrEqual(50);
  });

  it("runs bars from the zero line: up for positive values, down for negative", () => {
    const root = draw();
    const y0 = valueAxis(root)!.posOf(0);
    const [q1, q2, q3] = bars(root);
    expect(q1.y + q1.height).toBeCloseTo(y0, 0);
    expect(q1.y).toBeLessThan(y0);
    expect(q2.y).toBeCloseTo(y0, 0);
    expect(q2.y + q2.height).toBeGreaterThan(y0);
    // Length is proportional to value.
    expect(q2.height / q1.height).toBeCloseTo(40 / 50, 2);
    expect(q3.height / q1.height).toBeCloseTo(30 / 50, 2);
  });

  it("runs horizontal bars right for positive values and left for negative", () => {
    const root = draw({ direction: "horizontal" });
    const x0 = valueAxis(root)!.posOf(0);
    const [q1, q2] = bars(root);
    expect(q1.x).toBeCloseTo(x0, 0);
    expect(q2.x + q2.width).toBeCloseTo(x0, 0);
    expect(q2.x).toBeLessThan(x0);
    expect(q2.width / q1.width).toBeCloseTo(40 / 50, 2);
  });

  it("draws a solid zero line across the plot, even with no grid", () => {
    for (const grid of ["horizontal", "none"] as const) {
      const root = draw({ grid });
      const zero = root.querySelector("line.raster-chart__grid--zero");
      expect(zero, grid).not.toBeNull();
      const { left, right, bottom } = plot(draw());
      expect(at(zero!, "y1", "y")).toBeCloseTo(valueAxis(root)!.posOf(0), 0);
      expect(at(zero!, "x1", "x")).toBeCloseTo(left, 0);
      expect(at(zero!, "x2", "x")).toBeCloseTo(right, 0);
      // The axis line stays at the bottom, below every bar.
      for (const b of bars(root))
        expect(Math.max(b.y, b.y + b.height)).toBeLessThanOrEqual(bottom + 0.5);
    }
  });

  it("draws all-negative data down from zero at the top, inside the plot", () => {
    const root = serverRender(
      <BarChart
        data={[
          { label: "a", value: -5 },
          { label: "b", value: -40 },
        ]}
        title="Loss"
      />,
    );
    const axis = valueAxis(root)!;
    const values = axis.ticks.map((t) => t.value);
    expect(Math.max(...values)).toBe(0);
    expect(Math.min(...values)).toBeLessThanOrEqual(-40);
    expect(insidePlot(root)).toEqual([]);
    const [a, b] = bars(root);
    expect(b.height / a.height).toBeCloseTo(8, 2);
  });

  it("groups mixed signs from the zero line without overlap", () => {
    const root = serverRender(
      <BarChart
        title="G"
        categories={["a", "b"]}
        series={[
          { name: "N", data: [10, -20] },
          { name: "S", data: [-5, 15] },
        ]}
      />,
    );
    const y0 = valueAxis(root)!.posOf(0);
    const all = bars(root);
    expect(sound(root)).toEqual([]);
    for (const b of all) {
      const ends = [b.y, b.y + b.height];
      expect(Math.min(...ends.map((e) => Math.abs(e - y0))), b.name).toBeLessThan(0.5);
    }
    // N and S at a, then N and S at b: side by side.
    const [na, nb, sa, sb] = all;
    expect(na.x + na.width).toBeLessThanOrEqual(sa.x);
    expect(nb.x + nb.width).toBeLessThanOrEqual(sb.x);
  });

  it("stacks positive and negative values apart, each from zero", () => {
    const root = serverRender(
      <BarChart
        title="S"
        stacked
        categories={SERIES_MIXED.categories}
        series={SERIES_MIXED.series}
      />,
    );
    const axis = valueAxis(root)!;
    const values = axis.ticks.map((t) => t.value);
    expect(Math.min(...values)).toBeLessThanOrEqual(-30);
    expect(Math.max(...values)).toBeGreaterThanOrEqual(15);
    const ends = (name: string) => {
      const b = bars(root).find((r) => r.name.startsWith(name))!;
      return [axis.valueAt(b.y + b.height), axis.valueAt(b.y)].map((v) => Math.round(v));
    };
    expect(ends("N, a:")).toEqual([0, 10]);
    expect(ends("S, a:")).toEqual([10, 15]);
    expect(ends("T, a:")).toEqual([-5, 0]);
    expect(ends("N, b:")).toEqual([-20, 0]);
    expect(ends("S, b:")).toEqual([-30, -20]);
    expect(ends("T, b:")).toEqual([0, 15]);
  });

  it("draws and names a reference line below zero", () => {
    const root = serverRender(
      <BarChart
        title="R"
        data={[
          { label: "a", value: 10 },
          { label: "b", value: -10 },
        ]}
        referenceLines={[{ value: -5, label: "Floor" }]}
      />,
    );
    const lines = root.querySelectorAll(".raster-chart__reference-line");
    expect(lines).toHaveLength(1);
    expect(at(lines[0], "y1", "y")).toBeCloseTo(valueAxis(root)!.posOf(-5), 0);
    expect(summaryText(root)).toContain("Floor: −5");
    expect(root.querySelector("caption")?.textContent).toContain("Floor: −5");
  });

  it("keeps category labels clear of negative bars", () => {
    const vertical = draw();
    const labels = [...vertical.querySelectorAll("svg > g > text.raster-chart__tick")];
    const lowest = Math.max(...bars(vertical).map((b) => Math.max(b.y, b.y + b.height)));
    for (const l of labels) expect(at(l, "y", "y"), l.textContent!).toBeGreaterThan(lowest);
    const horizontal = draw({ direction: "horizontal" });
    const leftmost = Math.min(...bars(horizontal).map((b) => Math.min(b.x, b.x + b.width)));
    for (const l of horizontal.querySelectorAll(
      "svg > g > text.raster-chart__tick[text-anchor=end]",
    ))
      expect(at(l, "x", "x"), l.textContent!).toBeLessThanOrEqual(leftmost);
  });

  it("draws no zero line when every value is above zero", () => {
    const root = serverRender(<BarChart data={[{ label: "a", value: 5 }]} title="P" />);
    expect(root.querySelector(".raster-chart__grid--zero")).toBeNull();
  });

  it("draws a vertical zero line across horizontal bars, and grows negative bars from it", () => {
    const root = draw({ direction: "horizontal" });
    const zero = root.querySelector("line.raster-chart__grid--zero")!;
    expect(at(zero, "x1", "x")).toBeCloseTo(valueAxis(root)!.posOf(0), 0);
    expect(root.querySelectorAll(".raster-bar__bar--negative")).toHaveLength(1);
  });

  it("draws the zero line the same in both directions: one class, nothing inline", () => {
    const zero = (dir: "vertical" | "horizontal") =>
      draw({ direction: dir }).querySelector("line.raster-chart__grid--zero")!;
    const attrs = (el: Element) => el.getAttributeNames().filter((n) => !/^[xy][12]$/.test(n));
    expect(attrs(zero("horizontal")).sort()).toEqual(attrs(zero("vertical")).sort());
    expect(attrs(zero("vertical"))).toEqual(["class"]);
    // The position is fractional for either (it follows the data and the width), so the pixel
    // snapping that keeps it equally dark is shape-rendering in styles.css, tested there; only a
    // browser can show the pixels (docs/e2e).
    expect(zero("horizontal").getAttribute("x1")).toBe(zero("horizontal").getAttribute("x2"));
    expect(zero("vertical").getAttribute("y1")).toBe(zero("vertical").getAttribute("y2"));
  });

  it("draws the plot edge as a gridline, so the zero line is the only solid one", () => {
    for (const dir of ["vertical", "horizontal"] as const) {
      const root = draw({ direction: dir });
      expect(root.querySelector("line.raster-chart__axis"), dir).toBeNull();
      const edge = root.querySelector("line.raster-chart__edge")!;
      expect(edge.getAttribute("class"), dir).toContain("raster-chart__grid");
      expect(edge.getAttribute("class"), dir).not.toContain("raster-chart__grid--zero");
      const solid = [...root.querySelectorAll("line")].filter((l) => {
        const c = l.getAttribute("class") ?? "";
        return c.includes("raster-chart__axis") || c.includes("raster-chart__grid--zero");
      });
      expect(solid, dir).toHaveLength(1);
      expect(solid[0].getAttribute("class"), dir).toContain("raster-chart__grid--zero");
    }
  });

  it("draws gridlines on the value axis by default, vertical for horizontal bars", () => {
    const lines = (root: Element, vertical: boolean) =>
      [...root.querySelectorAll("line.raster-chart__grid:not(.raster-chart__grid--zero)")].filter(
        (l) => (l.getAttribute("x1") === l.getAttribute("x2")) === vertical,
      );
    const h = draw({ direction: "horizontal" });
    expect(lines(h, true).length).toBeGreaterThan(1);
    expect(lines(h, false)).toHaveLength(0);
    const v = draw();
    expect(lines(v, false).length).toBeGreaterThan(1);
    expect(lines(v, true)).toHaveLength(0);
  });

  it("respects an explicit grid prop on horizontal bars", () => {
    const grid = (g: "horizontal" | "both") =>
      draw({ direction: "horizontal", grid: g }).querySelectorAll(
        "line.raster-chart__grid:not(.raster-chart__grid--zero)",
      );
    expect([...grid("horizontal")].every((l) => l.getAttribute("y1") === null)).toBe(true);
    expect(grid("both").length).toBeGreaterThan(grid("horizontal").length);
  });

  it("draws no edge line with grid none, keeping only the zero line", () => {
    for (const dir of ["vertical", "horizontal"] as const) {
      const root = draw({ direction: dir, grid: "none" });
      expect(root.querySelector("line.raster-chart__edge"), dir).toBeNull();
      expect(root.querySelector("line.raster-chart__axis"), dir).toBeNull();
      expect(root.querySelectorAll("line.raster-chart__grid--zero"), dir).toHaveLength(1);
    }
  });

  it("keeps the solid axis line when no value is negative", () => {
    for (const dir of ["vertical", "horizontal"] as const) {
      const root = serverRender(
        <BarChart data={[{ label: "a", value: 5 }]} title="P" direction={dir} />,
      );
      expect(root.querySelectorAll("line.raster-chart__axis"), dir).toHaveLength(1);
      expect(root.querySelector("line.raster-chart__edge"), dir).toBeNull();
    }
  });

  it("names, tabulates and summarises negative values as they are", () => {
    const root = draw();
    expect(markNames(root)[1]).toBe("Q2: −40, 2 of 3");
    expect(tableRows(root)[1]).toEqual(["Q2", "-40"]);
    expect(summaryText(root)).toBe("Bar chart, 3 points. Q1 to Q3. Values from −40 to 50.");
  });
});

describe("BarChart missing values (#186)", () => {
  it("gives a custom mark No data in both value and y, and no state", () => {
    const root = serverRender(
      <BarChart
        title="T"
        data={[{ label: "a", value: null }]}
        labels={{ mark: ({ x, y, value, state }) => `${x} | ${y} | ${value} | ${state ?? "-"}` }}
      />,
    );
    expect(markNames(root)).toEqual(["a | No data | No data | -"]);
  });

  const two = (missing: number) =>
    serverRender(
      <BarChart
        title="T"
        data={[
          { label: "a", value: 5 },
          { label: "b", value: missing },
        ]}
      />,
    );

  eachMissing("keeps the other bars and the value axis", undefined, (missing) => {
    const root = two(missing);
    expect(sound(root)).toEqual([]);
    expect(bars(root)[0].height).toBeGreaterThan(0);
    expect(valueAxis(root)?.ticks.length).toBeGreaterThan(1);
  });

  eachMissing("draws no bar for it", undefined, (missing) => {
    const drawn = bars(two(missing)).filter((b) => b.width > 0 && b.height > 0);
    expect(drawn.map((b) => b.name)).toEqual(["a: 5, 1 of 2"]);
  });

  eachMissing("says No data in the table, its name and the summary", undefined, (missing) => {
    const root = two(missing);
    expect(tableRows(root)[1]).toEqual(["b", "No data"]);
    // Decision D1: the keyboard stops on it, and its name says "No data".
    expect(markNames(root)).toEqual(["a: 5, 1 of 2", "b: No data, 2 of 2"]);
    expect(summaryText(root)).toBe(
      "Bar chart, 1 point. No data for 1 point. a to b. Values from 5 to 5.",
    );
  });

  eachMissing("leaves a missing value out of grouped bars", undefined, (missing) => {
    const root = serverRender(
      <BarChart
        title="G"
        categories={["a", "b", "c"]}
        series={[
          { name: "N", data: [1, missing, 3] },
          { name: "S", data: [2] },
        ]}
      />,
    );
    expect(sound(root)).toEqual([]);
    expect(bars(root).filter((b) => b.width > 0 && b.height > 0)).toHaveLength(3);
    expect(tableRows(root)).toEqual([
      ["a", "1", "2"],
      ["b", "No data", "No data"],
      ["c", "3", "No data"],
    ]);
  });

  // Decision D2: a missing value counts as nothing; the series above rest on what's present.
  eachMissing("stacks the next series on what is present", undefined, (missing) => {
    const root = serverRender(
      <BarChart
        title="S"
        stacked
        categories={["a", "b"]}
        series={[
          { name: "N", data: [1, missing] },
          { name: "S", data: [2, 3] },
        ]}
      />,
    );
    const axis = valueAxis(root)!;
    const s = bars(root).find((b) => b.name.startsWith("S, b:"))!;
    expect(axis.valueAt(s.y + s.height)).toBeCloseTo(0, 1);
    expect(axis.valueAt(s.y)).toBeCloseTo(3, 1);
  });

  // One NaN used to make React warn "Received NaN for the `y` attribute".
  it("renders NaN in the browser with no React warning", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      render(
        <BarChart
          title="T"
          data={[
            { label: "a", value: 5 },
            { label: "b", value: NaN },
          ]}
        />,
      );
      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });

  it("puts a small No data label in the empty slot, at the zero line", () => {
    const root = serverRender(
      <BarChart
        title="T"
        data={[
          { label: "Q1", value: 50 },
          { label: "Q2", value: null },
          { label: "Q3", value: 30 },
          { label: "Q4", value: -10 },
        ]}
      />,
    );
    const label = root.querySelector("text.raster-bar__missing")!;
    expect(label.textContent).toBe("No data");
    expect(label.getAttribute("aria-label")).toBe("Q2: No data, 2 of 4");
    const zero = root.querySelector("line.raster-chart__grid--zero")!;
    // Just above the zero line, in the middle of the second slot.
    expect(at(label, "y", "y")).toBeLessThan(at(zero, "y1", "y"));
    expect(at(zero, "y1", "y") - at(label, "y", "y")).toBeLessThan(10);
    const [q1, q3] = bars(root).filter((b) => b.height > 0);
    expect(at(label, "x", "x")).toBeGreaterThan(q1.x + q1.width);
    expect(at(label, "x", "x")).toBeLessThan(q3.x);
    expect(sound(root)).toEqual([]);
  });

  it("turns the label to read upwards when the slot is too narrow for it", () => {
    const root = serverRender(
      <BarChart
        title="T"
        categories={Array.from({ length: 10 }, (_, i) => `c${i}`)}
        series={["N", "S", "T", "U"].map((name, si) => ({
          name,
          data: Array.from({ length: 10 }, (_, i) => (si === 0 && i === 1 ? null : i + 1)),
        }))}
      />,
    );
    const transform = root.querySelector("text.raster-bar__missing")?.getAttribute("transform");
    expect(transform).toMatch(/^rotate\(-90/);
  });

  it("labels a horizontal chart's missing value beside the zero line", () => {
    const root = serverRender(
      <BarChart
        title="T"
        direction="horizontal"
        data={[
          { label: "a", value: 5 },
          { label: "b", value: null },
        ]}
      />,
    );
    const label = root.querySelector("text.raster-bar__missing")!;
    expect(label.textContent).toBe("No data");
    expect(label.getAttribute("text-anchor")).toBe("start");
  });

  it("says No data in the plot and the summary when every value is missing", () => {
    const root = serverRender(
      <BarChart
        title="T"
        data={[
          { label: "a", value: null },
          { label: "b", value: NaN },
        ]}
      />,
    );
    expect(root.querySelector(".raster-chart__no-data")?.textContent).toBe("No data");
    expect(summaryText(root)).toBe("Bar chart. No data.");
    expect(tableRows(root)).toEqual([
      ["a", "No data"],
      ["b", "No data"],
    ]);
    expect(sound(root)).toEqual([]);
  });

  const tickTexts = (root: Element) =>
    [...root.querySelectorAll("text.raster-chart__tick")].map((t) => t.textContent);

  it.each(["vertical", "horizontal"] as const)(
    "draws no value axis, gridlines or per-slot labels when every value is missing (%s)",
    (direction) => {
      const root = serverRender(
        <BarChart
          title="T"
          direction={direction}
          grid="both"
          // The value axis's title goes with it; the category axis's stays.
          {...(direction === "vertical"
            ? { xLabel: "Group", yLabel: "Count" }
            : { xLabel: "Count", yLabel: "Group" })}
          data={[
            { label: "a", value: null },
            { label: "b", value: NaN },
          ]}
        />,
      );
      expect(root.querySelectorAll(".raster-chart__grid")).toHaveLength(0);
      expect(root.querySelector("text.raster-bar__missing")).toBeNull();
      // Only the category labels and the one centred No data.
      expect(tickTexts(root).sort()).toEqual(["Group", "No data", "a", "b"]);
      expect(root.querySelectorAll(".raster-chart__no-data")).toHaveLength(1);
      // The keyboard still stops on each missing value.
      expect(markNames(root)).toEqual(["a: No data, 1 of 2", "b: No data, 2 of 2"]);
      expect(sound(root)).toEqual([]);
    },
  );

  it("keeps the category labels, and drops the grouped series' per-slot labels, when all are missing", () => {
    const root = serverRender(
      <BarChart
        title="T"
        categories={["Q1", "Q2"]}
        series={[
          { name: "N", data: [null, null] },
          { name: "S", data: [null, NaN] },
        ]}
      />,
    );
    expect(tickTexts(root).sort()).toEqual(["No data", "Q1", "Q2"]);
    expect(markNames(root)).toHaveLength(4);
  });

  it("draws an empty chart with no values as No data", () => {
    const root = serverRender(<BarChart title="T" data={[]} />);
    expect(root.querySelector(".raster-chart__no-data")?.textContent).toBe("No data");
    expect(summaryText(root)).toBe("Bar chart. No data.");
  });

  it("ignores values beyond the categories and warns in development (decision D3)", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const root = serverRender(
        <BarChart title="T" categories={["a", "b"]} series={[{ name: "N", data: [1, 2, 3, 4] }]} />,
      );
      expect(bars(root)).toHaveLength(2);
      expect(tableRows(root)).toEqual([
        ["a", "1"],
        ["b", "2"],
      ]);
      expect(warn).toHaveBeenCalledWith(
        '[raster] BarChart series "N" has 4 values for 2 categories: the extra 2 are ignored.',
      );
    } finally {
      warn.mockRestore();
    }
  });

  it("does not warn in a production build", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NODE_ENV", "production");
    try {
      serverRender(
        <BarChart title="T" categories={["a"]} series={[{ name: "N", data: [1, 2, 3] }]} />,
      );
      expect(warn).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
      warn.mockRestore();
    }
  });

  it("stops the keyboard on a missing value, but onMarkClick only fires for a value (decision D1)", () => {
    const onMarkClick = vi.fn();
    const onSelect = vi.fn();
    const { container } = render(
      <BarChart
        title="T"
        onMarkClick={onMarkClick}
        onSelect={onSelect}
        data={[
          { label: "Q1", value: 50 },
          { label: "Q2", value: null },
        ]}
      />,
    );
    press(container.querySelector("[tabindex='0']")!, "ArrowRight");
    expect(focusedName()).toBe("Q2: No data, 2 of 2");
    press(document.activeElement!, "Enter");
    expect(onSelect).toHaveBeenCalledWith({ series: 0, point: 1 });
    expect(onMarkClick).not.toHaveBeenCalled();
    press(document.activeElement!, "ArrowLeft");
    press(document.activeElement!, "Enter");
    expect(onMarkClick).toHaveBeenCalledTimes(1);
    expect(onMarkClick.mock.calls[0][0].value).toBe(50);
  });

  it.each(["vertical", "horizontal"] as const)(
    "writes no No data label over a stack's other values, and keeps the stop (%s)",
    (direction) => {
      const root = serverRender(
        <BarChart
          title="T"
          stacked
          direction={direction}
          categories={["a", "b"]}
          series={[
            { name: "s", data: [null, 4] },
            { name: "t", data: [3, 5] },
          ]}
        />,
      );
      // Nothing visible says it: the stop is a guide along the category, named as ever.
      expect(root.querySelector("text.raster-bar__missing")).toBeNull();
      const stop = root.querySelector("path.raster-missing")!;
      expect(stop.getAttribute("aria-label")).toBe("s, a: No data, 1 of 2");
      expect(stop.getAttribute("tabindex")).not.toBeNull();
      expect(missingLabelsClear(root)).toEqual([]);
    },
  );

  it.each(["vertical", "horizontal"] as const)(
    "writes one No data label for a stacked column with nothing in it (%s)",
    (direction) => {
      const root = serverRender(
        <BarChart
          title="T"
          stacked
          direction={direction}
          categories={["a", "b"]}
          series={[
            { name: "s", data: [null, 4] },
            { name: "t", data: [null, 5] },
          ]}
        />,
      );
      const labels = root.querySelectorAll("text.raster-bar__missing");
      expect(labels).toHaveLength(1);
      expect(labels[0].getAttribute("aria-label")).toBe("s, a: No data, 1 of 2");
      // The other series' stop is still there, named.
      expect(root.querySelector("path.raster-missing")?.getAttribute("aria-label")).toBe(
        "t, a: No data, 1 of 2",
      );
      expect(missingLabelsClear(root)).toEqual([]);
    },
  );

  it("puts a negative-only chart's label below the zero line, rotated when the slot is narrow", () => {
    const root = serverRender(
      <BarChart
        title="T"
        categories={Array.from({ length: 10 }, (_, i) => `c${i}`)}
        series={["N", "S", "T"].map((name, si) => ({
          name,
          data: Array.from({ length: 10 }, (_, i) => (si === 0 && i === 1 ? null : -(i + 1))),
        }))}
      />,
    );
    const label = root.querySelector("text.raster-bar__missing")!;
    expect(label.getAttribute("transform")).toMatch(/^rotate\(-90/);
    expect(label.getAttribute("text-anchor")).toBe("end");
    expect(missingLabelsClear(root)).toEqual([]);
  });

  it("puts a negative-only chart's label centred below the zero line when the slot is wide enough", () => {
    const root = serverRender(
      <BarChart
        title="T"
        data={[
          { label: "a", value: -5 },
          { label: "b", value: null },
        ]}
      />,
    );
    const label = root.querySelector("text.raster-bar__missing")!;
    const zero = root.querySelector("line.raster-chart__grid--zero, line.raster-chart__axis")!;
    expect(label.getAttribute("text-anchor")).toBe("middle");
    expect(label.hasAttribute("transform")).toBe(false);
    expect(at(label, "y", "y")).toBeGreaterThan(at(zero, "y1", "y"));
    expect(missingLabelsClear(root)).toEqual([]);
  });

  it("puts a horizontal negative-only chart's label before the zero line", () => {
    const root = serverRender(
      <BarChart
        title="T"
        direction="horizontal"
        data={[
          { label: "a", value: -5 },
          { label: "b", value: null },
        ]}
      />,
    );
    const label = root.querySelector("text.raster-bar__missing")!;
    expect(label.getAttribute("text-anchor")).toBe("end");
    expect(missingLabelsClear(root)).toEqual([]);
  });

  it("stacks around a missing segment: the others still stack, that one is absent", () => {
    const root = serverRender(
      <BarChart
        title="S"
        stacked
        categories={["a"]}
        series={[
          { name: "N", data: [1] },
          { name: "M", data: [null] },
          { name: "T", data: [2] },
        ]}
      />,
    );
    const axis = valueAxis(root)!;
    const t = bars(root).find((b) => b.name.startsWith("T,"))!;
    expect(axis.valueAt(t.y + t.height)).toBeCloseTo(1, 1);
    expect(axis.valueAt(t.y)).toBeCloseTo(3, 1);
    expect(bars(root).filter((b) => b.height > 0)).toHaveLength(2);
  });

  it("accepts null for a value in the types", () => {
    const datum: BarDatum = { label: "a", value: null };
    const series: BarSeries = { name: "s", data: [1, null] };
    expect([datum, series]).toHaveLength(2);
  });
});

const groupNames = (root: Element) =>
  [...root.querySelectorAll("g[role=group]")].map((g) => g.getAttribute("aria-label"));

describe("BarChart series group names", () => {
  it("count the points drawn, while mark places count every stop", () => {
    const root = serverRender(
      <BarChart
        title="T"
        categories={["a", "b", "c"]}
        series={[
          { name: "s", data: [1, null, 3] },
          { name: "t", data: [null, null, null] },
        ]}
      />,
    );
    expect(groupNames(root)).toEqual(["s, 2 points", "t, 0 points"]);
    expect(markNames(root)[1]).toBe("s, b: No data, 2 of 3");
  });
});

describe("BarChart duplicate names (#227)", () => {
  it("draws two series with the same name, with no duplicate-key warning", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { container } = render(
        <BarChart
          title="D"
          categories={SERIES_SAME.categories}
          series={SERIES_SAME.series as BarSeries[]}
        />,
      );
      expect(container.querySelectorAll("g[role=group]")).toHaveLength(2);
      expect(container.querySelectorAll("rect.raster-bar__bar")).toHaveLength(6);
      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });

  it("draws and names every bar when category labels repeat", () => {
    const root = serverRender(
      <BarChart title="D" data={LABELS.duplicate.map((label, i) => ({ label, value: i + 1 }))} />,
    );
    const names = markNames(root);
    expect(names).toHaveLength(3);
    expect(new Set(names).size).toBe(3);
  });
});

describe("BarChart single series names (#175)", () => {
  it("leaves the series out of a mark's name when there is one series, and keeps it for two", () => {
    const one = serverRender(
      <BarChart title="T" categories={["a", "b"]} series={[{ name: "Sales", data: [1, 2] }]} />,
    );
    expect(markNames(one)).toEqual(["a: 1, 1 of 2", "b: 2, 2 of 2"]);
    const two = serverRender(
      <BarChart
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
});

describe("BarChart long series", () => {
  it("renders 130,000 values without overflowing the call stack", () => {
    const count = 130_000;
    // As a string: parsing that many bars into the test DOM is slow and heavy.
    const html = renderToString(
      <BarChart
        title="T"
        categories={Array.from({ length: count }, (_, i) => `c${i}`)}
        series={[{ name: "s", data: Array.from({ length: count }, (_, i) => i) }]}
      />,
    );
    expect(html).toContain("130,000 points");
  }, 30_000);
});

describe("BarChart baseline over the bars", () => {
  // The stacked separator is a 2px stroke around each bar: it must not erase the axis or zero line.
  it.each([
    ["stacked", { stacked: true }],
    ["grouped", {}],
  ])("draws the axis and the zero line after the bars (%s)", (_, props) => {
    for (const direction of ["vertical", "horizontal"] as const) {
      for (const data of [
        [3, 5],
        [3, -5],
      ]) {
        const root = serverRender(
          <BarChart
            title="T"
            direction={direction}
            categories={["a", "b"]}
            series={[
              { name: "s", data },
              { name: "t", data },
            ]}
            {...props}
          />,
        );
        const last = [...root.querySelectorAll("rect.raster-bar__bar")].at(-1)!;
        const baselines = root.querySelectorAll(
          "line.raster-chart__axis, line.raster-chart__grid--zero, line.raster-chart__edge",
        );
        expect(baselines.length).toBeGreaterThan(0);
        for (const line of baselines) {
          expect(
            last.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING,
            `${direction} ${data}: ${line.getAttribute("class")}`,
          ).toBeTruthy();
        }
      }
    }
  });
});
