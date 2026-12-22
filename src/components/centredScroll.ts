export interface Span {
  left: number;
  right: number;
}

/**
 * Scroll position that centres the spans in a view of the given width. If they don't all fit,
 * it centres the neighbouring group with the most of them.
 */
export function centredScroll(spans: readonly Span[], width: number): number {
  const sorted = [...spans].sort((a, b) => a.left - b.left);
  let best: Span[] = [];
  for (const first of sorted) {
    const group = sorted.filter((s) => s.left >= first.left && s.right <= first.left + width);
    if (group.length > best.length) best = group;
  }
  if (best.length === 0) return 0;
  const left = Math.min(...best.map((s) => s.left));
  const right = Math.max(...best.map((s) => s.right));
  return Math.max(0, (left + right - width) / 2);
}
