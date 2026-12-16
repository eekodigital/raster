/**
 * How a series' line is drawn: unbroken, in dashes or in dots. The stylesheet
 * draws each pattern (`raster-*--dashed`, `--dotted`), the same on the line
 * and its legend swatch, and keeps it in forced-colours mode in place of the
 * automatic per-series pattern. `"solid"` is the same as no style.
 */
export type LineStyle = "solid" | "dashed" | "dotted";

const PATTERNED: unknown[] = ["dashed", "dotted"];

/**
 * The class modifier for `style` (" raster-line__line--dashed" for element
 * `raster-line__line`), or "" for solid, no style, or one plain JS made up.
 */
export function lineStyleModifier(element: string, style: unknown): string {
  return PATTERNED.includes(style) ? ` ${element}--${style}` : "";
}
