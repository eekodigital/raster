import { fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { axe } from "../../test-utils/axe.js";
import { DEFAULT_LABELS } from "../../utils/labels.js";
import { useSelection } from "../../utils/use-selection.js";
import { ChartDataTable } from "./ChartDataTable.js";
import { SvgChartFrame, type SvgChartFrameProps } from "./ChartFrame.js";
import { ChartLegend } from "./ChartLegend.js";

const TABLE = {
  caption: "Data for Sales",
  headers: ["Month", "Total"],
  rows: [
    { key: "a", cells: ["Jan", "10"] },
    { key: "b", cells: ["Feb", "12"] },
  ],
};

describe("ChartDataTable", () => {
  it("is a closed native disclosure by default, with the table inside it", () => {
    render(<ChartDataTable {...TABLE} labels={DEFAULT_LABELS} />);
    const summary = screen.getByText("Show data table", { selector: "summary" });
    const details = summary.parentElement as HTMLDetailsElement;
    expect(details.tagName).toBe("DETAILS");
    expect(details.open).toBe(false);
    // The table is in the HTML (no `hidden`), so it opens without JavaScript.
    const table = details.querySelector("table")!;
    expect(table.hidden).toBe(false);
  });

  it("expands to a captioned table with scoped headers", () => {
    render(<ChartDataTable {...TABLE} labels={DEFAULT_LABELS} />);
    fireEvent.click(screen.getByText("Show data table", { selector: "summary" }));
    const summary = screen.getByText("Hide data table", { selector: "summary" });
    expect((summary.parentElement as HTMLDetailsElement).open).toBe(true);
    screen.getByRole("table", { name: "Data for Sales" });
    expect(document.querySelector("caption")?.textContent).toBe("Data for Sales");
    expect(
      screen.getAllByRole("columnheader").map((th) => [th.textContent, th.getAttribute("scope")]),
    ).toEqual([
      ["Month", "col"],
      ["Total", "col"],
    ]);
    expect(
      screen.getAllByRole("rowheader").map((th) => [th.textContent, th.getAttribute("scope")]),
    ).toEqual([
      ["Jan", "row"],
      ["Feb", "row"],
    ]);
    expect(screen.getAllByRole("cell").map((td) => td.textContent)).toEqual(["10", "12"]);
    fireEvent.click(summary);
    expect((summary.parentElement as HTMLDetailsElement).open).toBe(false);
    expect(summary.textContent).toBe("Show data table");
  });

  it("end-aligns data column headers to match their cells", () => {
    const { rerender } = render(
      <ChartDataTable {...TABLE} labels={DEFAULT_LABELS} mode="visually-hidden" />,
    );
    const cls = () => screen.getAllByRole("columnheader").map((th) => th.className);
    // The row-header column stays start-aligned; data columns (end-aligned cells) match.
    expect(cls()).toEqual(["", "raster-chart__col-end"]);
    rerender(
      <ChartDataTable
        {...TABLE}
        rowHeaders={false}
        labels={DEFAULT_LABELS}
        mode="visually-hidden"
      />,
    );
    expect(cls()).toEqual(["raster-chart__col-end", "raster-chart__col-end"]);
  });

  it("can render rows without row headers", () => {
    render(
      <ChartDataTable
        {...TABLE}
        rowHeaders={false}
        labels={DEFAULT_LABELS}
        mode="visually-hidden"
      />,
    );
    expect(screen.queryAllByRole("rowheader")).toHaveLength(0);
    expect(screen.getAllByRole("cell")).toHaveLength(4);
  });

  it("can instead be always present but visually hidden", () => {
    render(<ChartDataTable {...TABLE} labels={DEFAULT_LABELS} mode="visually-hidden" />);
    expect(screen.queryByRole("button")).toBeNull();
    const table = screen.getByRole("table", { name: "Data for Sales" });
    // Inline fallback keeps it hidden without the stylesheet.
    expect(table.style.position).toBe("absolute");
    expect(table.style.clipPath).toBe("inset(50%)");
  });

  it("describes the toggle by the chart title when given", () => {
    render(
      <>
        <span id="t">Sales</span>
        <ChartDataTable {...TABLE} labels={DEFAULT_LABELS} describedBy="t" />
      </>,
    );
    expect(document.querySelector("summary")?.getAttribute("aria-describedby")).toBe("t");
  });
});

describe("ChartLegend", () => {
  const items = [
    { label: "A", color: "red" },
    { label: "B", color: "blue" },
  ];

  it("renders a line swatch per item as inline SVG", () => {
    const { container } = render(<ChartLegend items={items} />);
    expect(screen.getByText("A")).toBeTruthy();
    const lines = container.querySelectorAll("svg.raster-legend__swatch line");
    expect([...lines].map((l) => l.getAttribute("stroke"))).toEqual(["red", "blue"]);
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelectorAll("path")).toHaveLength(0);
  });

  it("adds the series marker shape when asked", () => {
    const { container } = render(<ChartLegend items={items} marker />);
    const markers = [...container.querySelectorAll("path.raster-legend__marker")];
    expect(markers).toHaveLength(2);
    expect(markers[0].getAttribute("d")).not.toBe(markers[1].getAttribute("d"));
    expect(markers[1].getAttribute("fill")).toBe("blue");
  });

  it("marks a line swatch with a marker, which takes its line's pattern in forced colours", () => {
    const marked = render(<ChartLegend items={items} marker />).container;
    for (const swatch of marked.querySelectorAll("svg.raster-legend__swatch"))
      expect(swatch.getAttribute("class")).toBe(
        "raster-legend__swatch raster-legend__swatch--marker",
      );
    // A line swatch without one takes its bar's.
    const plain = render(<ChartLegend items={items} />).container;
    expect(plain.querySelector("svg")?.getAttribute("class")).toBe("raster-legend__swatch");
  });

  it("widens every marker swatch when a series is dashed or dotted, the marker first", () => {
    const { container } = render(
      <ChartLegend
        items={[
          { label: "A", color: "red", lineStyle: "dashed" },
          { label: "B", color: "blue", lineStyle: "dotted" },
          { label: "C", color: "green" },
        ]}
        marker
      />,
    );
    for (const swatch of container.querySelectorAll("svg.raster-legend__swatch")) {
      expect(swatch.getAttribute("width")).toBe("32");
      expect(swatch.getAttribute("class")).toBe(
        "raster-legend__swatch raster-legend__swatch--marker raster-legend__swatch--wide",
      );
      // The marker at the start, then 23 px of line clear of it, drawn from the
      // swatch's far edge so each pattern starts on a mark flush with it.
      const line = swatch.querySelector("line")!;
      expect([line.getAttribute("x1"), line.getAttribute("x2")]).toEqual(["32", "9"]);
    }
    expect(container.querySelector(".raster-legend__marker")?.getAttribute("d")).toMatch(
      /^M0.5 4a3 3/,
    );
    expect([...container.querySelectorAll("line")].map((l) => l.getAttribute("class"))).toEqual([
      "raster-legend__line raster-legend__line--dashed",
      "raster-legend__line raster-legend__line--dotted",
      "raster-legend__line",
    ]);
  });

  it("keeps marker swatches 16 px, the marker centred, when every line is solid", () => {
    const { container } = render(
      <ChartLegend items={[...items, { label: "S", color: "red", lineStyle: "solid" }]} marker />,
    );
    for (const swatch of container.querySelectorAll("svg.raster-legend__swatch")) {
      expect(swatch.getAttribute("width")).toBe("16");
      expect(swatch.getAttribute("class")).toBe(
        "raster-legend__swatch raster-legend__swatch--marker",
      );
      const line = swatch.querySelector("line")!;
      expect([line.getAttribute("x1"), line.getAttribute("x2")]).toEqual(["2", "14"]);
    }
    expect(container.querySelector(".raster-legend__marker")?.getAttribute("d")).toMatch(
      /^M5 4a3 3/,
    );
  });

  it("renders marker-only swatches", () => {
    const { container } = render(<ChartLegend items={items} swatch="dot" marker />);
    expect(container.querySelectorAll("line")).toHaveLength(0);
    expect(container.querySelectorAll("path.raster-legend__marker")).toHaveLength(2);
  });

  it("renders dot swatches and tags each with its series slot", () => {
    const { container } = render(<ChartLegend items={items} swatch="dot" />);
    const swatches = container.querySelectorAll("svg.raster-legend__swatch");
    expect([...swatches].map((s) => s.getAttribute("data-series"))).toEqual(["1", "2"]);
    expect(container.querySelectorAll("circle")).toHaveLength(2);
  });
});

