import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { axe } from "../../test-utils/axe.js";
import { focusedName, openTable, press, tableText, tabStops } from "../../test-utils/chart.js";
import { RadarChart } from "./RadarChart.js";
import {
  drawnAsNamed,
  markNames,
  markerCentre,
  pathPoints,
  serverRender,
  sound,
  summaryText,
  tableRows,
} from "../../test-utils/invariants.js";
import { eachMissing } from "../../test-utils/known.js";

const AXES = ["Speed", "Power", "Range"];
const SERIES = [
  { name: "Alpha", data: [3, 4, 5] },
  { name: "Beta", data: [5, 2, 1] },
];

describe("RadarChart structure", () => {
  it("is a figure with a title, summary, chart group and series groups", () => {
    const { container } = render(<RadarChart axes={AXES} series={SERIES} title="Specs" />);
    const figure = screen.getByRole("figure", { name: "Specs" });
    expect(document.getElementById(figure.getAttribute("aria-describedby")!)?.textContent).toBe(
      "Radar chart, 2 series, 6 points. Speed to Range. Values from 1 to 5. Value axis from 0 to 5.",
    );
    expect(container.querySelector("svg")?.getAttribute("role")).toBe("group");
    screen.getByRole("group", { name: "Alpha, 3 points" });
  });

  it("labels points {series}, {axis}: {value}, n of m with marker shapes", () => {
    render(<RadarChart axes={AXES} series={SERIES} title="Specs" />);
    const a = screen.getByRole("img", { name: "Alpha, Power: 4, 2 of 3" });
    const b = screen.getByRole("img", { name: "Beta, Power: 2, 2 of 3" });
    expect(a.getAttribute("d")).not.toBe(b.getAttribute("d"));
  });

  it("makes points toggle buttons when clickable", () => {
    const onMarkClick = vi.fn();
    render(<RadarChart axes={AXES} series={SERIES} title="Specs" onMarkClick={onMarkClick} />);
    const p = screen.getByRole("button", { name: /^Beta, Range/ });
    fireEvent.click(p);
    expect(onMarkClick).toHaveBeenCalledWith({
      index: { series: 1, point: 2 },
      value: 1,
      datum: undefined,
    });
    expect(p.getAttribute("aria-pressed")).toBe("true");
  });

  it("has a formatted data table", () => {
    render(<RadarChart axes={AXES} series={SERIES} title="Specs" formatValue={(v) => `${v}/5`} />);
    expect(tableText(openTable())).toEqual([
      ["Axis", "Alpha", "Beta"],
      ["Speed", "3/5", "5/5"],
      ["Power", "4/5", "2/5"],
      ["Range", "5/5", "1/5"],
    ]);
  });

  it("uses a fixed size when given, otherwise a square that fills the container", () => {
    const { container, rerender } = render(
      <RadarChart axes={AXES} series={SERIES} title="S" size={240} max={10} levels={2} />,
    );
    const plot = container.querySelector<HTMLElement>(".raster-chart__plot")!;
    expect(plot.style.width).toBe("240px");
    expect(container.querySelectorAll(".raster-radar__grid")).toHaveLength(2);
    rerender(<RadarChart axes={AXES} series={SERIES} title="S" />);
    expect(plot.style.aspectRatio).toMatch(/^1/);
  });
});

describe("RadarChart axis labels", () => {
  it("anchor away from the centre, and fit beside the web", () => {
    const axes = ["Perceivable", "Operable", "Understandable", "Robust"];
    const { container } = render(
      <RadarChart axes={axes} series={[{ name: "A", data: [1, 2, 3, 4] }]} size={300} title="R" />,
    );
    const labels = [...container.querySelectorAll(".raster-radar__label")];
    // Top, right, bottom, left.
    expect(labels.map((l) => l.getAttribute("text-anchor"))).toEqual([
      "middle",
      "start",
      "middle",
      "end",
    ]);
    // "Operable" (56 px) starts beside the web and ends inside the 300 px chart.
    const right = labels[1];
    expect(Number(right.getAttribute("x")) + 8 * 7).toBeLessThanOrEqual(300);
    expect(labels.map((l) => l.textContent)).toEqual(axes);
  });

  it("cut side labels too long for the margin", () => {
    const { container } = render(
      <RadarChart
        axes={["Top", "A very long axis name indeed", "Bottom", "Left"]}
        series={[{ name: "A", data: [1, 2, 3, 4] }]}
        size={200}
        title="R"
      />,
    );
    // 30% of 200 px, less 14, leaves 46 px: 6 characters.
    expect(container.querySelectorAll(".raster-radar__label")[1].textContent).toBe("A ver…");
  });
});

