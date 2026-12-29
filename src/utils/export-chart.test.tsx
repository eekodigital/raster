import { render } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { Gauge } from "../components/Gauge/Gauge.js";
import { LineChart } from "../components/LineChart/LineChart.js";
import { exportPNG, exportSVG } from "./export-chart.js";
import { useRootRef } from "./use-merged-ref.js";

function Chart({ target, empty = false }: { target: React.Ref<HTMLDivElement>; empty?: boolean }) {
  return (
    <div ref={target} data-chart-container>
      {!empty && (
        <svg data-raster-chart="" width={100} height={50}>
          <line className="raster-chart__axis" x1={0} x2={100} style={{ stroke: "red" }} />
        </svg>
      )}
    </div>
  );
}

describe("exportSVG and exportPNG", () => {
  let clicked: HTMLAnchorElement[];
  let blobs: Blob[];

  beforeEach(() => {
    clicked = [];
    blobs = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this);
    });
    URL.createObjectURL = vi.fn((b: Blob) => {
      blobs.push(b);
      return `blob:${blobs.length}`;
    }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => vi.restoreAllMocks());

  it("exportSVG downloads a standalone SVG with computed styles inlined", async () => {
    const target = createRef<HTMLDivElement>();
    render(<Chart target={target} />);
    exportSVG(target.current, "my-chart.svg");

    expect(clicked).toHaveLength(1);
    expect(clicked[0].download).toBe("my-chart.svg");
    expect(blobs[0].type).toBe("image/svg+xml");
    const svg = await blobs[0].text();
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toMatch(/<line[^>]*stroke="red"/);
  });

  it("exportSVG uses a default filename", async () => {
    const target = createRef<HTMLDivElement>();
    render(<Chart target={target} />);
    exportSVG(target.current);
    expect(clicked[0].download).toBe("chart.svg");
  });

  it("does nothing when the container has no SVG", async () => {
    const target = createRef<HTMLDivElement>();
    render(<Chart target={target} empty />);
    exportSVG(target.current);
    await exportPNG(target.current);
    expect(clicked).toHaveLength(0);
  });

  it("exportPNG rasterises the SVG through a canvas at the given scale", async () => {
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (cb) {
      cb(new Blob(["png"], { type: "image/png" }));
    });
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", FakeImage);

    const target = createRef<HTMLDivElement>();
    render(<Chart target={target} />);
    await exportPNG(target.current, "out.png", 3);

    expect(drawImage).toHaveBeenCalledOnce();
    expect(clicked[0].download).toBe("out.png");
    expect(blobs.at(-1)!.type).toBe("image/png");
    vi.unstubAllGlobals();
  });

  it("exportPNG rejects when the image fails to load", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    class BrokenImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_: string) {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal("Image", BrokenImage);

    const target = createRef<HTMLDivElement>();
    render(<Chart target={target} />);
    await expect(exportPNG(target.current)).rejects.toThrow("Failed to load SVG into image");
    vi.unstubAllGlobals();
  });

  it("exportPNG rejects when the canvas cannot be read back", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(() => {
      throw new Error("Tainted canvases may not be exported.");
    });
    class LoadedImage {
      onload: (() => void) | null = null;
      set src(_: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", LoadedImage);
    const target = createRef<HTMLDivElement>();
    render(<Chart target={target} />);
    await expect(exportPNG(target.current)).rejects.toThrow("Tainted");
    vi.unstubAllGlobals();
  });

  it("exportPNG rejects without a 2D canvas context", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const target = createRef<HTMLDivElement>();
    render(<Chart target={target} />);
    await expect(exportPNG(target.current)).rejects.toThrow("Canvas 2D context unavailable");
  });
});

describe("useRootRef", () => {
  function Root({ outer }: { outer: React.Ref<HTMLDivElement> }) {
    const { rootRef } = useRootRef<HTMLDivElement>(outer);
    return <div ref={rootRef} />;
  }

  it("keeps a callback ref's cleanup, and calls a plain callback with null on unmount", () => {
    const cleanup = vi.fn();
    const withCleanup = vi.fn(() => cleanup);
    const { unmount } = render(<Root outer={withCleanup} />);
    expect(withCleanup).toHaveBeenCalledWith(expect.any(HTMLDivElement));
    unmount();
    expect(cleanup).toHaveBeenCalledOnce();
    expect(withCleanup).toHaveBeenCalledTimes(1);

    const plain = vi.fn();
    const r = render(<Root outer={plain} />);
    r.unmount();
    expect(plain).toHaveBeenLastCalledWith(null);
  });

  it("sets and clears an object ref", () => {
    const ref = createRef<HTMLDivElement>();
    const { unmount } = render(<Root outer={ref} />);
    expect(ref.current).toBeInstanceOf(HTMLDivElement);
    unmount();
    expect(ref.current).toBeNull();
  });
});

