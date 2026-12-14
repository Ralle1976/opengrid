import { normalizeRange } from '../engine/address';
import { coveringRect } from '../engine/merges';
import type { CellBounds, CellAddress, CellRange, MergeRect, SheetMeta } from '../types/grid';

/**
 * The merged blocks of a sheet as the grid draws them: which cell stands for a block,
 * which cells render nothing, and how wide a block is drawn over the rows and columns
 * that are still shown.
 */

/** The merge block a cell belongs to, or none when the cell stands alone. */
export function mergeRectAt(sheet: SheetMeta, addr: CellAddress): MergeRect | undefined {
  return coveringRect(sheet.merges, addr.row, addr.col);
}

/** The cell a click on a block lands on: the block's anchor, or the cell itself. */
export function anchorOf(sheet: SheetMeta, addr: CellAddress): CellAddress {
  const rect = mergeRectAt(sheet, addr);
  return rect ? { row: rect.minRow, col: rect.minCol } : addr;
}

/** The rectangle a block covers as a selectable range; a lone cell covers itself. */
export function blockRangeOf(sheet: SheetMeta, addr: CellAddress): CellRange {
  const rect = mergeRectAt(sheet, addr);
  if (!rect) return { start: addr, end: addr };
  return {
    start: { row: rect.minRow, col: rect.minCol },
    end: { row: rect.maxRow, col: rect.maxCol },
  };
}

/** Whether a block and a range share at least one cell. */
export function touchesRange(rect: MergeRect, range: CellRange): boolean {
  const n = normalizeRange(range);
  return rect.minRow <= n.maxRow && n.minRow <= rect.maxRow &&
    rect.minCol <= n.maxCol && n.minCol <= rect.maxCol;
}

/**
 * What a visible cell draws for its block: the spans counted over the rows and columns
 * still shown, and the cell that draws them is the first visible one of the block. A
 * block with no visible row or column left draws nothing anywhere, and so does every
 * cell of a block that another cell stands in for.
 */
export function visibleBlockAt(
  rect: MergeRect | undefined,
  row: number,
  col: number,
  hiddenRows: ReadonlySet<number>,
  hiddenCols: ReadonlySet<number>
): { colSpan: number; rowSpan: number } | null {
  if (!rect) return { colSpan: 1, rowSpan: 1 };
  let anchorRow = -1;
  let anchorCol = -1;
  for (let r = rect.minRow; r <= rect.maxRow; r++) {
    if (!hiddenRows.has(r)) {
      anchorRow = r;
      break;
    }
  }
  for (let c = rect.minCol; c <= rect.maxCol; c++) {
    if (!hiddenCols.has(c)) {
      anchorCol = c;
      break;
    }
  }
  if (anchorRow < 0 || anchorCol < 0 || row !== anchorRow || col !== anchorCol) return null;
  let colSpan = 0;
  for (let c = rect.minCol; c <= rect.maxCol; c++) {
    if (!hiddenCols.has(c)) colSpan += 1;
  }
  let rowSpan = 0;
  for (let r = rect.minRow; r <= rect.maxRow; r++) {
    if (!hiddenRows.has(r)) rowSpan += 1;
  }
  return { colSpan: Math.max(1, colSpan), rowSpan: Math.max(1, rowSpan) };
}

/** The sides of a cut's source that a cell of it lies on. */
export interface CutSides {
  top: boolean;
  left: boolean;
  bottom: boolean;
  right: boolean;
}

/**
 * The sides of a cut's source that a cell of it lies on. One outline runs around the source
 * and not around each of its cells, so a cell carries only the sides that face out. A hidden
 * row or column at the edge of the source is not drawn, and its side falls to the next one shown.
 */
export function cutSidesOf(
  cell: MergeRect,
  source: CellBounds,
  hiddenRows: ReadonlySet<number>,
  hiddenCols: ReadonlySet<number>
): CutSides {
  // Whether nothing between two lines is shown: then the side of the cell is the side of the source.
  const nothingShown = (from: number, to: number, hidden: ReadonlySet<number>) => {
    for (let line = from; line < to; line += 1) if (!hidden.has(line)) return false;
    return true;
  };
  return {
    top: nothingShown(source.minRow, cell.minRow, hiddenRows),
    left: nothingShown(source.minCol, cell.minCol, hiddenCols),
    bottom: nothingShown(cell.maxRow + 1, source.maxRow + 1, hiddenRows),
    right: nothingShown(cell.maxCol + 1, source.maxCol + 1, hiddenCols),
  };
}
