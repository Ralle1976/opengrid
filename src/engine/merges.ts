import type { CellAddress, CellRange, MergeRect, SheetMeta } from '../types/grid';

/**
 * Merged cells: one block of the grid renders as a single cell whose content lives in
 * its anchor at the block's top-left. Like Excel, a merge may not cross the frozen
 * band's edge (the pinned part would have to split one cell in half), and a block may
 * never overlap another. The anchor keeps its content; the covered cells are emptied,
 * so no hidden value travels in exports or copies.
 */

/** Normalizes a selection into inclusive bounds clipped to the sheet's grid. */
export function rectOfRange(range: CellRange, sheet: Pick<SheetMeta, 'rows' | 'cols'>): MergeRect {
  const minRow = Math.max(0, Math.min(range.start.row, range.end.row));
  const maxRow = Math.min(sheet.rows - 1, Math.max(range.start.row, range.end.row));
  const minCol = Math.max(0, Math.min(range.start.col, range.end.col));
  const maxCol = Math.min(sheet.cols - 1, Math.max(range.start.col, range.end.col));
  return { minRow, maxRow, minCol, maxCol };
}

export function rectArea(rect: MergeRect): number {
  return (rect.maxRow - rect.minRow + 1) * (rect.maxCol - rect.minCol + 1);
}

export function rectsIntersect(a: MergeRect, b: MergeRect): boolean {
  return a.minRow <= b.maxRow && b.minRow <= a.maxRow && a.minCol <= b.maxCol && b.minCol <= a.maxCol;
}

/** The merged block that holds this cell, as its anchor or as a covered cell. */
export function coveringRect(
  merges: MergeRect[] | undefined,
  row: number,
  col: number
): MergeRect | undefined {
  return merges?.find(
    (rect) => row >= rect.minRow && row <= rect.maxRow && col >= rect.minCol && col <= rect.maxCol
  );
}

export function assertNoBandCrossing(sheet: SheetMeta, rect: MergeRect): void {
  if (sheet.frozenRows > 0 && rect.minRow < sheet.frozenRows && rect.maxRow >= sheet.frozenRows) {
    throw new Error(
      'A merged cell cannot cross the edge of the frozen rows. Unfreeze the panes or merge within one side of the edge.'
    );
  }
  if (sheet.frozenCols > 0 && rect.minCol < sheet.frozenCols && rect.maxCol >= sheet.frozenCols) {
    throw new Error(
      'A merged cell cannot cross the edge of the frozen columns. Unfreeze the panes or merge within one side of the edge.'
    );
  }
}

/**
 * Merges the selection into one block: the anchor keeps its content, the covered cells
 * are emptied. Merging an already merged selection is a no-op, so a second click on the
 * toolbar cannot fault. Returns the block that was added, or null for the no-op.
 */
export function addMerge(sheet: SheetMeta, range: CellRange): MergeRect | null {
  const rect = rectOfRange(range, sheet);
  if (rectArea(rect) < 2) {
    throw new Error('Merging needs a selection of at least two cells.');
  }
  const existing = sheet.merges.find((other) => rectsIntersect(other, rect));
  if (existing) {
    if (
      existing.minRow === rect.minRow &&
      existing.maxRow === rect.maxRow &&
      existing.minCol === rect.minCol &&
      existing.maxCol === rect.maxCol
    ) {
      return null;
    }
    throw new Error('The selection overlaps an already merged cell. Unmerge it first.');
  }
  assertNoBandCrossing(sheet, rect);
  sheet.merges.push(rect);
  return rect;
}

/** Removes every merged block the selection touches; returns the blocks that were removed. */
export function removeMerges(sheet: SheetMeta, range: CellRange): MergeRect[] {
  const rect = rectOfRange(range, sheet);
  const kept: MergeRect[] = [];
  const removed: MergeRect[] = [];
  for (const other of sheet.merges) {
    if (rectsIntersect(other, rect)) removed.push(other);
    else kept.push(other);
  }
  sheet.merges = kept;
  return removed;
}

