/**
 * Where a tooltip goes when it is placed beside its mark instead of above it: its left edge at
 * `right`, or its right edge at `left`, centred on `y`. In px from the container's top left.
 */
export type Beside = { left: number; right: number; y: number };

export type TooltipAnchor = {
  /** The mark's centre. */
  x: number;
  /** The tooltip's bottom edge when it sits above the mark. */
  y: number;
  /** Its top edge when it sits below the mark. Without one it stays above. */
  yBelow?: number;
  beside?: Beside;
};

export type Placement = {
  left: number;
  top: number;
  /** The tooltip's edge that faces its mark across a gap; none when it lies over the mark. */
  gap?: "top" | "right" | "bottom" | "left";
};

/** `start`, moved so that `size` lies within `room`; at 0 when it is larger than the room. */
const within = (start: number, size: number, room: number) =>
  Math.max(0, Math.min(start, room - size));

/**
 * The top left of a tooltip `w` by `h` px in a container `W` by `H` px, so that it stays inside.
 *
 * Above its mark by default. With no room above, below it, but only if it fits there (and a
 * `yBelow` is given); otherwise at the container's top, over the mark. Beside a mark (one in a stack): to its right, or its left
 * with no room on the right; with no room on either side, over the mark. Over the mark is safe:
 * the pointer is then already on the tooltip, which keeps it open.
 */
export function placeTooltip(
  { x, y, yBelow, beside }: TooltipAnchor,
  w: number,
  h: number,
  W: number,
  H: number,
): Placement {
  if (beside) {
    const top = within(beside.y - h / 2, h, H);
    if (beside.right + w <= W) return { left: beside.right, top, gap: "left" };
    if (beside.left - w >= 0) return { left: beside.left - w, top, gap: "right" };
    return { left: within(beside.right, w, W), top };
  }
  const left = within(x - w / 2, w, W);
  if (y - h >= 0) return { left, top: y - h, gap: "bottom" };
  // With nowhere below to go, at the top, over the mark: never above the container.
  if (yBelow === undefined) return { left, top: 0 };
  return yBelow + h <= H ? { left, top: yBelow, gap: "top" } : { left, top: 0 };
}
