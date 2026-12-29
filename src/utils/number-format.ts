/**
 * The default number formats (CONTENT.md, "Numbers"). Every chart's names, visible values, ticks
 * and summary come from here, so they agree.
 *
 * - A negative is written with the minus sign U+2212, by swapping the `minusSign` part of
 *   `Intl.NumberFormat.formatToParts` (not a string replace: some locales put a bidi mark
 *   beside the sign, and that stays where it is). A locale that already writes U+2212 (sv, nb, fa)
 *   gets the same sign.
 * - Never `-0`: a zero is `0`.
 * - A value that isn't zero never reads as 0: it keeps up to three decimals,
 *   and only when that would round it to zero does it get two significant figures.
 *
 * `plainNumberFormatter` is the same with the ASCII hyphen-minus, for text other software reads:
 * it rewrites the sign of every locale, including those that write U+2212 themselves.
 */

/** Formats a number for display. */
export type NumberFormat = (value: number) => string;

const MINUS = "\u2212";

const intls = new Map<string, Intl.NumberFormat>();
function intl(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let f = intls.get(key);
  if (!f) intls.set(key, (f = new Intl.NumberFormat(locale, options)));
  return f;
}

/**
 * `f.format(v)`, with a negative's sign made U+2212 (`minus`) or the ASCII hyphen-minus (not
 * `minus`: Intl writes U+2212 itself in some locales, such as sv, nb and fa). A negative that
 * rounds to zero reads as plain zero, never "-0".
 */
function write(f: Intl.NumberFormat, v: number, minus: boolean): string {
  if (!(v < 0)) return f.format(v);
  if (f.format(-v) === f.format(0)) return f.format(0);
  return f
    .formatToParts(v)
    .map((p) =>
      p.type === "minusSign" ? p.value.replace(minus ? "-" : MINUS, minus ? MINUS : "-") : p.value,
    )
    .join("");
}

function build(locale: string, minus: boolean): NumberFormat {
  const normal = intl(locale, {});
  const small = intl(locale, { maximumSignificantDigits: 2 });
  return (v) =>
    v === 0 ? normal.format(0) : write(Math.abs(v) < 0.0005 ? small : normal, v, minus);
}

const display = new Map<string, NumberFormat>();
const plain = new Map<string, NumberFormat>();

/** The default format for displayed and named values: U+2212 for negatives. Also counts. */
export function numberFormatter(locale: string): NumberFormat {
  let f = display.get(locale);
  if (!f) display.set(locale, (f = build(locale, true)));
  return f;
}

/** The same numbers with the ASCII hyphen-minus: the data table, so a paste into a spreadsheet gives numbers. */
export function plainNumberFormatter(locale: string): NumberFormat {
  let f = plain.get(locale);
  if (!f) plain.set(locale, (f = build(locale, false)));
  return f;
}

/** The fewest decimals (up to 100, the most Intl and `toFixed` allow) at which every tick is written exactly. */
function decimalsFor(values: number[]): number {
  const sorted = [...new Set(values.filter(Number.isFinite))].sort((a, b) => a - b);
  let step = Math.max(0, ...sorted.map(Math.abs)) || 1;
  for (let i = 1; i < sorted.length; i++) step = Math.min(step, sorted[i]! - sorted[i - 1]!);
  for (let d = 0; d < 100; d++)
    if (sorted.every((t) => Math.abs(Number(t.toFixed(d)) - t) <= step * 1e-9)) return d;
  return 100;
}

/**
 * The default format for a fitted axis's ticks: as many decimals as the step needs, so no two
 * ticks read alike, and no more.
 */
export function tickFormatter(locale: string, ticks: number[]): NumberFormat {
  const f = intl(locale, { maximumFractionDigits: decimalsFor(ticks) });
  return (v) => (v === 0 ? f.format(0) : write(f, v, true));
}

/**
 * A share (0 to 1) as a percentage: whole numbers, except that a share that isn't 0% or 100% gets
 * one more decimal place until it doesn't round to either ("0.4%", "99.6%").
 */
export function shareFormatter(locale: string): NumberFormat {
  return (v) => {
    for (let d = 0; d < 16; d++) {
      const f = intl(locale, { style: "percent", maximumFractionDigits: d });
      const out = f.format(v);
      if (!(v > 0 && v < 1) || (out !== f.format(0) && out !== f.format(1))) return out;
    }
    return intl(locale, { style: "percent", maximumFractionDigits: 16 }).format(v);
  };
}
