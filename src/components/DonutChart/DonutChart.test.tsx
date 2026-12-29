import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { axe } from "../../test-utils/axe.js";
import { focusedName, openTable, press, tableText, tabStops } from "../../test-utils/chart.js";
import { DonutChart } from "./DonutChart.js";
import type { DonutDatum } from "./DonutChart.js";
import {
  markNames,
  nameParts,
  serverRender,
  sound,
  summaryText,
  tableRows,
} from "../../test-utils/invariants.js";
import { eachMissing } from "../../test-utils/known.js";

const DATA = [
  { label: "Pass", value: 60, color: "green" },
  { label: "Fail", value: 30, color: "red" },
  { label: "N/A", value: 10, color: "grey" },
];

describe("DonutChart structure", () => {
  it("is a figure with a title, summary and chart group", () => {
    const { container } = render(<DonutChart data={DATA} title="Results" />);
    const figure = screen.getByRole("figure", { name: "Results" });
    expect(document.getElementById(figure.getAttribute("aria-describedby")!)?.textContent).toBe(
      "Donut chart, 3 points. Values from 10 to 60.",
    );
    expect(container.querySelector("svg")?.getAttribute("role")).toBe("group");
  });

  it("labels static segments with value, percentage and position", () => {
    render(<DonutChart data={DATA} title="R" />);
    expect(screen.getAllByRole("img").map((el) => el.getAttribute("aria-label"))).toEqual([
      "Pass: 60 (60%), 1 of 3",
      "Fail: 30 (30%), 2 of 3",
      "N/A: 10 (10%), 3 of 3",
    ]);
  });

  it("skips zero-value segments in the drawing and the count, but keeps them in the table", () => {
    const data = [...DATA, { label: "Empty", value: 0, color: "blue" }];
    render(<DonutChart data={data} title="R" />);
    expect(screen.getAllByRole("img")).toHaveLength(3);
    screen.getByRole("img", { name: "N/A: 10 (10%), 3 of 3" });
    expect(tableText(openTable()).at(-1)).toEqual(["Empty", "0", "0%"]);
  });

  it("renders centre content and a legend", () => {
    const { container } = render(
      <DonutChart data={DATA} title="R" showLegend>
        <strong>100</strong>
      </DonutChart>,
    );
    expect(container.querySelector(".raster-donut__centre")?.textContent).toBe("100");
    expect(container.querySelectorAll(".raster-legend__swatch")).toHaveLength(3);
  });

  it("puts the draw-in animation in CSS, driven by custom properties", () => {
    render(<DonutChart data={DATA} title="R" />);
    const seg = screen.getByRole("img", { name: /^Fail/ }) as unknown as SVGElement;
    expect(seg.style.animation).toBe("");
    expect(seg.style.getPropertyValue("--donut-delay")).toMatch(/ms$/);
    expect(seg.style.getPropertyValue("--donut-duration")).toMatch(/ms$/);
  });

  it("has a data table with formatted values and percentages", () => {
    render(<DonutChart data={DATA} title="Results" formatValue={(v) => `${v} items`} />);
    const table = openTable();
    expect(screen.getByRole("table", { name: "Data for Results" })).toBe(table);
    expect(tableText(table)).toEqual([
      ["Category", "Value", "Percentage"],
      ["Pass", "60 items", "60%"],
      ["Fail", "30 items", "30%"],
      ["N/A", "10 items", "10%"],
    ]);
  });
});

