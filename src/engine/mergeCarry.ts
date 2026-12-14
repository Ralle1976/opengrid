import { normalizeRange } from './address';
import { rectsIntersect } from './merges';
import type { CellRange, MergeRect, SheetMeta } from '../types/grid';

/**
 * The merges a cut carries along.
 *
 * Excel moves a merged block whole when it carries a block in a cut: the merge leaves
 * the source with its cells and lands at the target, and the source stands without the
 * merge. The copy holds the blocks that lie complete in the cut range with none of
 * their rows hidden; anything else a cut refuses, because a block that cannot travel
 * as one piece would stay behind as a shell of itself.
 */

/** Whether two blocks name the same rectangle. */
export function sameRect(a: MergeRect, b: MergeRect): boolean {
  return (
    a.minRow === b.minRow &&
    a.maxRow === b.maxRow &&
    a.minCol === b.minCol &&
    a.maxCol === b.maxCol
  );
}

/**
 * The merged blocks that lie complete inside a range with every one of their rows among
 * the rows the copy keeps: the blocks a copy holds whole, and the only ones a cut may
 * carry along.
 */
export function mergesWithin(
  merges: MergeRect[] | undefined,
  bounds: MergeRect,
  keptRows: ReadonlySet<number>
): MergeRect[] {
  const kept: MergeRect[] = [];
  for (const rect of merges ?? []) {
    if (
      rect.minRow >= bounds.minRow &&
      rect.maxRow <= bounds.maxRow &&
      rect.minCol >= bounds.minCol &&
      rect.maxCol <= bounds.maxCol &&
      everyRowKept(rect, keptRows)
    ) {
      kept.push(rect);
    }
  }
  return kept;
}

/** Whether every row of a block is among the rows a copy keeps. */
function everyRowKept(rect: MergeRect, keptRows: ReadonlySet<number>): boolean {
  for (let row = rect.minRow; row <= rect.maxRow; row++) {
    if (!keptRows.has(row)) return false;
  }
  return true;
}

/**
 * Refuses a cut that would tear a merged block: a selection that cuts into a block
 * without taking all of it, or that leaves one of the block's rows hidden, cannot move
 * the block as one piece. Excel refuses such a cut; so does the grid.
 */
export function assertWholeMergeCut(
  sheet: Pick<SheetMeta, 'merges'>,
  range: CellRange,
  hiddenRows: ReadonlySet<number>
): void {
  const bounds = normalizeRange(range);
  for (const rect of sheet.merges) {
    if (!rectsIntersect(rect, bounds)) continue;
    const whole =
      rect.minRow >= bounds.minRow &&
      rect.maxRow <= bounds.maxRow &&
      rect.minCol >= bounds.minCol &&
      rect.maxCol <= bounds.maxCol;
    // A row the filter or the hand hides has not travelled when the copy was made, so
    // the block cannot land as one piece: the cut refuses the same way it refuses a
    // selection that tears the block.
    const visible = everyRowVisible(rect, hiddenRows);
    if (whole && visible) continue;
    throw new Error(
      'A cut of a merged cell has to take the whole block, and none of its rows may be hidden.'
    );
  }
}

/** Whether none of a block's rows is hidden. */
function everyRowVisible(rect: MergeRect, hiddenRows: ReadonlySet<number>): boolean {
  for (let row = rect.minRow; row <= rect.maxRow; row++) {
    if (hiddenRows.has(row)) return false;
  }
  return true;
}