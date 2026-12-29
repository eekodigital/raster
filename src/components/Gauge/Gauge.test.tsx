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
  it("formats the value in labels.locale by default", () => {
    render(<Gauge value={1234.5} max={2000} title="Views" labels={{ locale: "de" }} />);
    expect(screen.getByRole("meter").getAttribute("aria-valuetext")).toBe("1.234,5 of 2.000");
  });
});

describe("Gauge centre text fits inside the ring", () => {
  const box = (size: number, thickness?: number) => {
    const { container } = render(
      <Gauge value={1} max={2} title="T" size={size} thickness={thickness} />,
    );
    const fo = container.querySelector("foreignObject")!;
    const inner = size - 2 * (thickness ?? 10);
    return { fo, inner, w: Number(fo.getAttribute("width")), x: Number(fo.getAttribute("x")) };
  };

  it.each([80, 120, 200, 400])("keeps the text box inside the inner circle at size %i", (size) => {
    const { inner, w, x } = box(size);
    // A square of side w inscribed in the inner circle has a diagonal of w * sqrt(2), kept under the inner diameter.
    expect(w * Math.SQRT2).toBeLessThan(inner);
    expect(x).toBeCloseTo((size - w) / 2);
  });

  it("scales the value font with the inner radius and shrinks it for long text", () => {
    const small = render(<Gauge value={5} max={9} title="T" size={100} />);
    const big = render(<Gauge value={5} max={9} title="T" size={300} />);
    const fs = (el: HTMLElement) =>
      parseFloat((el.querySelector(".raster-gauge__value") as HTMLElement).style.fontSize);
    expect(fs(big.container)).toBeGreaterThan(fs(small.container));
    const long = render(<Gauge value={1200} max={2000} title="T" size={100} />);
    expect(fs(long.container)).toBeLessThan(fs(small.container));
    const none = render(<Gauge value={NaN} max={2000} title="T" size={100} />);
    expect(fs(none.container)).toBeLessThan(fs(small.container));
  });
});