describe("DonutChart sizing", () => {
  it("has a fixed size when given one", () => {
    const { container } = render(<DonutChart data={DATA} title="R" size={200} />);
    const plot = container.querySelector<HTMLElement>(".raster-chart__plot")!;
    expect(plot.style.width).toBe("200px");
    expect(plot.style.height).toBe("200px");
    expect(container.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 200 200");
  });

  it("otherwise fills its container as a square", () => {
    const { container } = render(<DonutChart data={DATA} title="R" />);
    const plot = container.querySelector<HTMLElement>(".raster-chart__plot")!;
    expect(plot.style.aspectRatio).toMatch(/^1/);
    expect(plot.style.width).toBe("");
  });
});

describe("DonutChart keyboard and selection", () => {
  it("moves round the ring with any arrow, wrapping, and Home/End", () => {
    render(<DonutChart data={DATA} title="R" />);
    expect(tabStops()).toEqual(["Pass: 60 (60%), 1 of 3"]);
    const seg = (n: RegExp) => screen.getByRole("img", { name: n });
    press(seg(/^Pass/), "ArrowRight");
    expect(focusedName()).toMatch(/^Fail/);
    press(seg(/^Fail/), "ArrowDown");
    expect(focusedName()).toMatch(/^N\/A/);
    press(seg(/^N\/A/), "ArrowRight");
    expect(focusedName()).toMatch(/^Pass/);
    press(seg(/^Pass/), "ArrowUp");
    expect(focusedName()).toMatch(/^N\/A/);
    press(seg(/^N\/A/), "Home");
    expect(focusedName()).toMatch(/^Pass/);
    press(seg(/^Pass/), "End");
    expect(focusedName()).toMatch(/^N\/A/);
  });

  it("toggles with click, Enter and Space; Escape clears within the chart", () => {
    const onMarkClick = vi.fn();
    const onSelect = vi.fn();
    render(<DonutChart data={DATA} title="R" onMarkClick={onMarkClick} onSelect={onSelect} />);
    const fail = screen.getByRole("button", { name: /^Fail/ });
    fireEvent.click(fail);
    expect(onMarkClick).toHaveBeenCalledWith({ index: 1, value: DATA[1].value, datum: DATA[1] });
    expect(onSelect).toHaveBeenCalledWith(1);
    expect(fail.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: /^Pass/ }).hasAttribute("data-dimmed")).toBe(true);
    press(fail, "Enter");
    expect(fail.getAttribute("aria-pressed")).toBe("false");
    press(fail, " ");
    press(fail, "Escape");
    expect(fail.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("status").textContent).toBe("Selection cleared");
  });
});

describe("DonutChart axe", () => {
  it("has no violations, static and interactive", async () => {
    const { container, unmount } = render(<DonutChart data={DATA} title="R" showLegend />);
    openTable();
    expect(await axe(container)).toHaveNoViolations();
    unmount();
    const { container: c2 } = render(<DonutChart data={DATA} title="R" onSelect={() => {}} />);
    expect(await axe(c2)).toHaveNoViolations();
  });
});

// Known bugs, written red first (#219). Each `it.fails` names its issue and
// flips when the fix lands: then make it a plain `it`.
/** Each drawn segment's share, in percent, from its name: "a: 10 (40%), 1 of 2". */
const shares = (root: Element) =>
  markNames(root).map((n) => Number(/\((-?[\d.]+)%\)$/.exec(nameParts(n)!.value)![1]));
const segments = (values: number[]) =>
  serverRender(
    <DonutChart
      title="T"
      data={values.map((value, i) => ({ label: `d${i}`, value, color: "red" }))}
    />,
  );

describe("DonutChart missing values (#186)", () => {
  eachMissing("draws the other segments, their shares summing to 100%", undefined, (m) => {
    const s = shares(segments([30, m, 10]));
    expect(s).toEqual([75, 25]);
  });

  eachMissing("says No data for it in the table", undefined, (m) => {
    expect(tableRows(segments([30, m, 10]))[1]).toEqual(["d1", "No data", "No data"]);
  });

  eachMissing("leaves it out of the names and the summary", undefined, (m) => {
    const root = segments([30, m, 10]);
    expect(markNames(root)).toEqual(["d0: 30 (75%), 1 of 2", "d2: 10 (25%), 2 of 2"]);
    expect(summaryText(root)).toBe(
      "Donut chart, 2 points. No data for 1 point. Values from 10 to 30.",
    );
    expect(sound(root)).toEqual([]);
  });

  it("says No data in the plot and the summary when every value is missing", () => {
    const root = segments([NaN, null as unknown as number]);
    expect(root.querySelector(".raster-chart__no-data")?.textContent).toBe("No data");
    expect(summaryText(root)).toBe("Donut chart. No data.");
    expect(markNames(root)).toEqual([]);
    expect(sound(root)).toEqual([]);
  });

  it("accepts null for a value in the types", () => {
    const d: DonutDatum = { label: "a", value: null, color: "red" };
    expect(d.value).toBeNull();
  });
});

