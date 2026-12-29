import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { axe } from "../../test-utils/axe.js";
import { LinearGauge } from "./LinearGauge.js";

describe("LinearGauge", () => {
  it("is a meter named by its visible label", () => {
    render(<LinearGauge value={42} max={100} title="Progress" />);
    const meter = screen.getByRole("meter", { name: "Progress" });
    expect(document.getElementById(meter.getAttribute("aria-labelledby")!)?.textContent).toBe(
      "Progress",
    );
  });

  it("exposes min, max, value and a formatted valuetext", () => {
    render(
      <LinearGauge value={30} min={10} max={50} title="Load" formatValue={(v) => `${v} kg`} />,
    );
    const meter = screen.getByRole("meter", { name: "Load" });
    expect(meter.getAttribute("aria-valuemin")).toBe("10");
    expect(meter.getAttribute("aria-valuemax")).toBe("50");
    expect(meter.getAttribute("aria-valuenow")).toBe("30");
    expect(meter.getAttribute("aria-valuetext")).toBe("30 kg on a scale of 10 kg to 50 kg");
    expect(screen.getByText("30 kg")).toBeTruthy();
  });

  it("fills relative to min and clamps", () => {
    const { container, rerender } = render(
      <LinearGauge value={30} min={10} max={50} title="Load" />,
    );
    const fill = () => container.querySelector<HTMLElement>(".raster-linear-gauge__fill")!;
    expect(fill().style.width).toBe("50%");
    rerender(<LinearGauge value={99} min={10} max={50} title="Load" />);
    expect(fill().style.width).toBe("100%");
    rerender(<LinearGauge value={0} min={10} max={50} title="Load" />);
    expect(fill().style.width).toBe("0%");
  });

  it("uses formatLabel for the visible value", () => {
    render(
      <LinearGauge
        value={3}
        max={4}
        title="Steps"
        height={4}
        formatLabel={(v, max) => `${v} of ${max}`}
      />,
    );
    expect(screen.getByText("3 of 4")).toBeTruthy();
    expect(screen.getByRole("meter").getAttribute("aria-valuetext")).toBe("3 of 4");
  });

  it("has no axe violations", async () => {
    const { container } = render(<LinearGauge value={1} max={2} title="G" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("LinearGauge value text", () => {
  const meter = () => screen.getByRole("meter");

  it("says the value against the scale, visibly and in aria-valuetext", () => {
    render(<LinearGauge value={60} max={100} title="Score" />);
    expect(meter().getAttribute("aria-valuetext")).toBe("60 of 100");
    expect(screen.getByText("60")).toBeTruthy();
    expect(screen.queryByText("60 of 100")).toBeNull();
  });

  it("says the scale when it doesn't start at 0", () => {
    render(<LinearGauge value={45} min={20} max={100} title="Score" />);
    expect(meter().getAttribute("aria-valuetext")).toBe("45 on a scale of 20 to 100");
    expect(screen.getByText("45")).toBeTruthy();
  });

  it("rewords aria-valuetext with labels.gaugeValue, not the visible text", () => {
    render(
      <LinearGauge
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
    const { container } = render(<LinearGauge value={120} max={100} title="Over" />);
    expect(meter().getAttribute("aria-valuenow")).toBe("100");
    expect(meter().getAttribute("aria-valuetext")).toBe("120 of 100");
    expect(screen.getByText("120")).toBeTruthy();
    expect(container.querySelector<HTMLElement>(".raster-linear-gauge__fill")!.style.width).toBe(
      "100%",
    );
  });

  it("pins a value below the scale at min", () => {
    render(<LinearGauge value={-5} max={100} title="Under" />);
    expect(meter().getAttribute("aria-valuenow")).toBe("0");
    expect(meter().getAttribute("aria-valuetext")).toBe("-5 of 100");
  });
});

describe("LinearGauge with no usable value", () => {
  const cases: [string, number][] = [
    ["null", null as unknown as number],
    ["undefined", undefined as unknown as number],
    ["NaN", NaN],
    ["Infinity", Infinity],
    ["-Infinity", -Infinity],
  ];
  it.each(cases)('%s is not a meter: an image named "{title}: No data"', (_, value) => {
    const { container } = render(<LinearGauge value={value} max={100} title="Score" />);
    expect(screen.queryByRole("meter")).toBeNull();
    const img = screen.getByRole("img", { name: "Score: No data" });
    expect(img.hasAttribute("aria-valuenow")).toBe(false);
    expect(screen.getByText("No data")).toBeTruthy();
    expect(container.querySelector<HTMLElement>(".raster-linear-gauge__fill")).toBeNull();
    expect(container.querySelector(".raster-linear-gauge__track")).not.toBeNull();
    expect(container.innerHTML).not.toMatch(/NaN|Infinity|undefined/);
  });

  it("is also not a meter when min is at or above max, but says the real value, not No data", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const { container } = render(<LinearGauge value={60} min={100} max={100} title="Score" />);
      expect(screen.queryByRole("meter")).toBeNull();
      expect(screen.getByRole("img", { name: "Score: 60" }).hasAttribute("aria-valuenow")).toBe(
        false,
      );
      expect(screen.getByText("60")).toBeTruthy();
      expect(screen.queryByText("No data")).toBeNull();
      expect(container.querySelector(".raster-gauge__fill, .raster-linear-gauge__fill")).toBeNull();
      expect(warn).toHaveBeenCalledWith(
        '[raster] LinearGauge: "Score" has min 100 and max 100; min must be below max, so it is not drawn as a meter.',
      );
    } finally {
      warn.mockRestore();
    }
  });

  it("warns in development when the value is outside min to max, and says what it does", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const { rerender } = render(<LinearGauge value={120} max={100} title="Score" />);
      expect(warn).toHaveBeenCalledWith(
        '[raster] LinearGauge: "Score" is 120; the scale is 0 to 100, so it is drawn pinned at 100.',
      );
      warn.mockClear();
      rerender(<LinearGauge value={-5} min={0} max={100} title="Score" />);
      expect(warn).toHaveBeenCalledWith(
        '[raster] LinearGauge: "Score" is -5; the scale is 0 to 100, so it is drawn pinned at 0.',
      );
      warn.mockClear();
      rerender(<LinearGauge value={100} max={100} title="Score" />);
      rerender(<LinearGauge value={NaN} max={100} title="Score" />);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it("shows No data even when formatLabel is given", () => {
    render(<LinearGauge value={NaN} max={4} title="Steps" formatLabel={(v, m) => `${v}/${m}`} />);
    expect(screen.getByText("No data")).toBeTruthy();
  });

  it("uses labels.noData", () => {
    render(
      <LinearGauge value={NaN} max={100} title="Score" labels={{ noData: "Aucune donnée" }} />,
    );
    expect(screen.getByRole("img", { name: "Score: Aucune donnée" })).toBeTruthy();
  });

  it("has no axe violations", async () => {
    const { container } = render(<LinearGauge value={NaN} max={2} title="G" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("LinearGauge locale", () => {
  it("formats the value in labels.locale by default", () => {
    render(<LinearGauge value={1234.5} max={2000} title="Views" labels={{ locale: "de" }} />);
    expect(screen.getByRole("meter").getAttribute("aria-valuetext")).toBe("1.234,5 of 2.000");
  });
});
