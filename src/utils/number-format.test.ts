import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";
import { RUNS } from "../test-utils/property.js";
import { LOCALES } from "../test-utils/fixtures.js";
import { ticks } from "./chart-math.js";
import {
  numberFormatter,
  plainNumberFormatter,
  shareFormatter,
  tickFormatter,
} from "./number-format.js";

const MINUS = "\u2212";
const en = numberFormatter("en");

describe("minus sign (#232)", () => {
  it("writes a negative with U+2212", () => {
    expect(en(-40)).toBe(`${MINUS}40`);
    expect(en(-1234.5)).toBe(`${MINUS}1,234.5`);
    expect(numberFormatter("de")(-1234.5)).toBe(`${MINUS}1.234,5`);
  });

  it("leaves a locale's own U+2212 and bidi marks intact", () => {
    // Swedish already writes U+2212; Arabic puts a mark before the sign.
    expect(numberFormatter("sv")(-5)).toBe(`${MINUS}5`);
    const ar = numberFormatter("ar")(-5);
    expect(ar).toContain(MINUS);
    expect(ar).not.toContain("-");
    expect(ar.length).toBe(new Intl.NumberFormat("ar").format(-5).length);
  });

  it("keeps the hyphen-minus for output other software reads", () => {
    expect(plainNumberFormatter("en")(-40)).toBe("-40");
    expect(plainNumberFormatter("en")(-0.0001)).toBe("-0.0001");
  });

  it("never writes a negative zero", () => {
    expect(en(-0)).toBe("0");
    expect(plainNumberFormatter("en")(-0)).toBe("0");
    expect(tickFormatter("en", [-1, -0.5, -0, 0.5])(-0)).toBe("0");
  });

  it("formats negatives with U+2212 and no hyphen, in any locale", async () => {
    await fc.assert(
      fc.property(
        fc.double({ min: -1e12, max: -1e-9, noNaN: true }),
        fc.constantFrom(...LOCALES),
        (v, locale) => {
          const text = numberFormatter(locale)(v);
          expect(text).toContain(MINUS);
          expect(text).not.toContain("-");
        },
      ),
      RUNS,
    );
  });
});

describe("tiny values (#231)", () => {
  it("keeps three decimals, extending only so a tiny value never reads 0", () => {
    expect(en(0.004)).toBe("0.004");
    expect(en(0.5)).toBe("0.5");
    expect(en(0.45)).toBe("0.45");
    expect(en(0.1 + 0.2)).toBe("0.3");
    expect(en(0.123)).toBe("0.123");
    expect(en(4.1)).toBe("4.1");
    expect(en(0.0004)).toBe("0.0004");
    expect(en(0.00012)).toBe("0.00012");
    expect(en(-0.00012)).toBe(`${MINUS}0.00012`);
    expect(en(1e-9)).toBe("0.000000001");
    expect(en(-0.0001)).toBe(`${MINUS}0.0001`);
  });

  it("is unchanged from 1 up", () => {
    expect(en(1)).toBe("1");
    expect(en(1.2345)).toBe("1.235");
    expect(en(1234.5)).toBe("1,234.5");
    expect(en(0)).toBe("0");
  });

  it("never reads a value that isn't zero as 0 or -0", async () => {
    await fc.assert(
      fc.property(
        fc
          .double({ noNaN: true, noDefaultInfinity: true })
          .filter((v) => v !== 0 && Math.abs(v) > 1e-20),
        fc.constantFrom(...LOCALES),
        (v, locale) => {
          const zero = new Intl.NumberFormat(locale).format(0);
          for (const f of [numberFormatter(locale), plainNumberFormatter(locale)]) {
            const digits = f(v).match(/\p{Nd}/gu) ?? [];
            expect(digits.some((d) => d !== zero)).toBe(true);
          }
        },
      ),
      RUNS,
    );
  });
});