describe("DonutChart negative and zero values (#226)", () => {
  const warned = (fn: (warn: ReturnType<typeof vi.spyOn>) => void) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      fn(warn);
    } finally {
      warn.mockRestore();
    }
  };

  it("draws no segment for a negative value, like a missing one: shares are of the rest", () => {
    warned(() => {
      const root = segments([10, -5, 20]);
      expect(shares(root)).toEqual([33, 67]);
      expect(markNames(root)).toEqual(["d0: 10 (33%), 1 of 2", "d2: 20 (67%), 2 of 2"]);
      expect(summaryText(root)).toBe(
        "Donut chart, 2 points. 1 point cannot be drawn. Values from 10 to 20.",
      );
      expect(sound(root)).toEqual([]);
    });
  });

  it("gives a custom mark the value and the share as separate parts, and y as in 4.1", () => {
    const root = serverRender(
      <DonutChart
        title="T"
        data={[{ label: "Rent", value: 40, color: "red" }]}
        labels={{ mark: ({ x, y, value, share }) => `${x} | ${y} | ${value} | ${share}` }}
      />,
    );
    expect(markNames(root)).toEqual(["Rent | 40 (100%) | 40 | 100%"]);
  });

  it("keeps it in the table: the value cell has its real value, the share cell says cannot be drawn", () => {
    warned(() => {
      const root = segments([10, -5, 20]);
      expect(tableRows(root)).toEqual([
        ["d0", "10", "33%"],
        ["d1", "-5", "cannot be drawn"],
        ["d2", "20", "67%"],
      ]);
    });
  });

  it("keeps a negative value in the legend", () => {
    warned(() => {
      const { container } = render(
        <DonutChart
          title="T"
          showLegend
          data={[
            { label: "Sales", value: 10, color: "green" },
            { label: "Refunds", value: -5, color: "red" },
          ]}
        />,
      );
      expect(container.querySelectorAll(".raster-legend__swatch")).toHaveLength(2);
      expect(container.querySelector(".raster-legend")?.textContent).toBe("SalesRefunds");
    });
  });

  it("warns in development, naming the segment", () => {
    warned((warn) => {
      segments([10, -5, 20]);
      expect(warn).toHaveBeenCalledWith(
        '[raster] DonutChart: "d1" is -5; a donut cannot draw a negative value, so it is not drawn.',
      );
      expect(warn).toHaveBeenCalledTimes(1);
    });
  });

  it("does not warn for zero or missing values", () => {
    warned((warn) => {
      segments([10, 0, NaN]);
      expect(warn).not.toHaveBeenCalled();
    });
  });

  it("says what cannot be drawn, not No data, when only negative values were passed", () => {
    warned(() => {
      const root = segments([-1, -2]);
      expect(summaryText(root)).toBe("Donut chart. 2 points cannot be drawn.");
      expect(markNames(root)).toEqual([]);
      expect(root.querySelector(".raster-chart__no-data")?.textContent).toBe(
        "2 points cannot be drawn",
      );
    });
  });

  it("says what cannot be drawn when a zero is all that is left beside it", () => {
    warned(() => {
      const root = segments([0, -5]);
      expect(markNames(root)).toEqual([]);
      expect(summaryText(root)).toBe(
        "Donut chart, 1 point. 1 point cannot be drawn. Values from 0 to 0.",
      );
      expect(root.querySelector(".raster-chart__no-data")?.textContent).toBe(
        "1 point cannot be drawn",
      );
    });
  });

  it("draws an empty ring in the track colour and says all values are 0 when every value is 0", () => {
    const root = segments([0, 0]);
    expect(summaryText(root)).toBe("Donut chart, 2 points. Values from 0 to 0.");
    expect(markNames(root)).toEqual([]);
    expect(root.querySelector(".raster-chart__no-data")?.textContent).toBe("All values are 0");
    const ring = root.querySelector(".raster-donut__track");
    expect(ring?.getAttribute("stroke")).toContain("--raster-grid");
    expect(ring?.getAttribute("aria-hidden")).toBe("true");
    expect(sound(root)).toEqual([]);
  });

  it("says all values are 0 beside missing values, but No data when all are missing", () => {
    expect(segments([0, NaN]).querySelector(".raster-chart__no-data")?.textContent).toBe(
      "All values are 0",
    );
    const none = segments([NaN, NaN]);
    expect(none.querySelector(".raster-chart__no-data")?.textContent).toBe("No data");
    expect(none.querySelector(".raster-donut__track")).toBeNull();
  });

  describe("the state text when nothing is drawn", () => {
    const ZEROS = [0, 0].map((value, i) => ({ label: `d${i}`, value, color: "red" }));
    const stateText = (root: Element) => root.querySelectorAll(".raster-chart__no-data");

    it("is one line of SVG text in a roomy donut", () => {
      const root = serverRender(<DonutChart title="T" size={400} data={ZEROS} />);
      expect(stateText(root)).toHaveLength(1);
      expect(stateText(root)[0].tagName.toLowerCase()).toBe("text");
      expect(stateText(root)[0].querySelector("tspan")).toBeNull();
    });

    it("wraps in a small donut, and still reads as the same sentence", () => {
      warned(() => {
        const root = serverRender(
          <DonutChart title="T" size={96} data={ZEROS.map((d) => ({ ...d, value: -5 }))} />,
        );
        const text = stateText(root)[0];
        expect(text.querySelectorAll("tspan").length).toBeGreaterThan(1);
        expect(text.textContent).toBe("2 points cannot be drawn");
        // Every line is centred on the donut's middle.
        for (const line of text.querySelectorAll("tspan"))
          expect(line.getAttribute("x")).toBe("48");
      });
    });

    for (const [name, data, words, summary] of [
      ["all zero", ZEROS, "All values are 0", "Donut chart, 2 points. Values from 0 to 0."],
      [
        "cannot be drawn",
        ZEROS.map((d) => ({ ...d, value: -5 })),
        "2 points cannot be drawn",
        "Donut chart. 2 points cannot be drawn.",
      ],
      ["no data", ZEROS.map((d) => ({ ...d, value: null })), "No data", "Donut chart. No data."],
    ] as const) {
      it(`follows the author's centre content, in the same column, never drawn over it (${name})`, () => {
        warned(() => {
          const root = serverRender(
            <DonutChart title="T" size={200} data={[...data]}>
              <strong>Total</strong>
            </DonutChart>,
          );
          // Said once in the plot: after the author's content, inside the same centred box.
          expect(stateText(root)).toHaveLength(1);
          const centre = root.querySelector(".raster-donut__centre")!;
          expect([...centre.children].map((el) => el.textContent)).toEqual(["Total", words]);
          expect(root.querySelector("svg text.raster-chart__no-data")).toBeNull();
          // And the summary says it as it does without centre content.
          expect(summaryText(root)).toBe(summary);
        });
      });
    }

    it("adds nothing to the author's centre content when there is something drawn", () => {
      const root = serverRender(
        <DonutChart title="T" size={200} data={[{ label: "a", value: 3, color: "red" }]}>
          <strong>Total</strong>
        </DonutChart>,
      );
      expect(stateText(root)).toHaveLength(0);
      expect(root.querySelector(".raster-donut__centre")?.textContent).toBe("Total");
    });
  });

  it("lets the cannot-be-drawn sentence win over all values are 0", () => {
    warned(() => {
      const root = segments([0, -5]);
      expect(root.querySelector(".raster-chart__no-data")?.textContent).toBe(
        "1 point cannot be drawn",
      );
      expect(root.querySelector(".raster-donut__track")).toBeNull();
    });
  });

  it("draws no track when a value is positive, and the allZero label can be translated", () => {
    expect(segments([0, 5]).querySelector(".raster-donut__track")).toBeNull();
    const root = serverRender(
      <DonutChart
        title="T"
        labels={{ allZero: "Alle Werte sind 0" }}
        data={[{ label: "a", value: 0, color: "red" }]}
      />,
    );
    expect(root.querySelector(".raster-chart__no-data")?.textContent).toBe("Alle Werte sind 0");
  });

  it("never gives a share below 0% or above 100%, and the drawn ones sum to 100%", () => {
    warned(() => {
      const s = shares(segments([10, -5, 20]));
      for (const p of s) {
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(100);
      }
      expect(s.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 0);
    });
  });

  it("counts a zero as a point drawn, though it has no stop", () => {
    const root = segments([3, 0, 2]);
    expect(markNames(root)).toEqual(["d0: 3 (60%), 1 of 2", "d2: 2 (40%), 2 of 2"]);
    expect(summaryText(root)).toBe("Donut chart, 3 points. Values from 0 to 3.");
  });

  it("draws no arc for a zero segment, and it can't take focus", () => {
    const root = segments([3, 0, 2]);
    expect(root.querySelectorAll(".raster-donut__segment")).toHaveLength(2);
    expect(tabStops(root)).toHaveLength(1);
    expect(tableRows(root)[1]).toEqual(["d1", "0", "0%"]);
  });

  it("counts every point when every value is zero, and does not say No data", () => {
    const root = segments([0, 0]);
    expect(summaryText(root)).toBe("Donut chart, 2 points. Values from 0 to 0.");
    expect(root.querySelectorAll(".raster-donut__segment")).toHaveLength(0);
    expect(root.querySelector(".raster-chart__no-data")?.textContent).toBe("All values are 0");
    expect(sound(root)).toEqual([]);
  });

  it("counts a tiny positive value everywhere: it is real data, drawn at its true angle", () => {
    const root = serverRender(
      <DonutChart
        title="T"
        showLegend
        formatValue={(v) => String(v)}
        data={[1e15, 1e-9, 5e14, 2].map((value, i) => ({ label: `d${i}`, value, color: "red" }))}
      />,
    );
    expect(markNames(root)).toHaveLength(4);
    expect(markNames(root)[1]).toMatch(/^d1: 1e-9 \(0%\), 2 of 4$/);
    expect(summaryText(root)).toContain("4 points");
    expect(tableRows(root).map((r) => r[0])).toEqual(["d0", "d1", "d2", "d3"]);
    expect(root.querySelectorAll(".raster-legend__swatch")).toHaveLength(4);
    expect(root.querySelectorAll(".raster-donut__segment")).toHaveLength(4);
    expect(tabStops(root)).toHaveLength(1);
    // Hairline: not inflated.
    const tiny = root.querySelectorAll(".raster-donut__segment")[1].getAttribute("d")!;
    expect(tiny).not.toMatch(/NaN/);
  });

  it("reports the author's index after a negative value is skipped", () => {
    warned(() => {
      const onMarkClick = vi.fn();
      const onSelect = vi.fn();
      const data = [
        { label: "a", value: 10, color: "red" },
        { label: "bad", value: -5, color: "red" },
        { label: "c", value: 20, color: "red" },
      ];
      render(
        <DonutChart
          title="T"
          data={data}
          onMarkClick={onMarkClick}
          onSelect={onSelect}
          selectedIndex={2}
        />,
      );
      const c = screen.getByRole("button", { name: /^c:/ });
      expect(c.getAttribute("aria-pressed")).toBe("true");
      fireEvent.click(c);
      expect(onMarkClick).toHaveBeenCalledWith({ index: 2, value: 20, datum: data[2] });
      expect(onSelect).toHaveBeenCalledWith(null);
    });
  });
});

