import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { axe } from "../../test-utils/axe.js";
import { Gauge } from "./Gauge.js";

describe("Gauge", () => {
  it("is a meter named by its visible label", () => {
    render(<Gauge value={72} max={86} title="Assessed" />);
    const meter = screen.getByRole("meter", { name: "Assessed" });
    const label = document.getElementById(meter.getAttribute("aria-labelledby")!);
    expect(label?.textContent).toBe("Assessed");
    expect(meter.hasAttribute("aria-label")).toBe(false);
  });

  it("exposes min, max, value and a formatted valuetext", () => {
    render(<Gauge value={0.42} min={0} max={1} title="Score" formatValue={(v) => `${v * 100}%`} />);
    const meter = screen.getByRole("meter", { name: "Score" });
    expect(meter.getAttribute("aria-valuenow")).toBe("0.42");
    expect(meter.getAttribute("aria-valuemin")).toBe("0");
    expect(meter.getAttribute("aria-valuemax")).toBe("1");
    expect(meter.getAttribute("aria-valuetext")).toBe("42% of 100%");
    expect(screen.getByText("42%")).toBeTruthy();
    expect(screen.queryByText("42% of 100%")).toBeNull();
  });

  it("fills relative to min", () => {
    const { container } = render(<Gauge value={15} min={10} max={20} title="Half" size={100} />);
    const fill = container.querySelector(".raster-gauge__fill")!;
    const circumference = Number(fill.getAttribute("stroke-dasharray"));
    expect(Number(fill.getAttribute("stroke-dashoffset"))).toBeCloseTo(circumference / 2);
  });

  it("clamps outside the range", () => {
    const { container, rerender } = render(<Gauge value={150} max={100} title="Over" size={100} />);
    const fill = () => container.querySelector(".raster-gauge__fill")!;
    expect(Number(fill().getAttribute("stroke-dashoffset"))).toBe(0);
    rerender(<Gauge value={-5} max={100} title="Under" size={100} />);
    expect(Number(fill().getAttribute("stroke-dashoffset"))).toBeCloseTo(
      Number(fill().getAttribute("stroke-dasharray")),
    );
  });

  it("formats with Intl by default", () => {
    render(<Gauge value={1234} max={2000} title="Views" />);
    expect(screen.getByRole("meter").getAttribute("aria-valuetext")).toBe("1,234 of 2,000");
  });

  it("has a fixed size when given, otherwise fills its container as a square", () => {
    const { container, rerender } = render(<Gauge value={1} max={2} title="G" size={90} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.width).toBe("90px");
    expect(container.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 90 90");
    rerender(<Gauge value={1} max={2} title="G" />);
    expect(root.style.width).toBe("");
    expect(root.className).toContain("raster-gauge");
  });

  it("has no axe violations", async () => {
    const { container } = render(<Gauge value={1} max={2} title="G" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("Gauge title", () => {
  it("sits below the ring, outside the svg, so only the value is in the ring", () => {
    const { container } = render(
      <Gauge value={5} max={9} title="Households assessed" size={100} />,
    );
    const root = container.querySelector<HTMLElement>(".raster-gauge")!;
    const label = root.querySelector<HTMLElement>(".raster-gauge__label")!;
    const svg = root.querySelector("svg")!;
    expect(svg.contains(label)).toBe(false);
    expect(svg.querySelector("foreignObject")!.textContent).toBe("5");
    expect(svg.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The ring stays `size` wide and square; the gauge grows by the title's height.
    expect(svg.getAttribute("viewBox")).toBe("0 0 100 100");
    expect(root.style.width).toBe("100px");
    expect(root.style.height).toBe("");
  });

  it("keeps the full title as the accessible name, however long", () => {
    const title = "Households assessed against the national standard in the year to March";
    render(<Gauge value={5} max={9} title={title} size={100} />);
    expect(screen.getByRole("meter", { name: title })).toBeTruthy();
  });

  it("wraps freely: no line clamp, no ellipsis, no hidden overflow", () => {
    const css = readFileSync(join(import.meta.dirname, "..", "..", "styles.css"), "utf8");
    const rule = css.match(/\.raster-gauge__label\s*{([^}]*)}/)![1]!;
    expect(rule).not.toMatch(/line-clamp|text-overflow|overflow:\s*hidden|-webkit-box/);
  });
});

describe("Gauge value text", () => {
  const meter = () => screen.getByRole("meter");

  it("shows only the value visibly, and the scale in aria-valuetext", () => {
    render(<Gauge value={60} max={100} title="Score" />);
    expect(meter().getAttribute("aria-valuetext")).toBe("60 of 100");
    expect(screen.getByText("60")).toBeTruthy();
    expect(screen.queryByText("60 of 100")).toBeNull();
  });

  it("says the scale when it doesn't start at 0", () => {
    render(<Gauge value={45} min={20} max={100} title="Score" />);
    expect(meter().getAttribute("aria-valuetext")).toBe("45 on a scale of 20 to 100");
    expect(screen.getByText("45")).toBeTruthy();
  });

  it("formats the value and the scale with formatValue", () => {
    render(<Gauge value={5} max={10} title="Score" formatValue={(v) => `${v} kg`} />);
    expect(meter().getAttribute("aria-valuetext")).toBe("5 kg of 10 kg");
  });

  it("rewords aria-valuetext with labels.gaugeValue, not the visible text", () => {
    render(
      <Gauge
        value={60}
        max={100}
        title="Score"
        labels={{ gaugeValue: ({ value, max }) => `${max} sur ${value}` }}
      />,
    );
    expect(meter().getAttribute("aria-valuetext")).toBe("100 sur 60");
    expect(screen.getByText("60")).toBeTruthy();
  });

  it("pins a value above the scale: aria-valuenow at max, the real value in the text", () => {
    const { container } = render(<Gauge value={120} max={100} title="Over" size={100} />);
    expect(meter().getAttribute("aria-valuenow")).toBe("100");
    expect(meter().getAttribute("aria-valuetext")).toBe("120 of 100");
    expect(screen.getByText("120")).toBeTruthy();
    const fill = container.querySelector(".raster-gauge__fill")!;
    expect(Number(fill.getAttribute("stroke-dashoffset"))).toBe(0);
  });

  it("pins a value below the scale at min", () => {
    render(<Gauge value={-5} min={0} max={100} title="Under" size={100} />);
    expect(meter().getAttribute("aria-valuenow")).toBe("0");
    expect(meter().getAttribute("aria-valuetext")).toBe("-5 of 100");
  });
});

describe("Gauge with no usable value", () => {
  const cases: [string, number][] = [
    ["null", null as unknown as number],
    ["undefined", undefined as unknown as number],
    ["NaN", NaN],
    ["Infinity", Infinity],
    ["-Infinity", -Infinity],
  ];
  it.each(cases)('%s is not a meter: an image named "{title}: No data"', (_, value) => {
    const { container } = render(<Gauge value={value} max={100} title="Score" size={100} />);
    expect(screen.queryByRole("meter")).toBeNull();
    const img = screen.getByRole("img", { name: "Score: No data" });
    expect(img.hasAttribute("aria-valuenow")).toBe(false);
    expect(img.hasAttribute("aria-valuetext")).toBe(false);
    expect(screen.getByText("No data")).toBeTruthy();
    expect(container.querySelector(".raster-gauge__fill")).toBeNull();
    expect(container.querySelector(".raster-gauge__track")).not.toBeNull();
    expect(container.innerHTML).not.toMatch(/NaN|Infinity|undefined/);
  });

  it("is also not a meter when min is at or above max, but says the real value, not No data", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const { container } = render(<Gauge value={60} min={100} max={0} title="Score" size={100} />);
      expect(screen.queryByRole("meter")).toBeNull();
      expect(screen.getByRole("img", { name: "Score: 60" }).hasAttribute("aria-valuenow")).toBe(
        false,
      );
      expect(screen.getByText("60")).toBeTruthy();
      expect(screen.queryByText("No data")).toBeNull();
      expect(container.querySelector(".raster-gauge__fill, .raster-linear-gauge__fill")).toBeNull();
      expect(warn).toHaveBeenCalledWith(
        '[raster] Gauge: "Score" has min 100 and max 0; min must be below max, so it is not drawn as a meter.',
      );
    } finally {
      warn.mockRestore();
    }
  });

  it("warns in development when the value is outside min to max, and says what it does", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const { rerender } = render(<Gauge value={120} max={100} title="Score" size={100} />);
      expect(warn).toHaveBeenCalledWith(
        '[raster] Gauge: "Score" is 120; the scale is 0 to 100, so it is drawn pinned at 100.',
      );
      warn.mockClear();
      rerender(<Gauge value={-5} min={0} max={100} title="Score" size={100} />);
      expect(warn).toHaveBeenCalledWith(
        '[raster] Gauge: "Score" is -5; the scale is 0 to 100, so it is drawn pinned at 0.',
      );
      warn.mockClear();
      rerender(<Gauge value={100} max={100} title="Score" size={100} />);
      rerender(<Gauge value={NaN} max={100} title="Score" size={100} />);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it("uses labels.noData", () => {
    render(<Gauge value={NaN} max={100} title="Score" labels={{ noData: "Aucune donnée" }} />);
    expect(screen.getByRole("img", { name: "Score: Aucune donnée" })).toBeTruthy();
    expect(screen.getByText("Aucune donnée")).toBeTruthy();
  });

  it("has no axe violations", async () => {
    const { container } = render(<Gauge value={NaN} max={2} title="G" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("Gauge locale", () => {
  it("reads labels={{ locale: undefined }} as en, as 4.1 did, not the runtime's locale", () => {
    const toLocale = vi.spyOn(Intl, "NumberFormat");
    try {
      render(<Gauge value={1234.5} max={2000} title="Views" labels={{ locale: undefined }} />);
      expect(screen.getByRole("meter").getAttribute("aria-valuetext")).toBe("1,234.5 of 2,000");
      expect(toLocale).not.toHaveBeenCalledWith(undefined);
    } finally {
      toLocale.mockRestore();
    }
  });

  it("formats the value in labels.locale by default", () => {
    render(<Gauge value={1234.5} max={2000} title="Views" labels={{ locale: "de" }} />);
    expect(screen.getByRole("meter").getAttribute("aria-valuetext")).toBe("1.234,5 of 2.000");
  });
});

// happy-dom has no layout, so these check the numbers the component computes (the text box's
// geometry and the font sizes it passes on), not that rendered text fits: that needs a browser.
describe("Gauge centre text: computed box and font sizes", () => {
  const box = (size: number, thickness?: number) => {
    const { container } = render(
      <Gauge value={1} max={2} title="T" size={size} thickness={thickness} />,
    );
    const fo = container.querySelector("foreignObject")!;
    const inner = size - 2 * (thickness ?? 10);
    return { fo, inner, w: Number(fo.getAttribute("width")), x: Number(fo.getAttribute("x")) };
  };
  const sizes = (el: HTMLElement) => {
    const root = el.querySelector<HTMLElement>(".raster-gauge")!;
    return {
      value: parseFloat(root.style.getPropertyValue("--gauge-value-size")),
      label: parseFloat(root.style.getPropertyValue("--gauge-label-size")),
    };
  };

  it.each([80, 120, 200, 400])("computes a text box inside the inner circle at size %i", (size) => {
    const { inner, w, x } = box(size);
    // A square of side w inscribed in the inner circle has a diagonal of w * sqrt(2), kept under the inner diameter.
    expect(w * Math.SQRT2).toBeLessThan(inner);
    expect(x).toBeCloseTo((size - w) / 2);
  });

  it("passes the font sizes as custom properties, so an author's font-size rule can win", () => {
    const { container } = render(<Gauge value={5} max={9} title="T" size={100} />);
    const root = container.querySelector<HTMLElement>(".raster-gauge")!;
    expect(root.style.getPropertyValue("--gauge-value-size")).toMatch(/^\d+(\.\d+)?px$/);
    // No inline font-size on the text: an author's `.raster-gauge__value { font-size }` beats the stylesheet's.
    expect(container.querySelector<HTMLElement>(".raster-gauge__value")!.style.fontSize).toBe("");
    expect(container.querySelector<HTMLElement>(".raster-gauge__label")!.style.fontSize).toBe("");
    const css = readFileSync(join(import.meta.dirname, "..", "..", "styles.css"), "utf8");
    expect(css).toMatch(/\.raster-gauge__value\s*{[^}]*font-size:\s*var\(--gauge-value-size/);
    expect(css).toMatch(/\.raster-gauge__label\s*{[^}]*font-size:\s*var\(--gauge-label-size/);
  });

  it("scales the value font with the inner radius and shrinks it for long text", () => {
    const small = sizes(render(<Gauge value={5} max={9} title="T" size={100} />).container);
    const big = sizes(render(<Gauge value={5} max={9} title="T" size={300} />).container);
    expect(big.value).toBeGreaterThan(small.value);
    const long = sizes(
      render(<Gauge value={1200000} max={2000000} title="T" size={150} />).container,
    );
    const short = sizes(render(<Gauge value={5} max={9} title="T" size={150} />).container);
    expect(long.value).toBeLessThan(short.value);
  });

  it("never goes below 11px for the value or 10px for the title, even where the text won't fit", () => {
    for (const size of [40, 80, 100]) {
      for (const value of [NaN, 1200000]) {
        const s = sizes(
          render(<Gauge value={value} max={2000000} title="T" size={size} />).container,
        );
        expect(s.value).toBeGreaterThanOrEqual(11);
        expect(s.label).toBeGreaterThanOrEqual(10);
      }
    }
  });
});
