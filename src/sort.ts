/** Where a dragged row lands: it passes a neighbour once its leading edge is over the middle of that one. */
export function dropIndex(heights: number[], gap: number, from: number, dy: number): number {
  const top = (i: number) => heights.slice(0, i).reduce((sum, h) => sum + h + gap, 0);
  const middle = (i: number) => top(i) + heights[i] / 2;
  const upper = top(from) + dy, lower = upper + heights[from];
  let to = from;
  while (to < heights.length - 1 && lower > middle(to + 1)) to++;
  if (to === from) while (to > 0 && upper < middle(to - 1)) to--;
  return to;
}

/** How far row `i` has to slide while the row `from` is held over the place `to`. For the held row: the way to that place. */
export function slide(heights: number[], gap: number, from: number, to: number, i: number): number {
  const sum = (a: number, b: number) => heights.slice(a, b).reduce((x, h) => x + h + gap, 0);
  if (i === from) return to > from ? sum(from + 1, to + 1) : 0 - sum(to, from);
  if (i > from && i <= to) return -(heights[from] + gap);
  if (i < from && i >= to) return heights[from] + gap;
  return 0;
}