describe("DonutChart separators (#220)", () => {
  /** An arc's angles, from its path's end points. */
  const arc = (el: Element, c: number, r: number) => {
    const m = /M ([\d.e+-]+) ([\d.e+-]+) A \S+ \S+ 0 \d 1 ([\d.e+-]+) ([\d.e+-]+)/.exec(
      el.getAttribute("d")!,
    )!;
    const at = (x: string, y: string) => Math.atan2(+x - c, c - +y);
    const [a, b] = [at(m[1], m[2]), at(m[3], m[4])];
    return { start: a, end: b < a ? b + 2 * Math.PI : b, r };
  };
  const segments = (data: DonutDatum[], size = 200) => {
    const { container } = render(<DonutChart data={data} title="D" size={size} thickness={24} />);
    const mid = size / 2 - 2 - 12;
    return [...container.querySelectorAll(".raster-donut__segment")].map((el) =>
      arc(el, size / 2, mid),
    );
  };
  const gap = (a: { end: number; r: number }, b: { start: number }) => {
    const d = (b.start - a.end + 2 * Math.PI) % (2 * Math.PI);
    return d * a.r;
  };

  it("leaves a gap of about 2px at the middle of the ring between touching segments", () => {
    const s = segments(DATA);
    for (let i = 0; i < s.length; i++) {
      const g = gap(s[i], s[(i + 1) % s.length]);
      expect(g).toBeGreaterThan(1.5);
      expect(g).toBeLessThan(2.5);
    }
  });

  it("keeps a hairline segment drawn, with a visible gap either side", () => {
    const s = segments([
      { label: "a", value: 1000, color: "red" },
      { label: "b", value: 1, color: "green" },
      { label: "c", value: 1000, color: "blue" },
    ]);
    // Its true share (1 of 2001), neither dropped nor inflated.
    expect(s[1].end - s[1].start).toBeCloseTo((2 * Math.PI) / 2001, 4);
    expect(gap(s[0], s[1])).toBeGreaterThan(0.9);
    expect(gap(s[1], s[2])).toBeGreaterThan(0.9);
  });

  it("draws a lone segment as the whole ring, with no gap", () => {
    const { container } = render(
      <DonutChart data={[{ label: "a", value: 5, color: "red" }]} title="D" size={200} />,
    );
    const m = /M ([\d.e+-]+) ([\d.e+-]+) A \S+ \S+ 0 (\d) 1 ([\d.e+-]+) ([\d.e+-]+)/.exec(
      container.querySelector(".raster-donut__segment")!.getAttribute("d")!,
    )!;
    expect(+m[4]).toBeCloseTo(+m[1], 3);
    expect(+m[5]).toBeCloseTo(+m[2], 3);
  });
});