describe("exportSVG target", () => {
  it("takes the chart's SVG itself, and prefers the marked chart SVG", async () => {
    const blobs: Blob[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    URL.createObjectURL = vi.fn(
      (b: Blob) => (blobs.push(b), "blob:x"),
    ) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    const { container } = render(
      <div>
        <svg aria-hidden="true" className="decoy" />
        <svg data-raster-chart="" className="chart" />
      </div>,
    );
    exportSVG(container.firstElementChild);
    exportSVG(container.querySelector("svg.chart"));
    expect(await blobs[0].text()).toContain('class="chart"');
    expect(await blobs[1].text()).toContain('class="chart"');
    vi.restoreAllMocks();
  });
});

describe("what an export carries", () => {
  async function exported(target: Element | null) {
    const blobs: Blob[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    URL.createObjectURL = vi.fn(
      (b: Blob) => (blobs.push(b), "blob:x"),
    ) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    exportSVG(target);
    const doc = new DOMParser().parseFromString(await blobs[0].text(), "image/svg+xml");
    vi.restoreAllMocks();
    return doc;
  }
  const texts = (doc: Document) =>
    [...doc.documentElement.children]
      .filter((e) => e.localName === "text")
      .map((e) => e.textContent);

  it("includes a multi-series chart's title and legend, in the page's words", async () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <LineChart
        ref={ref}
        title="Net change −3 points"
        series={[
          { name: "Pass", data: [1, 2, 3] },
          { name: "Fail", data: [3, -2, 1] },
        ]}
        categories={["Jan", "Feb", "Mar"]}
      />,
    );
    const doc = await exported(ref.current);
    const onPage = [
      ref.current!.querySelector(".raster-chart__title")!.textContent,
      ...[...ref.current!.querySelectorAll(".raster-legend__item")].map((i) => i.textContent),
    ];
    expect(onPage).toEqual(["Net change −3 points", "Pass", "Fail"]);
    expect(texts(doc)).toEqual(onPage);
    // The chart is still there, with a swatch per series.
    expect(doc.querySelector("svg[data-raster-chart]")).not.toBeNull();
    expect(doc.documentElement.querySelectorAll(":scope > svg")).toHaveLength(3);
  });

  it("leaves out a title the chart hides", async () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <LineChart
        ref={ref}
        title="Hidden title"
        hideTitle
        series={[
          { name: "Pass", data: [1, 2, 3] },
          { name: "Fail", data: [3, 2, 1] },
        ]}
        categories={["Jan", "Feb", "Mar"]}
      />,
    );
    expect(texts(await exported(ref.current))).toEqual(["Pass", "Fail"]);
  });

  it("includes a round gauge's title, which sits below the ring", async () => {
    const ref = createRef<HTMLDivElement>();
    render(<Gauge ref={ref} value={-5} min={-10} max={10} title="Balance" />);
    const doc = await exported(ref.current);
    // Its value too, as SVG text: on the page it is HTML inside the ring.
    expect(texts(doc)).toEqual(["−5", "Balance"]);
    expect(doc.querySelector("foreignObject")).toBeNull();
  });

  it("writes text that wraps as one <text> per line, each where its line is", async () => {
    const ref = createRef<HTMLDivElement>();
    render(<Gauge ref={ref} value={5} max={10} size={100} title="Share of applications decided" />);
    // The title wraps after "of" and after "applications": 12px lines, 20px apart, 6px a letter.
    const title = ref.current!.querySelector(".raster-gauge__label")!.firstChild!;
    const breaks = ["Share of ".length, "Share of applications ".length];
    vi.spyOn(Range.prototype, "getBoundingClientRect").mockImplementation(function (this: Range) {
      if (this.startContainer !== title) return new DOMRect();
      const line = breaks.filter((b) => this.startOffset >= b).length;
      const start = line ? breaks[line - 1] : 0;
      // The space a line ends on has no box.
      if (breaks.includes(this.endOffset)) return new DOMRect();
      return new DOMRect(10 + (this.startOffset - start) * 6, 100 + line * 20, 6, 12);
    });
    const doc = await exported(ref.current);
    const lines = [...doc.documentElement.children].filter(
      (e) => e.localName === "text" && e.textContent !== "5",
    );
    expect(lines.map((e) => e.textContent)).toEqual(["Share of", "applications", "decided"]);
    // Each at its own line's left edge and middle, measured from the export's top left corner.
    expect(lines.map((e) => [e.getAttribute("x"), e.getAttribute("y")])).toEqual([
      ["10", "106"],
      ["10", "126"],
      ["10", "146"],
    ]);
    // And the file is big enough to hold the last and the widest of them.
    expect(+doc.documentElement.getAttribute("height")!).toBe(152);
    expect(+doc.documentElement.getAttribute("width")!).toBe(10 + "applications".length * 6);
  });

  it("writes a legend that is not a list of series: its words, and a gradient as a gradient", async () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <div ref={ref}>
        <svg data-raster-chart="" width={100} height={50} />
        <div className="raster-legend">
          <span>Rainfall</span>
          <span>0 mm</span>
          <div style={{ backgroundImage: "linear-gradient(to right, rgb(1, 2, 3), red, blue)" }} />
          <span>90 mm</span>
        </div>
      </div>,
    );
    const doc = await exported(ref.current);
    expect(texts(doc)).toEqual(["Rainfall", "0 mm", "90 mm"]);
    const stops = [...doc.querySelectorAll("linearGradient stop")];
    expect(stops.map((s) => [s.getAttribute("offset"), s.getAttribute("stop-color")])).toEqual([
      ["0", "rgb(1, 2, 3)"],
      ["0.5", "red"],
      ["1", "blue"],
    ]);
    const id = doc.querySelector("linearGradient")!.id;
    expect(doc.querySelector("rect")?.getAttribute("fill")).toBe(`url(#${id})`);
  });

  it("is still the bare chart when the target is the SVG itself", async () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <LineChart
        ref={ref}
        title="T"
        series={[{ name: "A", data: [1, 2] }]}
        categories={["a", "b"]}
      />,
    );
    const doc = await exported(ref.current!.querySelector("svg[data-raster-chart]"));
    expect(doc.documentElement.hasAttribute("data-raster-chart")).toBe(true);
    expect(texts(doc)).toEqual([]);
  });
});