describe("RadarChart keyboard", () => {
  it("wraps round the axes and moves between series", () => {
    render(<RadarChart axes={AXES} series={SERIES} title="S" onSelect={() => {}} />);
    expect(tabStops()).toEqual(["Alpha, Speed: 3, 1 of 3"]);
    press(screen.getByRole("button", { name: /^Alpha, Speed/ }), "ArrowLeft");
    expect(focusedName()).toBe("Alpha, Range: 5, 3 of 3");
    press(screen.getByRole("button", { name: /^Alpha, Range/ }), "ArrowDown");
    expect(focusedName()).toBe("Beta, Range: 1, 3 of 3");
    press(screen.getByRole("button", { name: /^Beta, Range/ }), "Home");
    expect(focusedName()).toBe("Beta, Speed: 5, 1 of 3");
    const p = screen.getByRole("button", { name: /^Beta, Speed/ });
    press(p, " ");
    expect(p.getAttribute("aria-pressed")).toBe("true");
    press(p, "Escape");
    expect(p.getAttribute("aria-pressed")).toBe("false");
  });

  it("stops on each axis a short series lacks, saying No data, so positions match the table", () => {
    const axes = ["A", "B", "C", "D", "E"];
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <RadarChart
        axes={axes}
        series={[
          { name: "Short", data: [1, 2, 3] },
          { name: "Long", data: [1, 2, 3, 4, 5, 6] },
        ]}
        title="Partial"
      />,
    );
    screen.getByRole("group", { name: "Short, 3 points" });
    // Extra values past the last axis are ignored.
    screen.getByRole("group", { name: "Long, 5 points" });
    press(screen.getByRole("img", { name: "Short, A: 1, 1 of 5" }), "End");
    expect(focusedName()).toBe("Short, E: No data, 5 of 5");
    press(document.activeElement!, "ArrowRight");
    expect(focusedName()).toBe("Short, A: 1, 1 of 5");
    expect(tabStops()).toHaveLength(1);
    expect(tableText(openTable())[4]).toEqual(["D", "No data", "4"]);
    warn.mockRestore();
  });
});

