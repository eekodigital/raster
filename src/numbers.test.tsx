/**
 * How numbers are written on every chart (CONTENT.md, "Numbers"; #232 minus sign, #231 tiny values).
 * The formatter's own cases are in utils/number-format.test.ts.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";
import { BarChart } from "./components/BarChart/BarChart.js";
import { DonutChart } from "./components/DonutChart/DonutChart.js";
import { Gauge } from "./components/Gauge/Gauge.js";
import { LineChart } from "./components/LineChart/LineChart.js";
import { RadarChart } from "./components/RadarChart/RadarChart.js";
import { ScatterChart } from "./components/ScatterChart/ScatterChart.js";
import { Sparkline } from "./components/Sparkline/Sparkline.js";
import {
  markNames,
  serverRender,
  summaryText,
  tableRows,
  valueAxis,
} from "./test-utils/invariants.js";
import { RUNS } from "./test-utils/property.js";

const MINUS = "\u2212";
const bar = (values: number[], props: object = {}) =>
  serverRender(
    <BarChart title="T" data={values.map((value, i) => ({ label: `c${i}`, value }))} {...props} />,
  );
const ticksOf = (root: HTMLElement) => (valueAxis(root)?.ticks ?? []).map((t) => t.text);

describe("negatives use the minus sign (#232)", () => {
  const root = bar([50, -40, 30]);

  it("in names, ticks and the summary", () => {
    expect(markNames(root)[1]).toBe(`c1: ${MINUS}40, 2 of 3`);
    expect(ticksOf(root)).toContain(`${MINUS}40`);
    expect(summaryText(root)).toBe(`Bar chart, 3 points. c0 to c2. Values from ${MINUS}40 to 50.`);
  });

  it("but not in the data table, so a paste into a spreadsheet gives numbers", () => {
    expect(tableRows(root)[1]).toEqual(["c1", "-40"]);
  });

  it("in a reference line's label", () => {
    const r = bar([50, 30], { referenceLines: [{ value: -5, label: "Floor" }] });
    expect(summaryText(r)).toContain(`Floor: ${MINUS}5`);
  });

  it("on a gauge, in the visible value and aria-valuetext", () => {
    const g = serverRender(<Gauge title="G" value={-5} min={-50} max={50} />);
    expect(g.querySelector("[role=meter]")!.getAttribute("aria-valuetext")).toBe(
      `${MINUS}5 on a scale of ${MINUS}50 to 50`,
    );
    expect(g.querySelector(".raster-gauge__value")!.textContent).toBe(`${MINUS}5`);
  });

  it("on a scatter chart's axes, a radar value that cannot be drawn and a sparkline's summary", () => {
    const s = serverRender(
      <ScatterChart
        title="S"
        data={[
          { x: -3, y: -2 },
          { x: 4, y: 5 },
        ]}
      />,
    );
    expect(markNames(s)[0]).toContain(`${MINUS}3`);
    expect(ticksOf(s).some((t) => t.startsWith(MINUS))).toBe(true);
    const r = serverRender(
      <RadarChart title="R" axes={["a", "b"]} series={[{ name: "s", data: [4, -1] }]} />,
    );
    expect(markNames(r)[1]).toContain(`${MINUS}1, cannot be drawn`);
    const sp = serverRender(<Sparkline title="Sp" data={[-4, 2]} />);
    expect(summaryText(sp)).toContain(`${MINUS}4`);
  });

  it("leaves an author's formatValue alone", () => {
    const r = bar([50, -40], { formatValue: (v: number) => `${v} units` });
    expect(markNames(r)[1]).toBe("c1: -40 units, 2 of 2");
    expect(ticksOf(r)).toContain("-40 units");
  });

  it("never writes a hyphen-minus in a name, tick or summary, on any negative data", async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.double({ min: -1e9, max: 1e9, noNaN: true }), { minLength: 1, maxLength: 6 }),
        (values) => {
          const r = bar(values);
          const shown = [...markNames(r), ...ticksOf(r), summaryText(r)].join(" ");
          expect(shown).not.toMatch(/\d-|(^|\s)-\d/);
        },
      ),
      RUNS,
    );
  });
});

describe("a value that isn't zero never reads 0 (#231)", () => {
  it("names a tiny value, and a tiny negative, with its digits", () => {
    const r = bar([0.004, -0.0001, 0.5]);
    expect(markNames(r).map((n) => n.split(": ")[1]!.split(",")[0])).toEqual([
      "0.004",
      `${MINUS}0.0001`,
      "0.5",
    ]);
    expect(tableRows(r).map((row) => row[1])).toEqual(["0.004", "-0.0001", "0.5"]);
  });

  it("reads a zero, including -0, as 0", () => {
    const r = bar([0, -0, 2]);
    expect(markNames(r).slice(0, 2)).toEqual(["c0: 0, 1 of 3", "c1: 0, 2 of 3"]);
    expect(ticksOf(r).join(" ")).not.toContain(`${MINUS}0`);
  });

  it("gives a fitted axis of tiny values ticks that read differently", () => {
    const r = serverRender(
      <LineChart
        title="T"
        categories={["a", "b", "c", "d"]}
        series={[{ name: "s", data: [1e-9, 3e-9, 2.5e-9, 4e-9] }]}
        yRange="data"
      />,
    );
    const texts = ticksOf(r);
    expect(new Set(texts).size).toBe(texts.length);
    expect(texts.some((t) => /[1-9]/.test(t))).toBe(true);
  });
});

describe("donut shares", () => {
  it("are whole percentages, with a decimal for a share that would read 0% or 100%", () => {
    const r = serverRender(
      <DonutChart
        title="D"
        data={[
          { label: "tiny", value: 1, color: "#555" },
          { label: "rest", value: 249, color: "#555" },
          { label: "half", value: 250, color: "#555" },
        ]}
      />,
    );
    expect(markNames(r)).toEqual([
      "tiny: 1 (0.2%), 1 of 3",
      "rest: 249 (50%), 2 of 3",
      "half: 250 (50%), 3 of 3",
    ]);
    const big = serverRender(
      <DonutChart
        title="D"
        data={[
          { label: "a", value: 996, color: "#555" },
          { label: "b", value: 4, color: "#555" },
        ]}
      />,
    );
    expect(markNames(big)).toEqual(["a: 996 (99.6%), 1 of 2", "b: 4 (0.4%), 2 of 2"]);
  });
});
