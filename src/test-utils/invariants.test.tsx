/**
 * The invariant helpers must fail when the chart is wrong (TESTING.md, "Reviewing a test": would
 * it fail if the feature were broken?). Each case renders a chart, breaks one thing in the DOM,
 * and expects the helper to say so.
 */
import { describe, expect, it } from "vite-plus/test";
import { BarChart } from "../components/BarChart/BarChart.js";
import { DonutChart } from "../components/DonutChart/DonutChart.js";
import { LineChart } from "../components/LineChart/LineChart.js";
import { ScatterChart } from "../components/ScatterChart/ScatterChart.js";
import {
  drawnAsNamed,
  insidePlot,
  insideViewBox,
  missingLabelsClear,
  serverRender,
} from "./invariants.js";

const two = [
  { name: "s", data: [1, 2, 3] },
  { name: "t", data: [4, 5, 6] },
];
const cats = ["a", "b", "c"];

describe("drawnAsNamed", () => {
  it("passes a correct chart and counts what it checked", () => {
    const root = serverRender(<LineChart title="T" categories={cats} series={two} stacked />);
    expect(drawnAsNamed(root, { stacked: true, marks: 6 })).toEqual([]);
    expect(drawnAsNamed(root, { stacked: true, marks: 7 })).toEqual([
      "I4: only 6 of 7 marks were checked against their names",
    ]);
  });

  it("checks a stacked line at the running sum", () => {
    const root = serverRender(<LineChart title="T" categories={cats} series={two} stacked />);
    // As if the top series were drawn at its own value, not on top of the first.
    const flat = serverRender(<LineChart title="T" categories={cats} series={two} />);
    const moved = root.cloneNode(true) as HTMLElement;
    for (const [i, el] of moved.querySelectorAll(".raster-line__point").entries()) {
      el.setAttribute("d", flat.querySelectorAll(".raster-line__point")[i].getAttribute("d")!);
    }
    expect(drawnAsNamed(moved, { stacked: true }).join()).toContain("I4:");
  });

  it("checks the x of a line, in or out of order", () => {
    const root = serverRender(<LineChart title="T" categories={cats} series={two} />);
    const point = root.querySelectorAll(".raster-line__point")[1];
    point.setAttribute(
      "d",
      point.getAttribute("d")!.replace(/^M(\S+)/, (_, x) => `M${Number(x) + 30}`),
    );
    expect(drawnAsNamed(root).join()).toContain("evenly spaced");
  });

  it("checks a scatter point's x, with the points out of order and one missing", () => {
    const data = [
      { x: 3, y: 5 },
      { x: 1, y: 7 },
      { x: 2, y: null as unknown as number },
      { x: 0, y: 2 },
    ];
    const root = serverRender(<ScatterChart title="T" data={data} />);
    expect(drawnAsNamed(root, { marks: 3 })).toEqual([]);
    const point = root.querySelector(".raster-scatter__point")!;
    point.setAttribute(
      "d",
      point.getAttribute("d")!.replace(/^M(\S+)/, (_, x) => `M${Number(x) + 40}`),
    );
    expect(drawnAsNamed(root).join()).toContain("x=");
  });

  it("checks where a stacked bar starts, not just how long it is", () => {
    const root = serverRender(<BarChart title="T" categories={cats} series={two} stacked />);
    expect(drawnAsNamed(root, { stacked: true, marks: 6 })).toEqual([]);
    // Swap the two series' places in the stack: the lengths are right, the starts are not.
    const [first, second] = root.querySelectorAll("rect.raster-bar__bar");
    const y = first.getAttribute("y");
    first.setAttribute("y", second.getAttribute("y")!);
    second.setAttribute("y", y!);
    expect(drawnAsNamed(root, { stacked: true }).join()).toContain("I4:");
  });
});

describe("insidePlot", () => {
  it("fails when marks are drawn and there is no plot to check them against", () => {
    const root = serverRender(<BarChart title="T" categories={cats} series={two} />);
    expect(insidePlot(root)).toEqual([]);
    for (const line of root.querySelectorAll("line")) line.remove();
    expect(insidePlot(root).join()).toContain("no plot");
  });

  it("passes a chart with nothing to hold", () => {
    expect(
      insidePlot(serverRender(<BarChart title="T" data={[{ label: "a", value: null }]} />)),
    ).toEqual([]);
  });
});

describe("insideViewBox", () => {
  it("fails with no chart, and catches a donut that doesn't fit", () => {
    expect(insideViewBox(document.createElement("div"))).toEqual([
      "I3: no chart SVG with a viewBox",
    ]);
    const root = serverRender(
      <DonutChart title="T" data={[{ label: "a", value: 1, color: "red" }]} />,
    );
    expect(insideViewBox(root)).toEqual([]);
    const segment = root.querySelector(".raster-donut__segment")!;
    segment.setAttribute("stroke-width", "500");
    expect(insideViewBox(root).join()).toContain("outer edge");
  });
});

describe("missingLabelsClear", () => {
  it("catches a label over a bar", () => {
    const root = serverRender(
      <BarChart
        title="T"
        data={[
          { label: "a", value: 5 },
          { label: "b", value: null },
        ]}
      />,
    );
    expect(missingLabelsClear(root)).toEqual([]);
    const bar = root.querySelector("rect.raster-bar__bar")!;
    const label = root.querySelector("text.raster-bar__missing")!;
    label.setAttribute("x", String(Number(bar.getAttribute("x")) + 5));
    label.setAttribute("text-anchor", "start");
    label.removeAttribute("transform");
    label.setAttribute("y", String(Number(bar.getAttribute("y")) + 20));
    expect(missingLabelsClear(root).join()).toContain("lies over");
  });
});