describe("RadarChart axe", () => {
  it("has no violations", async () => {
    const { container } = render(<RadarChart axes={AXES} series={SERIES} title="S" />);
    openTable();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("RadarChart lineStyle option", () => {
  const styled = [
    { name: "Alpha", data: [3, 4, 5], lineStyle: "dashed" as const },
    { name: "Beta", data: [5, 2, 1], lineStyle: "dotted" as const },
    { name: "Gamma", data: [2, 2, 2] },
    { name: "Delta", data: [1, 3, 1], lineStyle: "solid" as const },
  ];

  it("marks each styled outline with a modifier and repeats it in the legend", () => {
    const { container } = render(<RadarChart axes={AXES} series={styled} title="Specs" />);
    expect(
      [...container.querySelectorAll("polygon.raster-radar__line")].map((l) =>
        l.getAttribute("class"),
      ),
    ).toEqual([
      "raster-radar__line raster-radar__line--dashed",
      "raster-radar__line raster-radar__line--dotted",
      "raster-radar__line",
      // "solid" is the same as unset.
      "raster-radar__line",
    ]);
    expect(
      [...container.querySelectorAll("svg.raster-legend__swatch line")].map((l) =>
        l.getAttribute("class"),
      ),
    ).toEqual([
      "raster-legend__line raster-legend__line--dashed",
      "raster-legend__line raster-legend__line--dotted",
      "raster-legend__line",
      "raster-legend__line",
    ]);
  });

  it("treats an unknown lineStyle (from plain JS) as unset", () => {
    const { container } = render(
      <RadarChart
        axes={AXES}
        series={[{ name: "A", data: [1, 2, 3], lineStyle: "wavy" as "dashed" }]}
        title="S"
      />,
    );
    expect(container.querySelector("polygon.raster-radar__line")?.getAttribute("class")).toBe(
      "raster-radar__line",
    );
  });

  it("has no axe violations", async () => {
    const { container } = render(<RadarChart axes={AXES} series={styled} title="Specs" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

// Known bugs, written red first (#219). Each `it.fails` names its issue and
// flips when the fix lands: then make it a plain `it`.
describe("RadarChart missing values (#186)", () => {
  const draw = (missing: number) =>
    serverRender(
      <RadarChart
        title="T"
        axes={["a", "b", "c"]}
        series={[{ name: "s", data: [5, missing, 8] }]}
      />,
    );
  const drawn = (root: Element) =>
    [...root.querySelectorAll(".raster-radar__point")].filter((m) => m.getAttribute("d"));

  eachMissing("is sound", undefined, (m) => {
    expect(sound(draw(m))).toEqual([]);
  });

  eachMissing("says No data in the table", undefined, (m) => {
    expect(tableRows(draw(m))[1]).toEqual(["b", "No data"]);
  });

  // Decision D5: a missing value breaks the outline at its axis, so it has no point.
  eachMissing("draws no point for it, and never names it as a number", undefined, (m) => {
    const root = draw(m);
    expect(drawn(root)).toHaveLength(2);
    for (const name of markNames(root)) expect(name).not.toMatch(/: (0|NaN|-?∞),/);
  });

  // #226: max={0} can't be a scale; it is ignored, with a warning in development.
  it("treats max={0} as invalid: warns and uses the automatic max", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const draw = (max?: number) =>
        serverRender(
          <RadarChart
            title="T"
            axes={["a", "b", "c"]}
            series={[{ name: "s", data: [0, 5, 3] }]}
            max={max}
          />,
        );
      const root = draw(0);
      expect(sound(root)).toEqual([]);
      expect(warn).toHaveBeenCalledWith(
        "[raster] RadarChart: max is 0; it must be a number above 0, so 5 is used.",
      );
      expect(root.innerHTML).toBe(draw().innerHTML);
    } finally {
      warn.mockRestore();
    }
  });

  it.each([
    ["NaN", NaN],
    ["a negative number", -5],
    ["Infinity", Infinity],
    ["-Infinity", -Infinity],
  ])("treats a max of %s as invalid: warns, and draws as with no max", (_, max) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const draw = (m?: number) =>
        serverRender(
          <RadarChart
            title="T"
            axes={["a", "b", "c"]}
            series={[{ name: "s", data: [0, 5, 3] }]}
            max={m}
          />,
        );
      const root = draw(max);
      expect(sound(root)).toEqual([]);
      expect(warn).toHaveBeenCalledWith(
        `[raster] RadarChart: max is ${max}; it must be a number above 0, so 5 is used.`,
      );
      expect(root.innerHTML).toBe(draw().innerHTML);
      expect(root.innerHTML).not.toMatch(/NaN|Infinity/);
    } finally {
      warn.mockRestore();
    }
  });

  it("does not warn for a valid max", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      serverRender(
        <RadarChart title="T" axes={["a", "b"]} series={[{ name: "s", data: [1, 2] }]} max={10} />,
      );
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it("breaks the outline at the missing axis: an open outline through the present points", () => {
    const root = serverRender(
      <RadarChart
        title="T"
        axes={["a", "b", "c", "d"]}
        series={[{ name: "s", data: [5, null, 8, 6] }]}
      />,
    );
    expect(root.querySelector("polygon.raster-radar__line")).toBeNull();
    // c, d, a in order round the ring: one open run, not closed.
    const line = root.querySelector("path.raster-radar__line")!.getAttribute("d")!;
    expect(line.match(/M/g)).toHaveLength(1);
    expect(line).not.toMatch(/Z/);
    expect(pathPoints(line)).toHaveLength(3);
    // The fill is a sector back to the centre.
    expect(root.querySelector("path.raster-radar__area")?.getAttribute("d")).toMatch(/Z$/);
    expect(sound(root)).toEqual([]);
  });

  it("keeps the polygon when nothing is missing", () => {
    const root = serverRender(
      <RadarChart title="T" axes={["a", "b", "c"]} series={[{ name: "s", data: [1, 2, 3] }]} />,
    );
    expect(root.querySelector("polygon.raster-radar__line")).not.toBeNull();
    expect(root.querySelector(".raster-missing")).toBeNull();
  });

  it("stops the keyboard on it, named No data, and doesn't call onMarkClick", () => {
    const onMarkClick = vi.fn();
    render(
      <RadarChart
        title="T"
        axes={["a", "b", "c"]}
        series={[{ name: "s", data: [5, null, 8] }]}
        onMarkClick={onMarkClick}
      />,
    );
    press(screen.getByRole("button", { name: /a: 5, 1 of 3$/ }), "ArrowRight");
    expect(focusedName()).toBe("b: No data, 2 of 3");
    press(document.activeElement!, "Enter");
    expect(onMarkClick).not.toHaveBeenCalled();
    press(document.activeElement!, "ArrowLeft");
    press(document.activeElement!, "Enter");
    expect(onMarkClick).toHaveBeenCalledTimes(1);
    expect(onMarkClick.mock.calls[0][0].value).toBe(5);
  });

  it("summarises present values and says how many are missing", () => {
    expect(summaryText(draw(NaN))).toBe(
      "Radar chart, 2 points. No data for 1 point. a to c. Values from 5 to 8. Value axis from 0 to 8.",
    );
  });

  it("says No data in the plot and the summary when every value is missing", () => {
    const root = serverRender(
      <RadarChart title="T" axes={["a", "b"]} series={[{ name: "s", data: [null, NaN] }]} />,
    );
    expect(root.querySelector(".raster-chart__no-data")?.textContent).toBe("No data");
    expect(summaryText(root)).toBe("Radar chart. No data.");
    expect(sound(root)).toEqual([]);
    // No value rings; the axes and their names stay, and the stops are still there.
    expect(root.querySelectorAll(".raster-radar__grid")).toHaveLength(0);
    expect(
      [...root.querySelectorAll("text.raster-chart__tick")].map((t) => t.textContent).sort(),
    ).toEqual(["No data", "a", "b"]);
    expect(markNames(root)).toEqual(["a: No data, 1 of 2", "b: No data, 2 of 2"]);
  });

  it("ignores values beyond the axes and warns in development (decision D3)", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const root = serverRender(
      <RadarChart title="T" axes={["a", "b"]} series={[{ name: "s", data: [1, 2, 3, 4] }]} />,
    );
    expect(markNames(root)).toHaveLength(2);
    expect(warn).toHaveBeenCalledWith(
      '[raster] RadarChart series "s" has 4 values for 2 axes: the extra 2 are ignored.',
    );
    warn.mockRestore();
  });
});

describe("RadarChart negative values (#226)", () => {
  // A negative value is invalid: it is treated like a missing one (no point, outline broken,
  // a stop reading "No data") but says its real value and "cannot be drawn".
  const root = () =>
    serverRender(
      <RadarChart title="T" axes={["a", "b", "c"]} series={[{ name: "s", data: [50, -40, 30] }]} />,
    );

  it("draws no point and breaks the outline at its axis, as a missing value does", () => {
    const r = root();
    expect(r.querySelectorAll(".raster-radar__point")).toHaveLength(2);
    expect(r.querySelector("polygon.raster-radar__line")).toBeNull();
    expect(r.querySelector("path.raster-radar__line")!.getAttribute("d")!.match(/M/g)).toHaveLength(
      1,
    );
    expect(r.querySelectorAll(".raster-missing")).toHaveLength(1);
    expect(drawnAsNamed(r)).toEqual([]);
    expect(sound(r)).toEqual([]);
  });

  it("names it with its real value and cannot be drawn, in the name and the table", () => {
    const r = root();
    expect(markNames(r)[1]).toBe("b: −40, cannot be drawn, 2 of 3");
    expect(tableRows(r)[1]).toEqual(["b", "-40, cannot be drawn"]);
  });

  it("says how many values aren't shown in the summary, apart from missing ones", () => {
    expect(summaryText(root())).toBe(
      "Radar chart, 2 points. 1 point cannot be drawn. a to c. Values from 30 to 50. Value axis from 0 to 50.",
    );
    const both = serverRender(
      <RadarChart
        title="T"
        axes={["a", "b", "c", "d"]}
        series={[{ name: "s", data: [5, null, -1, -2] }]}
      />,
    );
    expect(summaryText(both)).toContain("No data for 1 point. 2 points cannot be drawn.");
  });

  it("leaves a negative value out of the automatic max", () => {
    const r = serverRender(
      <RadarChart title="T" axes={["a", "b", "c"]} series={[{ name: "s", data: [2, -500, 4] }]} />,
    );
    const spoke = r.querySelector("line.raster-chart__axis")!;
    const c = { x: Number(spoke.getAttribute("x1")), y: Number(spoke.getAttribute("y1")) };
    // 4 is the largest value, so the point for 2 is half way out.
    const half = markerCentre(r.querySelectorAll(".raster-radar__point")[0].getAttribute("d")!);
    const outer = Number(spoke.getAttribute("y1")) - Number(spoke.getAttribute("y2"));
    expect(Math.hypot(half.x - c.x, half.y - c.y)).toBeCloseTo(outer / 2, 0);
  });

  it("stops the keyboard on it, selects it, and doesn't call onMarkClick", () => {
    const onMarkClick = vi.fn();
    const onSelect = vi.fn();
    render(
      <RadarChart
        title="T"
        axes={["a", "b", "c"]}
        series={[{ name: "s", data: [5, -40, 8] }]}
        onMarkClick={onMarkClick}
        onSelect={onSelect}
      />,
    );
    press(screen.getByRole("button", { name: /a: 5, 1 of 3$/ }), "ArrowRight");
    expect(focusedName()).toBe("b: −40, cannot be drawn, 2 of 3");
    press(document.activeElement!, "Enter");
    expect(onMarkClick).not.toHaveBeenCalled();
    expect(onSelect).toHaveBeenCalledWith({ series: 0, point: 1 });
  });

  it("says what cannot be drawn, not No data, when every value is negative or missing", () => {
    const r = serverRender(
      <RadarChart title="T" axes={["a", "b"]} series={[{ name: "s", data: [-1, null] }]} />,
    );
    expect(r.querySelector(".raster-chart__no-data")?.textContent).toBe("1 point cannot be drawn");
    expect(summaryText(r)).toBe("Radar chart. No data for 1 point. 1 point cannot be drawn.");
  });

  it("warns with the series, axis and value of a negative value, with an ASCII hyphen", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      serverRender(
        <RadarChart
          title="T"
          axes={["Speed", "Power"]}
          series={[{ name: "Team A", data: [-20, 5, 7] }]}
        />,
      );
      expect(warn).toHaveBeenCalledWith(
        '[raster] RadarChart: "Team A", "Speed" is -20; the scale starts at 0, so it is not drawn.',
      );
      expect(warn).toHaveBeenCalledWith(
        '[raster] RadarChart series "Team A" has 3 values for 2 axes: the extra 1 is ignored.',
      );
    } finally {
      warn.mockRestore();
    }
  });

  it("gives a custom mark the real value and the state as separate parts, and y composed", () => {
    const r = serverRender(
      <RadarChart
        title="T"
        axes={["a", "b", "c"]}
        series={[{ name: "s", data: [5, -1, null] }]}
        labels={{ mark: ({ x, y, value, state }) => `${x} | ${y} | ${value} | ${state ?? "-"}` }}
      />,
    );
    expect(markNames(r)).toEqual([
      "a | 5 | 5 | -",
      "b | −1, cannot be drawn | −1 | cannot be drawn",
      "c | No data | No data | -",
    ]);
  });

  it("translates cannot be drawn with labels.cannotDraw", () => {
    const r = serverRender(
      <RadarChart
        title="T"
        axes={["a", "b"]}
        series={[{ name: "s", data: [5, -1] }]}
        labels={{ cannotDraw: "nicht angezeigt" }}
      />,
    );
    expect(markNames(r)[1]).toBe("b: −1, nicht angezeigt, 2 of 2");
  });
});

const groupNames = (root: Element) =>
  [...root.querySelectorAll("g[role=group]")].map((g) => g.getAttribute("aria-label"));

describe("RadarChart series group names", () => {
  it("count the points drawn, not those missing or that cannot be drawn", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const root = serverRender(
        <RadarChart
          title="T"
          axes={["a", "b", "c", "d"]}
          series={[{ name: "s", data: [1, null, -2, 4] }]}
        />,
      );
      expect(groupNames(root)).toEqual(["s, 2 points"]);
      expect(markNames(root)[2]).toBe("c: −2, cannot be drawn, 3 of 4");
    } finally {
      warn.mockRestore();
    }
  });
});

describe("RadarChart duplicate series names (#227)", () => {
  it("draws both series, with no duplicate-key warning", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { container } = render(
        <RadarChart
          title="D"
          axes={["a", "b", "c"]}
          series={[
            { name: "Sales", data: [1, 2, 3] },
            { name: "Sales", data: [4, 5, 6] },
          ]}
        />,
      );
      expect(container.querySelectorAll("g[role=group]")).toHaveLength(2);
      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });
});

