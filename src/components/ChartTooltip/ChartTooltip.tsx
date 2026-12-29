import { useState, useCallback, useEffect, useId, useLayoutEffect, useRef } from "react";
import { placeTooltip } from "./place.js";
import type { Beside, Placement } from "./place.js";

type TooltipState = {
  visible: boolean;
  x: number;
  y: number;
  /** Where the tooltip's top sits if it has to go below the mark. */
  yBelow: number;
  /** Where it goes instead, for a mark in a stack: beside it. */
  beside?: Beside;
  /** The gap between it and its mark is its own, for the pointer to cross. */
  bridge: boolean;
  content: string;
};

/**
 * How the pointer gets from a mark to its tooltip when other marks lie between them, as they do
 * for bars: `bridged` makes the gap part of the tooltip, so the marks under it don't take the
 * pointer; `beside` also puts the tooltip to the mark's side, not above it, for a mark with others
 * stacked above and below. Points are left alone: a bridge would keep the pointer from a point
 * just above.
 */
export type TooltipReach = "bridged" | "beside";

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
    bridge: false,
    content: "",
  });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = useCallback(() => clearTimeout(timer.current), []);

  const show = useCallback(
    (content: string, rect: DOMRect, containerRect: DOMRect, reach?: TooltipReach) => {
      cancel();
      const left = rect.left - containerRect.left;
      const top = rect.top - containerRect.top;
      setState({
        visible: true,
        x: left + rect.width / 2,
        // 14 px above the mark: clear of a focused point's ring (scaled 1.6×
        // plus a 3 px outline), even if measured before the scale has finished.
        y: top - 14,
        yBelow: top + rect.height + 14,
        // 8 px to the side: clear of a bar's focus ring. The stylesheet's bridge is as wide.
        beside:
          reach === "beside"
            ? { left: left - 8, right: left + rect.width + 8, y: top + rect.height / 2 }
            : undefined,
        bridge: !!reach,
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

  // Escape dismisses a tooltip that focus or the pointer is showing, wherever focus is: a
  // hover-opened tooltip has none in the chart. That is all the key press then does, so a dialog
  // around the chart stays open: it is heard first (on the window, capturing), cancelled (a native
  // dialog closes on a press that isn't) and stopped. A press inside the tooltip's own chart
  // travels on to the chart, which also clears its selection and stops it there.
  //
  // Only while the tooltip is current: focus is in its chart, or the pointer is on it. A tooltip
  // kept up by a selection outlives both, and then it is not what the key is for: an Escape that
  // closes a menu, combobox or dialog elsewhere on the page is left alone, to reach it. (The
  // tooltip stays: WCAG 1.4.13 asks for a way to dismiss content that hover or focus brought up.)
  useEffect(() => {
    if (!state.visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const tip = document.getElementById(tooltipId);
      const chart = tip?.closest(".raster-chart") ?? tip?.parentElement;
      if (!chart) return;
      const focused = document.activeElement;
      if (!(focused && chart.contains(focused)) && !chart.matches(":hover")) return;
      hide();
      e.preventDefault();
      if (!(e.target instanceof Node && chart.contains(e.target))) e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [state.visible, hide, tooltipId]);

  /** Shows `content` by the event's target, relative to its chart container. */
  const showFor = useCallback(
    (content: string, reach?: TooltipReach) => (e: React.SyntheticEvent<SVGElement>) => {
      const el = e.currentTarget;
      const container = el.closest("[data-chart-container]");
      if (container)
        show(content, el.getBoundingClientRect(), container.getBoundingClientRect(), reach);
    },
    [show],
  );

  return {
    tooltipId,
    // The tooltip's own handlers: the pointer on it keeps it open.
    tooltipProps: { ...state, onMouseEnter: cancel, onMouseLeave: hideSoon },
    show,
    hide,
    handlers: (content: string, reach?: TooltipReach) => ({
      onMouseEnter: showFor(content, reach),
      onMouseLeave: hideSoon,
      onFocus: showFor(content, reach),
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
  /** Where its top sits if there's no room above `y`. Without one, it goes to the chart's top. */
  yBelow?: number;
  /**
   * Places it beside the mark instead of above it: its left edge at `right`, or with no room
   * there its right edge at `left`, centred on `y`.
   */
  beside?: Beside;
  /**
   * Makes the gap between it and its mark part of it, so the pointer can cross to it over other
   * marks without their tooltips replacing it.
   */
  bridge?: boolean;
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
  beside,
  bridge,
  content,
  decorative,
  onMouseEnter,
  onMouseLeave,
}: ChartTooltipProps) {
  const isActive = visible && content.length > 0;
  const ref = useRef<HTMLDivElement>(null);
  // Where it goes, once it has a size: inside its container (see `placeTooltip`).
  const [at, setAt] = useState<Placement>();
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box || !isActive) return;
    const tip = el.getBoundingClientRect();
    const room = box.getBoundingClientRect();
    // With no size (not laid out) it is left centred above the mark.
    if (tip.width)
      setAt(placeTooltip({ x, y, yBelow, beside }, tip.width, tip.height, room.width, room.height));
  }, [x, y, yBelow, beside, content, isActive]);
  // Over its mark, it takes the click meant for the mark: passes it on (see `onClick` below).
  const overMark = isActive && !!at && !at.gap;
  return (
    <div
      ref={ref}
      id={id}
      {...(isActive && !decorative ? { role: "tooltip" } : { "aria-hidden": true })}
      className="raster-tooltip"
      data-visible={isActive || undefined}
      data-gap={(bridge && at?.gap) || undefined}
      style={
        at
          ? { left: at.left, top: at.top }
          : { left: x, top: y, transform: "translate(-50%, -100%)" }
      }
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onClick={overMark ? passClickOn : undefined}
    >
      {content}
    </div>
  );
}

/**
 * A click on a tooltip that lies over its mark is meant for what is under it: the mark (so
 * `onMarkClick` and selection fire as if it had been clicked), or another mark or the plot. Only
 * the click is passed on; the pointer still rests on the tooltip, which keeps it hoverable (WCAG
 * 1.4.13). The tooltip steps out of the way for the one lookup.
 */
function passClickOn(e: React.MouseEvent<HTMLDivElement>) {
  const tip = e.currentTarget;
  tip.style.pointerEvents = "none";
  const under = document.elementFromPoint(e.clientX, e.clientY);
  tip.style.pointerEvents = "";
  if (!under || tip.contains(under)) return;
  e.stopPropagation();
  under.dispatchEvent(
    new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      clientX: e.clientX,
      clientY: e.clientY,
      ctrlKey: e.ctrlKey,
      shiftKey: e.shiftKey,
      altKey: e.altKey,
      metaKey: e.metaKey,
    }),
  );
}
