/**
 * SVG and PNG export for raster charts. Kept out of the chart entries: import
 * it from `@eekodigital/raster/export`, and only apps that export pay for it.
 * Pass the chart (its `ref`), or any element containing it.
 */

/** CSS properties to inline on SVG elements for standalone export. */
const SVG_STYLE_PROPS = [
  "fill",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "stroke-dashoffset",
  "paint-order",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "text-anchor",
  "dominant-baseline",
  "color",
] as const;

/**
 * Walks all elements in an SVG clone and inlines computed styles as attributes.
 * This resolves CSS custom properties (var(--raster-*)) so the SVG renders
 * correctly when opened outside the browser.
 */
function inlineComputedStyles(svgClone: SVGElement, sourceRoot: SVGElement) {
  const cloneEls = svgClone.querySelectorAll("*");
  const sourceEls = sourceRoot.querySelectorAll("*");

  // Inline styles on root
  inlineElement(svgClone, sourceRoot);

  // Inline styles on all children
  for (let i = 0; i < cloneEls.length; i++) {
    const cloneEl = cloneEls[i] as SVGElement;
    const sourceEl = sourceEls[i] as SVGElement;
    if (sourceEl) inlineElement(cloneEl, sourceEl);
  }
}

function inlineElement(cloneEl: SVGElement, sourceEl: SVGElement) {
  const computed = getComputedStyle(sourceEl);
  for (const prop of SVG_STYLE_PROPS) {
    const value = computed.getPropertyValue(prop);
    if (value && value !== "none" && value !== "normal" && value !== "0px") {
      cloneEl.setAttribute(prop, value);
    }
  }
}

/** Converts an SVG string to a PNG blob via canvas. */
function svgToPng(svgString: string, width: number, height: number, scale: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return reject(new Error("Canvas 2D context unavailable"));

    const img = new Image();
    const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);

    img.onload = () => {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((pngBlob) => {
        if (pngBlob) resolve(pngBlob);
        else reject(new Error("Canvas toBlob failed"));
      }, "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load SVG into image"));
    };
    img.src = url;
  });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** Where `el` sits relative to `origin`, as drawn. */
function placed(r: DOMRect, origin: DOMRect) {
  return { x: r.left - origin.left, y: r.top - origin.top };
}

/** A `<text>` with `el`'s font and colour, at the text's own place on the page. */
function textAt(el: Element, textNode: Node, origin: DOMRect) {
  const range = document.createRange();
  range.selectNodeContents(textNode);
  const r = range.getBoundingClientRect();
  const text = document.createElementNS(SVG_NS, "text");
  text.textContent = textNode.textContent;
  const computed = getComputedStyle(el);
  for (const prop of ["font-family", "font-size", "font-weight"]) {
    text.setAttribute(prop, computed.getPropertyValue(prop));
  }
  text.setAttribute("fill", computed.getPropertyValue("color"));
  text.setAttribute("dominant-baseline", "central");
  const { x, y } = placed(r, origin);
  text.setAttribute("x", String(x));
  text.setAttribute("y", String(y + r.height / 2));
  return { text, rect: r };
}

function prepareExportSvg(
  target: Element,
): { clone: SVGElement; width: number; height: number } | null {
  // Raster's chart SVG is marked, so overlays, legend swatches and wrapped
  // non-raster charts are left out; `target` can also be an SVG itself.
  const source = (
    target.matches("svg") ? target : target.querySelector("svg[data-raster-chart]")
  ) as SVGSVGElement | null;
  if (!source) return null;
  const chart = source.cloneNode(true) as SVGElement;

  // Set explicit dimensions for standalone rendering
  const box = source.getBoundingClientRect();
  chart.setAttribute("width", String(box.width));
  chart.setAttribute("height", String(box.height));
  chart.setAttribute("xmlns", SVG_NS);
  inlineComputedStyles(chart, source);

  // The title (a gauge's sits below its ring) and the legend, when the target
  // holds them: a chart of several series can't be read without them. The
  // title is left out when the chart hides it. Text is the page's own, so the
  // wording and number formatting match.
  const title = target.matches("svg")
    ? null
    : target.querySelector(".raster-chart__title:not(.raster-sr-only), .raster-gauge__label");
  const legend = target.matches("svg") ? null : target.querySelector(".raster-legend");
  if (!title && !legend) return { clone: chart, width: box.width, height: box.height };

  const parts = [source, title, legend].filter(Boolean) as Element[];
  const rects = parts.map((el) => el.getBoundingClientRect());
  const origin = new DOMRect(
    Math.min(...rects.map((r) => r.left)),
    Math.min(...rects.map((r) => r.top)),
    0,
    0,
  );
  const width = Math.max(...rects.map((r) => r.right)) - origin.left;
  const height = Math.max(...rects.map((r) => r.bottom)) - origin.top;

  const root = document.createElementNS(SVG_NS, "svg");
  root.setAttribute("xmlns", SVG_NS);
  root.setAttribute("width", String(width));
  root.setAttribute("height", String(height));
  // The chart's own attributes (role, name) stay on the chart, nested.
  const at = placed(box, origin);
  chart.setAttribute("x", String(at.x));
  chart.setAttribute("y", String(at.y));
  root.append(chart);

  const label = title?.firstChild;
  if (title && label) root.append(textAt(title, label, origin).text);
  for (const item of legend?.querySelectorAll(".raster-legend__item") ?? []) {
    const swatch = item.querySelector("svg");
    const name = item.lastChild;
    if (swatch) {
      const copy = swatch.cloneNode(true) as SVGElement;
      copy.setAttribute("xmlns", SVG_NS);
      inlineComputedStyles(copy, swatch);
      const p = placed(swatch.getBoundingClientRect(), origin);
      copy.setAttribute("x", String(p.x));
      copy.setAttribute("y", String(p.y));
      root.append(copy);
    }
    if (name?.nodeType === Node.TEXT_NODE) root.append(textAt(item, name, origin).text);
  }
  return { clone: root, width, height };
}

/**
 * Downloads the chart in `target` (the chart, via its `ref`, or any element
 * containing it) as a standalone SVG, with its computed styles inlined so it
 * looks the same outside your app.
 */
export function exportSVG(target: Element | null, filename = "chart.svg"): void {
  const result = target && prepareExportSvg(target);
  if (!result) return;
  const svgString = new XMLSerializer().serializeToString(result.clone);
  downloadBlob(new Blob([svgString], { type: "image/svg+xml" }), filename);
}

/** Downloads the chart in `target` as a PNG at `scale` times its on-screen size. */
export async function exportPNG(
  target: Element | null,
  filename = "chart.png",
  scale = 2,
): Promise<void> {
  const result = target && prepareExportSvg(target);
  if (!result) return;
  const svgString = new XMLSerializer().serializeToString(result.clone);
  downloadBlob(await svgToPng(svgString, result.width, result.height, scale), filename);
}