describe("RadarChart values above an author's max", () => {
  const draw = () =>
    serverRender(
      <RadarChart
        title="T"
        axes={["a", "b", "c"]}
        series={[{ name: "s", data: [5, 14, 3] }]}
        max={10}
      />,
    );

  it("draws no point and breaks the outline at its axis", () => {
    const r = draw();
    expect(r.querySelectorAll(".raster-radar__point")).toHaveLength(2);
    expect(r.querySelector("polygon.raster-radar__line")).toBeNull();
    expect(r.querySelectorAll(".raster-missing")).toHaveLength(1);
    expect(drawnAsNamed(r)).toEqual([]);
    expect(sound(r)).toEqual([]);
  });

  it("names it with its real value and cannot be drawn, in the stop and the table", () => {
    const r = draw();
    expect(markNames(r)[1]).toBe("b: 14, cannot be drawn, 2 of 3");
    expect(tableRows(r)[1]).toEqual(["b", "14, cannot be drawn"]);
  });

  it("counts it as cannot be drawn, and says the scale", () => {
    expect(summaryText(draw())).toBe(
      "Radar chart, 2 points. 1 point cannot be drawn. a to c. Values from 3 to 5. Value axis from 0 to 10.",
    );
  });

  it("warns in development, naming the datum and the scale", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      draw();
      expect(warn).toHaveBeenCalledWith(
        '[raster] RadarChart: "s", "b" is 14; the scale ends at 10, so it is not drawn.',
      );
    } finally {
      warn.mockRestore();
    }
  });

  it("keeps a value equal to max", () => {
    const r = serverRender(
      <RadarChart title="T" axes={["a", "b"]} series={[{ name: "s", data: [10, 4] }]} max={10} />,
    );
    expect(r.querySelectorAll(".raster-radar__point")).toHaveLength(2);
    expect(summaryText(r)).toContain("Value axis from 0 to 10.");
    expect(summaryText(r)).not.toContain("cannot be drawn");
  });

  it("says what cannot be drawn, not No data, when every value is above max", () => {
    const r = serverRender(
      <RadarChart title="T" axes={["a", "b"]} series={[{ name: "s", data: [14, 20] }]} max={10} />,
    );
    expect(r.querySelector(".raster-chart__no-data")?.textContent).toBe("2 points cannot be drawn");
    expect(summaryText(r)).toBe("Radar chart. 2 points cannot be drawn.");
  });

  it("says the scale of an automatic max too, formatted by formatValue and the locale", () => {
    const auto = serverRender(
      <RadarChart title="T" axes={["a", "b"]} series={[{ name: "s", data: [1200, 400] }]} />,
    );
    expect(summaryText(auto)).toContain("Value axis from 0 to 1,200.");
    const custom = serverRender(
      <RadarChart
        title="T"
        axes={["a", "b"]}
        series={[{ name: "s", data: [1, 2] }]}
        formatValue={(v) => `${v}%`}
      />,
    );
    expect(summaryText(custom)).toContain("Value axis from 0% to 2%.");
  });

  it("leaves the scale out when nothing is drawn", () => {
    const r = serverRender(
      <RadarChart title="T" axes={["a", "b"]} series={[{ name: "s", data: [null, null] }]} />,
    );
    expect(summaryText(r)).toBe("Radar chart. No data.");
  });
});

describe("RadarChart single series names (#175)", () => {
  it("leaves the series out of a mark's name when there is one series, and keeps it for two", () => {
    const one = serverRender(
      <RadarChart title="T" axes={["a", "b", "c"]} series={[{ name: "Sales", data: [1, 2, 3] }]} />,
    );
    expect(markNames(one)[0]).toBe("a: 1, 1 of 3");
    const two = serverRender(
      <RadarChart
        title="T"
        axes={["a", "b", "c"]}
        series={[
          { name: "Sales", data: [1, 2, 3] },
          { name: "Costs", data: [3, 2, 1] },
        ]}
      />,
    );
    expect(markNames(two)[0]).toBe("Sales, a: 1, 1 of 3");
  });
});
