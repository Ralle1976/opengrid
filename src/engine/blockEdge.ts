import type { CellAddress, CellBounds } from '../types/grid';
import { stepVisibleRow } from './autofilter';

/** Whether a cell holds something: what the workbook stores in it, not how it is dressed. */
export type CellFilled = (row: number, col: number) => boolean;

/** How large the grid is; a walk stops at its last row and its last column. */
export interface GridSize {
  rows: number;
  cols: number;
}

const NO_HIDDEN: ReadonlySet<number> = new Set<number>();

/**
 * The cell a Ctrl+Arrow walk lands on.
 *
 * Inside a run of filled cells the walk ends on the last cell of the run. Next to an empty
 * cell, or from an empty cell, it goes on to the next cell that holds something. A walk that
 * finds none stops at the edge of the grid. The rows and the columns that are hidden are
 * stepped over, so the cursor never comes to rest on a cell that is out of view.
 */
export function edgeOfBlock(
  from: CellAddress,
  dr: number,
  dc: number,
  size: GridSize,
  filled: CellFilled,
  hiddenRows: ReadonlySet<number> = NO_HIDDEN,
  hiddenCols: ReadonlySet<number> = NO_HIDDEN
): CellAddress {
  const lastRow = size.rows - 1;
  const lastCol = size.cols - 1;
  const step = (addr: CellAddress): CellAddress | null => {
    if (dr !== 0) {
      const row = stepVisibleRow(addr.row, dr, lastRow, hiddenRows);
      return row === addr.row ? null : { row, col: addr.col };
    }
    const col = stepVisibleRow(addr.col, dc, lastCol, hiddenCols);
    return col === addr.col ? null : { row: addr.row, col };
  };

  let at = from;
  let next = step(at);
  if (!next) return from;

  if (filled(from.row, from.col) && filled(next.row, next.col)) {
    while (next && filled(next.row, next.col)) {
      at = next;
      next = step(at);
    }
    return at;
  }

  // The run is over, or nothing stood here: the next cell that holds something, or the edge.
  while (next && !filled(next.row, next.col)) {
    at = next;
    next = step(at);
  }
  return next ?? at;
}

/** The rows of one column already found empty, so that they are not read a second time. */
interface LookedAt {
  /** The column the finding belongs to; another column is read from the start. */
  col: number;
  from: number;
  to: number;
}

/**
 * The block of cells around the cursor that no empty row and no empty column cuts off —
 * what the first Ctrl+A takes. A cursor on an empty cell stands in no block, so the whole
 * sheet is taken instead.
 *
 * A row joins the block when it holds something in the columns the block already covers,
 * and a column joins it when it holds something in the rows it already covers; either can
 * bring in the other. Every candidate row is new and is read once across the block, and a
 * candidate column that found nothing is read again only over the rows that joined since —
 * so the walk costs about what the block holds rather than its square, and a keypress
 * cannot stall on a long sheet.
 */
export function currentRegion(from: CellAddress, size: GridSize, filled: CellFilled): CellBounds {
  const whole: CellBounds = {
    minRow: 0,
    maxRow: size.rows - 1,
    minCol: 0,
    maxCol: size.cols - 1,
  };
  if (!filled(from.row, from.col)) return whole;

  const region: CellBounds = {
    minRow: from.row,
    maxRow: from.row,
    minCol: from.col,
    maxCol: from.col,
  };
  let left: LookedAt | null = null;
  let right: LookedAt | null = null;

  const rowHolds = (row: number): boolean => {
    for (let col = region.minCol; col <= region.maxCol; col++) {
      if (filled(row, col)) return true;
    }
    return false;
  };
  const colHolds = (col: number, looked: LookedAt | null): boolean => {
    const skip = looked && looked.col === col ? looked : null;
    for (let row = region.minRow; row <= region.maxRow; row++) {
      if (skip && row >= skip.from && row <= skip.to) continue;
      if (filled(row, col)) return true;
    }
    return false;
  };

  let grew = true;
  while (grew) {
    grew = false;

    if (region.minRow > 0 && rowHolds(region.minRow - 1)) {
      region.minRow -= 1;
      grew = true;
    }
    if (region.maxRow < whole.maxRow && rowHolds(region.maxRow + 1)) {
      region.maxRow += 1;
      grew = true;
    }

    if (region.minCol > 0) {
      if (colHolds(region.minCol - 1, left)) {
        region.minCol -= 1;
        grew = true;
      } else {
        left = { col: region.minCol - 1, from: region.minRow, to: region.maxRow };
      }
    }
    if (region.maxCol < whole.maxCol) {
      if (colHolds(region.maxCol + 1, right)) {
        region.maxCol += 1;
        grew = true;
      } else {
        right = { col: region.maxCol + 1, from: region.minRow, to: region.maxRow };
      }
    }
  }

  return region;
}
