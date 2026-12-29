import { describe, expect, it } from "vite-plus/test";
import { gapLabels } from "./gap-labels.js";

const at = (i: number) => i * 100;
const joined = () => true;

describe("gapLabels", () => {
  it("gives a label to nothing at all", () => {
    expect(gapLabels("No data", [], [], at, joined, 300, 100)).toEqual({ labels: [], boxes: [] });
  });

  it("centres a label in a gap between two points, once for the same gap in two series", () => {
    const values = [
      [1, null, 3],
      [2, null, 4],
    ];
    const pos = values.map((row) => row.map((v, i) => (v === null ? null : { x: at(i), y: 20 })));
    const { labels } = gapLabels("No data", values, pos, at, joined, 200, 100);
    expect(labels).toHaveLength(1);
    expect(labels[0].x).toBe(100);
    expect(labels[0].rotated).toBe(false);
  });

  it("turns the label upwards in a narrow gap, and leaves it out where there is no room at all", () => {
    const narrow = (width: number) => {
      const values = [[1, null, 3]];
      const x = (i: number) => (i * width) / 2;
      const pos = [[{ x: x(0), y: 20 }, null, { x: x(2), y: 20 }]];
      return gapLabels("No data", values, pos, x, joined, width, 100).labels;
    };
    expect(narrow(200)[0]?.rotated).toBe(false);
    expect(narrow(50)[0]?.rotated).toBe(true);
    expect(narrow(15)).toEqual([]);
  });

  it("keeps clear of a line drawn right to left, and of a vertical one", () => {
    // The gap is between x = 100 and x = 300; its label would sit at about x = 200, y = 94.
    const values = [
      [1, 2, null, 4, 5],
      [1, 2, null, 4, 5],
      [1, 2, null, 4, 5],
    ];
    const none = null;
    const row = (...p: ({ x: number; y: number } | null)[]) => p;
    const pos = [
      // Right to left, along the label's baseline.
      row({ x: 0, y: 5 }, { x: 100, y: 5 }, none, { x: 250, y: 94 }, { x: 150, y: 94 }),
      // Straight down through it.
      row({ x: 0, y: 5 }, { x: 100, y: 5 }, none, { x: 200, y: 94 }, { x: 200, y: 94 }),
      row({ x: 0, y: 5 }, { x: 100, y: 5 }, none, { x: 400, y: 5 }, { x: 500, y: 5 }),
    ];
    const { labels, boxes } = gapLabels("No data", values, pos, at, joined, 500, 100);
    expect(labels).toHaveLength(1);
    expect(labels[0].y).toBeLessThan(94);
    expect(boxes).toHaveLength(1);
  });
});