function Frame(props: Partial<SvgChartFrameProps> & { onSelect?: (v: number | null) => void }) {
  const plotRef = useRef<HTMLDivElement>(null);
  const selection = useSelection<number>(undefined, props.onSelect, DEFAULT_LABELS);
  return (
    <SvgChartFrame
      title="Sales"
      summary="Bar chart, 2 points."
      labels={DEFAULT_LABELS}
      plotRef={plotRef}
      width={300}
      height={150}
      table={TABLE}
      selection={selection}
      {...props}
    >
      <rect
        role="button"
        aria-label="Jan: 10, 1 of 2"
        aria-pressed={selection.selected === 0}
        tabIndex={0}
        onClick={() => selection.toggle(0)}
      />
    </SvgChartFrame>
  );
}

describe("ChartFrame", () => {
  it("is a figure labelled by its visible title and described by a summary", () => {
    render(<Frame />);
    const figure = screen.getByRole("figure", { name: "Sales" });
    const summary = document.getElementById(figure.getAttribute("aria-describedby")!)!;
    expect(summary.textContent).toBe("Bar chart, 2 points.");
    expect(screen.getByText("Sales").className).toBe("raster-chart__title");
  });

  it("leaves the data table out with dataTable none, for apps that offer their own", () => {
    const { container } = render(<Frame dataTable="none" />);
    expect(container.querySelector("details, table")).toBeNull();
  });

  it("puts actions on the data table button's row, inside the figure", () => {
    render(<Frame actions={<button type="button">Download SVG</button>} />);
    const row = screen
      .getByRole("button", { name: "Download SVG" })
      .closest(".raster-chart__actions")!;
    expect(row.querySelector("details > summary")?.textContent).toBe("Show data table");
    expect(row.closest("[role=figure]")).not.toBeNull();
  });

  it("keeps actions without the built-in table", () => {
    render(<Frame dataTable="none" actions={<button type="button">Share</button>} />);
    expect(
      screen.getByRole("button", { name: "Share" }).closest(".raster-chart__actions"),
    ).not.toBeNull();
  });

  it("can visually hide the title", () => {
    render(<Frame hideTitle />);
    screen.getByRole("figure", { name: "Sales" });
    expect(screen.getByText("Sales").className).toContain("raster-sr-only");
  });

  it("renders the SVG as a group described as a chart, without graphics roles", () => {
    const { container } = render(<Frame />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("role")).toBe("group");
    expect(svg.getAttribute("aria-roledescription")).toBe("chart");
    expect(svg.getAttribute("viewBox")).toBe("0 0 300 150");
    expect(container.innerHTML).not.toMatch(/graphics-/);
  });

  it("sizes the plot with CSS so server and client layouts match", () => {
    const { container, rerender } = render(<Frame plotStyle={{ height: 150 }} />);
    const plot = container.querySelector<HTMLElement>(".raster-chart__plot")!;
    expect(plot.style.height).toBe("150px");
    rerender(<Frame plotStyle={{ aspectRatio: "2" }} />);
    expect(plot.style.aspectRatio).toMatch(/^2/);
  });

  it("clears the selection on Escape inside the chart and announces it", () => {
    const onSelect = vi.fn();
    const outer = vi.fn();
    render(
      <div onKeyDown={outer}>
        <Frame onSelect={onSelect} />
      </div>,
    );
    const mark = screen.getByRole("button", { name: "Jan: 10, 1 of 2" });
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("");
    fireEvent.click(mark);
    expect(mark.getAttribute("aria-pressed")).toBe("true");
    fireEvent.keyDown(mark, { key: "Escape" });
    expect(mark.getAttribute("aria-pressed")).toBe("false");
    expect(onSelect).toHaveBeenLastCalledWith(null);
    expect(status.textContent).toBe("Selection cleared");
    // Handled, so it doesn't also close a surrounding dialog.
    expect(outer).not.toHaveBeenCalled();
    // With nothing selected, Escape passes through.
    fireEvent.keyDown(mark, { key: "Escape" });
    expect(outer).toHaveBeenCalledTimes(1);
    // A new selection clears the stale announcement.
    fireEvent.click(mark);
    expect(status.textContent).toBe("");
  });

  it("ignores Escape pressed outside the chart", () => {
    render(<Frame />);
    const mark = screen.getByRole("button", { name: "Jan: 10, 1 of 2" });
    fireEvent.click(mark);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(mark.getAttribute("aria-pressed")).toBe("true");
  });

  it("has no axe violations", async () => {
    const { container } = render(
      <Frame legend={<ChartLegend items={[{ label: "A", color: "red" }]} />} />,
    );
    fireEvent.click(screen.getByText("Show data table", { selector: "summary" }));
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("useSelection", () => {
  function Controlled({
    value,
    onSelect,
  }: {
    value: number | null;
    onSelect: (v: number | null) => void;
  }) {
    const s = useSelection<number>(value, onSelect, DEFAULT_LABELS);
    return (
      <button type="button" onClick={() => s.toggle(1)}>
        {String(s.selected)}
      </button>
    );
  }

  it("follows the controlled value and reports changes", () => {
    const onSelect = vi.fn();
    const { rerender } = render(<Controlled value={null} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button"));
    expect(onSelect).toHaveBeenCalledWith(1);
    expect(screen.getByRole("button").textContent).toBe("null");
    rerender(<Controlled value={1} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button"));
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });
});

describe("table column labels", () => {
  const de = {
    categoryColumn: "Kategorie",
    valueColumn: "Wert",
    percentageColumn: "Anteil",
    periodColumn: "Zeitraum",
    axisColumn: "Achse",
    xColumn: "x-Wert",
    yColumn: "y-Wert",
  };
  const headers = () => screen.getAllByRole("columnheader").map((th) => th.textContent);

  it("translates every generated header", async () => {
    const { BarChart } = await import("../BarChart/BarChart.js");
    const { DonutChart } = await import("../DonutChart/DonutChart.js");
    const { LineChart } = await import("../LineChart/LineChart.js");
    const { RadarChart } = await import("../RadarChart/RadarChart.js");
    const { ScatterChart } = await import("../ScatterChart/ScatterChart.js");
    const common = { labels: de, dataTable: "visually-hidden" as const };
    const cases: [React.ReactElement, (string | null)[]][] = [
      [<BarChart data={[{ label: "A", value: 1 }]} title="B" {...common} />, ["Kategorie", "Wert"]],
      [
        <DonutChart data={[{ label: "A", value: 1, color: "red" }]} title="D" {...common} />,
        ["Kategorie", "Wert", "Anteil"],
      ],
      [
        <LineChart series={[{ name: "S", data: [1] }]} categories={["A"]} title="L" {...common} />,
        ["Zeitraum", "S"],
      ],
      [
        <RadarChart
          axes={["A", "B", "C"]}
          series={[{ name: "S", data: [1, 2, 3] }]}
          title="R"
          {...common}
        />,
        ["Achse", "S"],
      ],
      [<ScatterChart data={[{ x: 1, y: 2 }]} title="Sc" {...common} />, ["x-Wert", "y-Wert"]],
    ];
    for (const [el, expected] of cases) {
      const { unmount } = render(el);
      expect(headers()).toEqual(expected);
      unmount();
    }
  });
});
