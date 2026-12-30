
// Where the divider of the compare image is, as a percentage of the frame's width, for a pointer at
// `pointerX` (clientX) over a frame that starts at `left` (its left edge in the same coordinates) and is
// `width` wide.
export function dividerPercent(pointerX: number, left: number, width: number): number {
  if (Number.isNaN(pointerX) || Number.isNaN(left) || Number.isNaN(width) || width <= 0) {
    return 50;
  }
  const percent = ((pointerX - left) / width) * 100;
  return Math.min(100, Math.max(0, percent));
}