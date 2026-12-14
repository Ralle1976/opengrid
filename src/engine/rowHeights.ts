import { MAX_ROW_HEIGHT, MIN_ROW_HEIGHT } from './gridDefaults';

/** A height a row may take: a drag or a file stops at the ends of this range. */
export function clampRowHeight(height: number): number {
  // A height that is not a number stays no height: it falls back to the smallest row.
  if (!Number.isFinite(height)) return MIN_ROW_HEIGHT;
  return Math.max(MIN_ROW_HEIGHT, Math.min(MAX_ROW_HEIGHT, Math.round(height)));
}

/**
 * The row heights a file or a saved session names, cut to the rows the sheet has and to
 * the range a row may take. A height that is not a number, or that names no row of the
 * sheet, is dropped.
 */
export function sanitizeRowHeights(
  heights: Record<number, number> | undefined,
  rows: number
): Record<number, number> | undefined {
  if (!heights || typeof heights !== 'object') return undefined;
  const next: Record<number, number> = {};
  for (const [rawIndex, rawHeight] of Object.entries(heights)) {
    const index = Number(rawIndex);
    const height = Number(rawHeight);
    if (!Number.isInteger(index) || index < 0 || index >= rows) continue;
    if (!Number.isFinite(height)) continue;
    next[index] = clampRowHeight(height);
  }
  return Object.keys(next).length > 0 ? next : undefined;
}
