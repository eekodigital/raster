import { describe, expect, it } from "vite-plus/test";
import { placeTooltip } from "./place.js";

/** The placed tooltip's box. */
function box(
  anchor: Parameters<typeof placeTooltip>[0],
  [w, h]: [number, number],
  [W, H]: [number, number],
) {
  const { left, top, gap } = placeTooltip(anchor, w, h, W, H);
  return { left, top, right: left + w, bottom: top + h, gap };
}
const inside = (b: ReturnType<typeof box>, [W, H]: [number, number]) =>
  b.left >= 0 && b.top >= 0 && b.right <= W && b.bottom <= H;

describe("placeTooltip", () => {
  const ROOM: [number, number] = [300, 200];
  // A mark 20px square with its centre at (x, cy): the tooltip sits 14px clear of it.
  const mark = (x: number, cy: number) => ({ x, y: cy - 24, yBelow: cy + 24 });

  it("sits above the mark, centred on it, when there is room", () => {
    const b = box(mark(150, 100), [80, 30], ROOM);
    expect(b).toMatchObject({ left: 110, right: 190, bottom: 76, gap: "bottom" });
  });

  it("stays inside at the left and right edges, still above the mark", () => {
    for (const x of [0, 10, 290, 300]) {
      const b = box(mark(x, 100), [80, 30], ROOM);
      expect(inside(b, ROOM), `x=${x}`).toBe(true);
      expect(b.bottom).toBe(76);
    }
  });

  it("goes below the mark when it would cross the top, if it fits below", () => {
    const b = box(mark(150, 30), [80, 30], ROOM);
    expect(b).toMatchObject({ top: 54, gap: "top" });
    expect(inside(b, ROOM)).toBe(true);
  });

  it("sits at the container's top, over the mark, when it fits neither above nor below", () => {
    // A mark as tall as the plot: above is outside the top, below is outside the bottom.
    const b = box({ x: 150, y: -4, yBelow: 204 }, [80, 30], ROOM);
    expect(b.top).toBe(0);
    expect(inside(b, ROOM)).toBe(true);
    // Nothing to cross: the pointer on the mark is on the tooltip.
    expect(b.gap).toBeUndefined();
  });

  it("is never placed below the container's bottom", () => {
    for (let cy = 0; cy <= 200; cy += 5) {
      const b = box(mark(150, cy), [80, 30], ROOM);
      expect(inside(b, ROOM), `cy=${cy}`).toBe(true);
    }
  });

  it("starts at the container's left edge when it is wider than the container", () => {
    expect(box(mark(100, 100), [400, 30], ROOM).left).toBe(0);
  });

  it("stays above when there is room, with or without a place below", () => {
    for (const yBelow of [undefined, 160]) {
      expect(placeTooltip({ x: 150, y: 100, yBelow }, 80, 30, 300, 200).top).toBe(70);
    }
  });

  describe("beside a mark in a stack", () => {
    // A segment from x 100 to 140, centred on y: the tooltip sits 8px clear of it.
    const beside = (y: number, left = 92, right = 148) => ({
      x: 120,
      y: y - 24,
      yBelow: y + 24,
      beside: { left, right, y },
    });

    it("sits to the right of the mark, level with it, across a gap", () => {
      const b = box(beside(100), [80, 30], ROOM);
      expect(b).toMatchObject({ left: 148, top: 85, gap: "left" });
    });

    it("sits to the left when there is no room on the right", () => {
      const b = box(beside(100, 232, 288), [80, 30], ROOM);
      expect(b).toMatchObject({ right: 232, top: 85, gap: "right" });
    });

    it("stays inside at the top and bottom, still beside the mark", () => {
      for (const y of [0, 5, 195, 200]) {
        const b = box(beside(y), [80, 30], ROOM);
        expect(inside(b, ROOM), `y=${y}`).toBe(true);
        expect(b.left).toBe(148);
      }
    });

    it("covers the mark, with no gap to cross, when it fits on neither side", () => {
      const room: [number, number] = [160, 200];
      const b = box(beside(100, 52, 108), [150, 30], room);
      expect(inside(b, room)).toBe(true);
      expect(b.gap).toBeUndefined();
      // Over the segment (x 60 to 100).
      expect(b.left).toBeLessThan(100);
      expect(b.right).toBeGreaterThan(60);
    });
  });
});

describe("placeTooltip: never above the container's top", () => {
  it("is clamped to 0, over the mark, when it is too tall to sit above and has nowhere below", () => {
    const b = placeTooltip({ x: 150, y: 10 }, 80, 30, 300, 200);
    expect(b.top).toBe(0);
    // It now lies over the mark: no gap to cross.
    expect(b.gap).toBeUndefined();
  });

  it("is inside the container for any mark height when it has no `yBelow`", () => {
    for (let y = -50; y <= 250; y += 5) {
      const { top } = placeTooltip({ x: 150, y }, 80, 30, 300, 200);
      expect(top, `y=${y}`).toBeGreaterThanOrEqual(0);
    }
  });
});
