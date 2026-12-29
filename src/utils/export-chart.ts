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
      try {
        canvas.toBlob((pngBlob) => {
          if (pngBlob) resolve(pngBlob);
          else reject(new Error("Canvas toBlob failed"));
        }, "image/png");
      } catch (error) {
        // A canvas the browser won't read back (it throws): fail, don't wait for ever.
        reject(error as Error);
      }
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

/** Something drawn around the chart, with where it is on the page. */
type Piece = { node: SVGElement; rect: DOMRect; text?: boolean };

const isEmpty = (r: DOMRect) => !r.width && !r.height;

/**
 * A text node as it is drawn: a `<text>` for each line it wraps to, with `el`'s font and colour.
 * A character that starts lower than the middle of the line before it starts a new line.
 */
function textLines(el: Element, node: Node): Piece[] {
  const range = document.createRange();
  const lines: { text: string; rect: DOMRect }[] = [];
  let at = 0;
  for (const char of node.textContent ?? "") {
    range.setStart(node, at);
    range.setEnd(node, (at += char.length));
    const r = range.getBoundingClientRect();
    const line = lines[lines.length - 1];
    if (!line || (!isEmpty(r) && r.top > line.rect.top + line.rect.height / 2)) {
      lines.push({ text: char, rect: r });
      continue;
    }
    line.text += char;
    // A space the line break has swallowed has no box.
    if (isEmpty(line.rect)) line.rect = r;
    else if (!isEmpty(r)) {
      const left = Math.min(line.rect.left, r.left);
      const top = Math.min(line.rect.top, r.top);
      line.rect = new DOMRect(
        left,
        top,
        Math.max(line.rect.right, r.right) - left,
        Math.max(line.rect.bottom, r.bottom) - top,
      );
    }
  }
  const computed = getComputedStyle(el);
  return lines
    .filter((line) => line.text.trim())
    .map(({ text, rect }) => {
      const node = document.createElementNS(SVG_NS, "text");
      node.textContent = text.trim();
      for (const prop of ["font-family", "font-size", "font-weight"]) {
        node.setAttribute(prop, computed.getPropertyValue(prop));
      }
      node.setAttribute("fill", computed.getPropertyValue("color"));
      node.setAttribute("dominant-baseline", "central");
      return { node, rect, text: true };
    });
}

/** A copy of an SVG on the page (a legend swatch), with its styles inlined. */
function svgCopy(svg: SVGElement): Piece {
  const node = svg.cloneNode(true) as SVGElement;
  node.setAttribute("xmlns", SVG_NS);
  inlineComputedStyles(node, svg);
  return { node, rect: svg.getBoundingClientRect() };
}

/**
 * An element painted with a CSS gradient from left to right (a map legend's colour scale), as an
 * SVG of the same size filled with the same colours. Nothing for an element with no gradient.
 */
function gradientCopy(el: Element): Piece[] {
  const computed = getComputedStyle(el);
  // The colours, after the direction: commas inside a colour's own brackets don't separate.
  const colours =
    /gradient\((.*)\)/s
      .exec(computed.backgroundImage)?.[1]
      .split(/,(?![^(]*\))/)
      .slice(1) ?? [];
  if (colours.length < 2) return [];
  const rect = el.getBoundingClientRect();
  const node = document.createElementNS(SVG_NS, "svg");
  node.setAttribute("width", String(rect.width));
  node.setAttribute("height", String(rect.height));
  const gradient = document.createElementNS(SVG_NS, "linearGradient");
  // Unique, so two exports put in one document don't share a gradient.
  const id = `raster-gradient-${Math.random().toString(36).slice(2)}`;
  gradient.id = id;
  colours.forEach((colour, i) => {
    const stop = document.createElementNS(SVG_NS, "stop");
    stop.setAttribute("offset", String(i / (colours.length - 1)));
    stop.setAttribute("stop-color", colour.trim());
    gradient.append(stop);
  });
  const bar = document.createElementNS(SVG_NS, "rect");
  bar.setAttribute("width", "100%");
  bar.setAttribute("height", "100%");
  bar.setAttribute("rx", computed.borderTopLeftRadius);
  bar.setAttribute("fill", `url(#${id})`);
  node.append(gradient, bar);
  return [{ node, rect }];
}

/**
 * Everything drawn in `el`, in document order: its text line by line, any SVG in it (a legend
 * swatch) and any gradient (a map legend's colour scale).
 */
function piecesIn(el: Element): Piece[] {
  if (el instanceof SVGSVGElement) return [svgCopy(el)];
  return gradientCopy(el).concat(
    [...el.childNodes].flatMap((node) =>
      node.nodeType === Node.TEXT_NODE
        ? textLines(el, node)
        : node instanceof Element
          ? piecesIn(node)
          : [],
    ),
  );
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
  // wording and number formatting match, and it is drawn line by line, as it
  // wraps on the page.
  const title = target.matches("svg")
    ? null
    : target.querySelector(".raster-chart__title:not(.raster-sr-only), .raster-gauge__label");
  const legend = target.matches("svg") ? null : target.querySelector(".raster-legend");
  // HTML in the chart (a gauge's value, a donut's centre) is redrawn as SVG text. A file opened
  // by itself has no stylesheet for it, and a canvas that has drawn it can't be saved as a PNG.
  const html = [...source.querySelectorAll("foreignObject")];
  for (const el of chart.querySelectorAll("foreignObject")) el.remove();

  const pieces = [...html, title, legend].flatMap((el) => (el ? piecesIn(el) : []));
  if (!pieces.length) return { clone: chart, width: box.width, height: box.height };

  // Big enough for the chart, the title's and legend's own boxes, and every piece.
  // (Not a box with no size: one is at the page's corner, not where its element would be.)
  const rects = [
    box,
    ...[title, legend]
      .flatMap((el) => (el ? [el.getBoundingClientRect()] : []))
      .concat(pieces.map((p) => p.rect))
      .filter((r) => !isEmpty(r)),
  ];
  const left = Math.min(...rects.map((r) => r.left));
  const top = Math.min(...rects.map((r) => r.top));
  const width = Math.max(...rects.map((r) => r.right)) - left;
  const height = Math.max(...rects.map((r) => r.bottom)) - top;

  const root = document.createElementNS(SVG_NS, "svg");
  root.setAttribute("xmlns", SVG_NS);
  root.setAttribute("width", String(width));
  root.setAttribute("height", String(height));
  // The chart's own attributes (role, name) stay on the chart, nested.
  chart.setAttribute("x", String(box.left - left));
  chart.setAttribute("y", String(box.top - top));
  root.append(chart);
  for (const { node, rect, text } of pieces) {
    node.setAttribute("x", String(rect.left - left));
    // Text is placed by the middle of its line.
    node.setAttribute("y", String(rect.top - top + (text ? rect.height / 2 : 0)));
    root.append(node);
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