/** The covered cells of a block: every cell except the anchor. */
export function coveredCells(rect: MergeRect): CellAddress[] {
  const cells: CellAddress[] = [];
  for (let r = rect.minRow; r <= rect.maxRow; r++) {
    for (let c = rect.minCol; c <= rect.maxCol; c++) {
      if (r !== rect.minRow || c !== rect.minCol) cells.push({ row: r, col: c });
    }
  }
  return cells;
}

/** Whether a range touches any merged block; sort and fill refuse over such a region. */
export function rangeTouchesMerge(
  merges: MergeRect[] | undefined,
  range: MergeRect
): MergeRect | undefined {
  return merges?.find((other) => rectsIntersect(other, range));
}

/**
 * Moves the merged blocks along when rows or columns are inserted or deleted. An insert
 * inside a block grows it; a delete shrinks or removes it. A block that would shrink to
 * a single cell stops being a merge.
 */
export function shiftMerges(
  merges: MergeRect[] | undefined,
  axis: 'row' | 'col',
  at: number,
  count: number,
  op: 'insert' | 'delete'
): MergeRect[] {
  const next: MergeRect[] = [];
  for (const rect of merges ?? []) {
    const min = axis === 'row' ? rect.minRow : rect.minCol;
    const max = axis === 'row' ? rect.maxRow : rect.maxCol;
    let movedMin = min;
    let movedMax = max;
    if (op === 'insert') {
      if (min >= at) movedMin = min + count;
      if (max >= at) movedMax = max + count;
    } else {
      if (min >= at && max < at + count) continue; // fully inside the deleted span
      // What went in front of the block moves it up as a whole; what went inside it shrinks it.
      const removedBefore = Math.max(0, Math.min(min, at + count) - at);
      const removedInside = Math.max(0, Math.min(max, at + count - 1) - Math.max(min, at) + 1);
      movedMin = min - removedBefore;
      movedMax = max - removedBefore - removedInside;
    }
    const shifted: MergeRect = axis === 'row'
      ? { ...rect, minRow: movedMin, maxRow: movedMax }
      : { ...rect, minCol: movedMin, maxCol: movedMax };
    if (rectArea(shifted) < 2) continue;
    next.push(shifted);
  }
  return next;
}

/**
 * Validates the merges a file or a saved session brought along: bounds are clipped to the
 * grid, overlaps drop the later block, blocks that would cross the frozen band's edge are
 * left out. Nothing here throws — a foreign file loads with the merges it can keep.
 */
export function sanitizeMerges(
  merges: unknown,
  sheet: Pick<SheetMeta, 'rows' | 'cols' | 'frozenRows' | 'frozenCols'>
): MergeRect[] {
  if (!Array.isArray(merges)) return [];
  const kept: MergeRect[] = [];
  for (const raw of merges) {
    if (!raw || typeof raw !== 'object') continue;
    const candidate = raw as Record<string, unknown>;
    const minRow = candidate.minRow;
    const maxRow = candidate.maxRow;
    const minCol = candidate.minCol;
    const maxCol = candidate.maxCol;
    if (
      typeof minRow !== 'number' || typeof maxRow !== 'number' ||
      typeof minCol !== 'number' || typeof maxCol !== 'number' ||
      !Number.isInteger(minRow) || !Number.isInteger(maxRow) ||
      !Number.isInteger(minCol) || !Number.isInteger(maxCol) ||
      minRow < 0 || minCol < 0 || maxRow < minRow || maxCol < minCol
    ) {
      continue;
    }
    if (minRow >= sheet.rows || minCol >= sheet.cols) continue;
    const rect: MergeRect = {
      minRow: Math.min(minRow, sheet.rows - 1),
      maxRow: Math.min(maxRow, sheet.rows - 1),
      minCol: Math.min(minCol, sheet.cols - 1),
      maxCol: Math.min(maxCol, sheet.cols - 1),
    };
    if (rectArea(rect) < 2) continue;
    if (kept.some((other) => rectsIntersect(other, rect))) continue;
    if (
      sheet.frozenRows > 0 && rect.minRow < sheet.frozenRows && rect.maxRow >= sheet.frozenRows
    ) continue;
    if (
      sheet.frozenCols > 0 && rect.minCol < sheet.frozenCols && rect.maxCol >= sheet.frozenCols
    ) continue;
    kept.push(rect);
  }
  return kept;
}
