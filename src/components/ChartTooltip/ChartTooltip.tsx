import { useState, useCallback, useEffect, useId, useLayoutEffect, useRef } from "react";

type TooltipState = {
  visible: boolean;
  x: number;
  y: number;
  /** Where the tooltip's top sits if it has to go below the mark. */
  yBelow: number;
  content: string;
};

/** How long the pointer has to get from a mark onto its tooltip (WCAG 1.4.13, hoverable). */
const LEAVE_DELAY = 150;

/**
 * Hook for chart tooltip state management.
 * Returns tooltip props and event handlers to attach to data elements.
 */
export function useChartTooltip() {
  const id = useId();
  const tooltipId = `chart-tooltip-${id}`;
  const [state, setState] = useState<TooltipState>({
    visible: false,
    x: 0,
    y: 0,
    yBelow: 0,
    content: "",
  });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = useCallback(() => clearTimeout(timer.current), []);

  const show = useCallback(
    (content: string, rect: DOMRect, containerRect: DOMRect) => {
      cancel();
      setState({
        visible: true,
        x: rect.left - containerRect.left + rect.width / 2,
        // 14 px above the mark: clear of a focused point's ring (scaled 1.6×
        // plus a 3 px outline), even if measured before the scale has finished.
        y: rect.top - containerRect.top - 14,
        yBelow: rect.bottom - containerRect.top + 14,
        content,
      });
    },
    [cancel],
  );

  const hide = useCallback(() => {
    cancel();
    setState((prev) => ({ ...prev, visible: false }));
  }, [cancel]);

  /** Hides after a moment, unless the pointer reaches the tooltip or another mark first. */
  const hideSoon = useCallback(() => {
    cancel();
    timer.current = setTimeout(hide, LEAVE_DELAY);
  }, [cancel, hide]);

  useEffect(() => cancel, [cancel]);

  // Escape dismisses it wherever focus is: a hover-opened tooltip has none in the chart.
  useEffect(() => {
    if (!state.visible) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hide();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [state.visible, hide]);

  /** Shows `content` above the event's target, relative to its chart container. */
  const showFor = useCallback(
    (content: string) => (e: React.SyntheticEvent<SVGElement>) => {
      const el = e.currentTarget;
      const container = el.closest("[data-chart-container]");
      if (container) show(content, el.getBoundingClientRect(), container.getBoundingClientRect());
    },
    [show],
  );

  return {
    tooltipId,
    // The tooltip's own handlers: the pointer on it keeps it open.
    tooltipProps: { ...state, onMouseEnter: cancel, onMouseLeave: hideSoon },
    show,
    hide,
    handlers: (content: string) => ({
      onMouseEnter: showFor(content),
      onMouseLeave: hideSoon,
      onFocus: showFor(content),
      onBlur: hide,
      "aria-describedby": tooltipId,
    }),
  };
}

export type ChartTooltipProps = {
  id: string;
  visible: boolean;
  x: number;
  y: number;
  /** Where its top sits if there's no room above `y`. Default: stay above. */
  yBelow?: number;
  content: string;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  /**
   * Visual only: always `aria-hidden`. Charts use this because each mark's
   * accessible name already carries the same text.
   */
  decorative?: boolean;
};

export function ChartTooltip({
  id,
  visible,
  x,
  y,
  yBelow,
  content,
  decorative,
  onMouseEnter,
  onMouseLeave,
}: ChartTooltipProps) {
  const isActive = visible && content.length > 0;
  const ref = useRef<HTMLDivElement>(null);
  // Nudge that keeps the tooltip inside its container at the edges, and
  // whether it has flipped below the mark for want of room above.
  const [shift, setShift] = useState(0);
  const [below, setBelow] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box || !isActive) return;
    const w = el.offsetWidth;
    const left = x - w / 2;
    const max = box.clientWidth - w;
    setShift(max < 0 ? -left : Math.min(Math.max(left, 0), max) - left);
    setBelow(yBelow !== undefined && el.offsetHeight > y);
  }, [x, y, yBelow, content, isActive]);
  return (
    <div
      ref={ref}
      id={id}
      {...(isActive && !decorative ? { role: "tooltip" } : { "aria-hidden": true })}
      className="raster-tooltip"
      data-visible={isActive || undefined}
      style={{
        left: x,
        top: below ? yBelow : y,
        transform: `translate(calc(-50% + ${shift}px), ${below ? "0" : "-100%"})`,
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {content}
    </div>
  );
}