describe("tick labels", () => {
  it("give a fitted axis the decimals its step needs", () => {
    const f = tickFormatter("en", [0.0002, 0.0004, 0.0006, 0.0008]);
    expect([0.0002, 0.0004, 0.0006, 0.0008].map(f)).toEqual([
      "0.0002",
      "0.0004",
      "0.0006",
      "0.0008",
    ]);
    const g = tickFormatter("en", [0, 0.25, 0.5, 0.75, 1]);
    expect([0, 0.25, 0.5, 0.75, 1].map(g)).toEqual(["0", "0.25", "0.5", "0.75", "1"]);
    const h = tickFormatter("en", [-40, -20, 0, 20]);
    expect([-40, -20, 0, 20].map(h)).toEqual([`${MINUS}40`, `${MINUS}20`, "0", "20"]);
    expect(tickFormatter("en", [1e-9, 2e-9, 3e-9])(2e-9)).toBe("0.000000002");
  });

  it("reads no two ticks alike", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: -9, max: 6 }),
        fc.constantFrom(1, 2, 5),
        fc.integer({ min: -5, max: 5 }),
        (exp, mult, start) => {
          const step = mult * 10 ** exp;
          const values = Array.from({ length: 5 }, (_, i) =>
            Number(((start + i) * step).toPrecision(12)),
          );
          const f = tickFormatter("en", values);
          expect(new Set(values.map(f)).size).toBe(values.length);
        },
      ),
      RUNS,
    );
  });
});

describe("tick labels at any scale", () => {
  it("reads no tick alike, and none but zero as 0, for spans from 1e-30 to 1e6", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: -30, max: 6 }),
        fc.constantFrom(1, 2, 5),
        fc.integer({ min: -5, max: 5 }),
        fc.constantFrom(...LOCALES),
        (exp, mult, start, locale) => {
          const step = mult * 10 ** exp;
          const lo = start * step;
          const values = ticks(lo, lo + 5 * step, 5);
          const f = tickFormatter(locale, values);
          const zero = new Intl.NumberFormat(locale).format(0);
          expect(new Set(values.map(f)).size).toBe(values.length);
          for (const v of values) {
            const digits = f(v).match(/\p{Nd}/gu) ?? [];
            expect(
              digits.some((d) => d !== zero),
              `${v} read ${f(v)}`,
            ).toBe(v !== 0);
          }
        },
      ),
      RUNS,
    );
  });

  it("writes 1e-30 in full, not as 0", () => {
    expect(tickFormatter("en", [1e-30, 2e-30])(2e-30)).toBe(`0.${"0".repeat(29)}2`);
  });

  it("never writes a negative that rounds to zero as -0", () => {
    const f = tickFormatter("en", [-1e-120, 0, 1e-120]);
    expect(f(-1e-120)).not.toMatch(/^[-\u2212]0$/);
    expect(plainNumberFormatter("en")(-1e-320)).not.toBe("-0");
  });
});

describe("the plain format", () => {
  it("uses the ASCII hyphen-minus in every locale", async () => {
    await fc.assert(
      fc.property(
        fc.double({ min: -1e12, max: -1e-9, noNaN: true }),
        fc.constantFrom(...LOCALES),
        (v, locale) => {
          const text = plainNumberFormatter(locale)(v);
          expect(text).not.toContain(MINUS);
          expect(text).toContain("-");
        },
      ),
      RUNS,
    );
  });
  it("writes -5 with a hyphen in sv, nb and fa", () => {
    for (const l of ["sv", "nb", "fa"]) expect(plainNumberFormatter(l)(-5)).toContain("-");
    expect(plainNumberFormatter("sv")(-5)).not.toContain(MINUS);
  });
});

describe("shares", () => {
  const share = shareFormatter("en");
  it("is whole percentages", () => {
    expect(share(0.25)).toBe("25%");
    expect(share(0)).toBe("0%");
    expect(share(1)).toBe("100%");
    expect(share(0.333)).toBe("33%");
  });

  it("adds a decimal place until a share that isn't 0% or 100% stops rounding to either", () => {
    expect(share(0.004)).toBe("0.4%");
    expect(share(0.996)).toBe("99.6%");
    expect(share(0.0004)).toBe("0.04%");
    expect(share(0.9996)).toBe("99.96%");
    expect(share(0.0049)).toBe("0.5%");
  });

  it("only reads 0% or 100% for a share that is 0 or 1", async () => {
    await fc.assert(
      fc.property(fc.double({ min: 1e-12, max: 1 - 1e-12, noNaN: true }), (v) => {
        expect(share(v)).not.toMatch(/^(0|100)%$/);
      }),
      RUNS,
    );
  });
});
