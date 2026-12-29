/** Properties of keyboard movement across a grid of marks (#219). */
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";
import { RUNS } from "../test-utils/property.js";
import {
  ALL_ARROW_KEYS,
  HORIZONTAL_KEYS,
  VERTICAL_KEYS,
  clampPosition,
  movePosition,
} from "./use-roving-focus.js";

/** Rows of marks per series, empty and ragged ones included. */
const counts = fc.array(fc.integer({ min: 0, max: 30 }), { minLength: 1, maxLength: 8 });
const KEYS = [
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "PageUp",
  "PageDown",
];
const exists = (c: readonly number[], p: { row: number; item: number }) =>
  p.row >= 0 && p.row < c.length && p.item >= 0 && p.item < c[p.row];

describe("movePosition and clampPosition", () => {
  it("clampPosition lands on a mark that exists whenever there is one", async () => {
    await fc.assert(
      fc.property(counts, fc.nat(20), fc.nat(40), (c, row, item) => {
        const p = clampPosition(c, { row, item });
        if (c.some((n) => n > 0)) expect(exists(c, p)).toBe(true);
      }),
      RUNS,
    );
  });

  it("any sequence of keys from a mark stays on marks that exist", async () => {
    await fc.assert(
      fc.property(
        counts.filter((c) => c.some((n) => n > 0)),
        fc.array(fc.constantFrom(...KEYS), { maxLength: 30 }),
        fc.boolean(),
        fc.constantFrom(HORIZONTAL_KEYS, ALL_ARROW_KEYS),
        (c, keys, wrap, itemKeys) => {
          let at = clampPosition(c, { row: 0, item: 0 });
          const rowKeys = itemKeys === HORIZONTAL_KEYS ? VERTICAL_KEYS : undefined;
          for (const key of keys) {
            at = movePosition(c, at, key, itemKeys, rowKeys, wrap) ?? at;
            expect(exists(c, at), `${key} → ${JSON.stringify(at)} in ${JSON.stringify(c)}`).toBe(
              true,
            );
          }
        },
      ),
      RUNS,
    );
  });

  it("within a row, a move and its opposite return to the start (away from the ends)", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 3, max: 30 }), fc.nat(), (count, seed) => {
        const item = 1 + (seed % (count - 2));
        const there = movePosition([count], { row: 0, item }, "ArrowRight", HORIZONTAL_KEYS)!;
        const back = movePosition([count], there, "ArrowLeft", HORIZONTAL_KEYS)!;
        expect(back).toEqual({ row: 0, item });
      }),
      RUNS,
    );
  });
});
