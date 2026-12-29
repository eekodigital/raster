import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { ChartTooltip, useChartTooltip } from "./ChartTooltip.js";

describe("ChartTooltip", () => {
  it('renders with role="tooltip" and content', () => {
    render(<ChartTooltip id="tip-1" visible={true} x={100} y={50} content="Hello" />);
    const tooltip = screen.getByRole("tooltip");
    expect(tooltip.textContent).toBe("Hello");
  });

  it("sets data-visible when visible is true", () => {
    render(<ChartTooltip id="tip-1" visible={true} x={100} y={50} content="Visible" />);
    const tooltip = screen.getByRole("tooltip");
    expect(tooltip.getAttribute("data-visible")).toBeDefined();
  });

  it("drops role=tooltip and sets aria-hidden when not visible", () => {
    const { container } = render(
      <ChartTooltip id="tip-1" visible={false} x={0} y={0} content="Hidden" />,
    );
    const el = container.querySelector("#tip-1") as HTMLElement;
    expect(el.getAttribute("role")).toBeNull();
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(el.getAttribute("data-visible")).toBeNull();
  });

  it("drops role=tooltip when visible but content is empty", () => {
    const { container } = render(<ChartTooltip id="tip-1" visible={true} x={0} y={0} content="" />);
    const el = container.querySelector("#tip-1") as HTMLElement;
    expect(el.getAttribute("role")).toBeNull();
    expect(el.getAttribute("aria-hidden")).toBe("true");
  });

  it("positions with left and top styles", () => {
    render(<ChartTooltip id="tip-2" visible={true} x={120} y={80} content="Positioned" />);
    const tooltip = screen.getByRole("tooltip");
    expect(tooltip.style.left).toBe("120px");
    expect(tooltip.style.top).toBe("80px");
  });

  it("stays aria-hidden when decorative", () => {
    const { container } = render(
      <ChartTooltip id="tip-3" visible x={0} y={0} content="Shown" decorative />,
    );
    const el = container.querySelector("#tip-3") as HTMLElement;
    expect(el.getAttribute("role")).toBeNull();
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(el.hasAttribute("data-visible")).toBe(true);
  });

  describe("stays inside its container", () => {
    afterEach(() => vi.restoreAllMocks());

    // Tooltip 80px wide in a 300px-wide container.
    function sized(x: number, tipWidth = 80) {
      vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(tipWidth);
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
      render(
        <div>
          <ChartTooltip id="t" visible x={x} y={10} content="Visitors, 30 Sep: 1,234" />
        </div>,
      );
      return screen.getByRole("tooltip").style.transform;
    }

    it("centres on the point when it fits", () => {
      expect(sized(150)).toBe("translate(calc(-50% + 0px), -100%)");
    });

    it("shifts left at the right edge instead of overflowing", () => {
      // Centred at 290 it would span 250–330; clamped to 220–300.
      expect(sized(290)).toBe("translate(calc(-50% + -30px), -100%)");
    });

    it("shifts right at the left edge", () => {
      expect(sized(10)).toBe("translate(calc(-50% + 30px), -100%)");
    });

    it("pins to the left edge when wider than the container", () => {
      expect(sized(100, 400)).toBe("translate(calc(-50% + 100px), -100%)");
    });
  });

  describe("flips below the mark when there is no room above", () => {
    afterEach(() => vi.restoreAllMocks());

    function sizedY(y: number, yBelow: number, tipHeight = 40) {
      vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(80);
      vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(tipHeight);
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
      render(
        <div>
          <ChartTooltip id="t" visible x={150} y={y} yBelow={yBelow} content="A long tooltip" />
        </div>,
      );
      return screen.getByRole("tooltip").style;
    }

    it("stays above when it fits", () => {
      const style = sizedY(100, 130);
      expect(style.top).toBe("100px");
      expect(style.transform).toBe("translate(calc(-50% + 0px), -100%)");
    });

    it("sits below the mark when it would cross the top", () => {
      const style = sizedY(20, 50);
      expect(style.top).toBe("50px");
      expect(style.transform).toBe("translate(calc(-50% + 0px), 0)");
    });
  });
});

describe("useChartTooltip", () => {
  const rect = (left: number, top: number, width = 10, height = 10) =>
    ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;

  function shown() {
    const hook = renderHook(() => useChartTooltip());
    act(() => hook.result.current.show("Pass, Jan: 5", rect(50, 60), rect(0, 0, 300, 200)));
    return hook;
  }

  afterEach(() => vi.useRealTimers());

  it("records where to put the tooltip above and below the mark", () => {
    const { result } = shown();
    expect(result.current.tooltipProps).toMatchObject({ x: 55, y: 46, yBelow: 84 });
  });

  it("is dismissed by Escape pressed anywhere, as when only hovering", () => {
    const { result } = shown();
    expect(result.current.tooltipProps.visible).toBe(true);
    act(() => {
      fireEvent.keyDown(document.body, { key: "Escape" });
    });
    expect(result.current.tooltipProps.visible).toBe(false);
  });

  it("ignores other keys", () => {
    const { result } = shown();
    act(() => {
      fireEvent.keyDown(document.body, { key: "a" });
    });
    expect(result.current.tooltipProps.visible).toBe(true);
  });

  it("stops listening for Escape once it is hidden", () => {
    const spy = vi.spyOn(document, "removeEventListener");
    const { result } = shown();
    act(() => result.current.hide());
    expect(spy).toHaveBeenCalledWith("keydown", expect.any(Function));
  });

  it("waits a moment after the pointer leaves the mark, so it can reach the tooltip", () => {
    vi.useFakeTimers();
    const { result } = shown();
    const handlers = result.current.handlers("x");
    act(() => handlers.onMouseLeave());
    expect(result.current.tooltipProps.visible).toBe(true);
    act(() => {
      result.current.tooltipProps.onMouseEnter();
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.tooltipProps.visible).toBe(true);
  });

  it("hides when the pointer leaves for good, or leaves the tooltip", () => {
    vi.useFakeTimers();
    const { result } = shown();
    act(() => {
      result.current.handlers("x").onMouseLeave();
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.tooltipProps.visible).toBe(false);

    act(() => result.current.show("again", rect(50, 60), rect(0, 0, 300, 200)));
    act(() => {
      result.current.tooltipProps.onMouseEnter();
      result.current.tooltipProps.onMouseLeave();
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.tooltipProps.visible).toBe(false);
  });

  it("hides at once on blur", () => {
    const { result } = shown();
    act(() => result.current.handlers("x").onBlur());
    expect(result.current.tooltipProps.visible).toBe(false);
  });
});
