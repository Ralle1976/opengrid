import { normalizeRange } from '../engine/address';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { CellRange, SheetMeta } from '../types/grid';

interface UseFillOpsArgs {
  engine: WorkbookEngine;
  activeSheetIndex: number;
  sheets: SheetMeta[];
  selection: CellRange;
  endEdit: () => void;
  commit: (next: SheetMeta[]) => SheetMeta[];
  changed: () => void;
  report: (problem: unknown) => void;
}

/**
 * Excel's fill shortcuts and the fill handle: a single cell borrows its neighbour,
 * a band extends its top row or left column over the rest of the band, and the
 * handle's double click fills down as far as the neighbour column holds data.
 */
export function useFillOps({
  engine,
  activeSheetIndex,
  sheets,
  selection,
  endEdit,
  commit,
  changed,
  report,
}: UseFillOpsArgs) {
  const fillNow = (source: CellRange, target: CellRange) => {
    try {
      commit(engine.fillRange(activeSheetIndex, source, target));
      changed();
    } catch (error) {
      report(error);
    }
  };

  // Excel's Ctrl+D: a single cell borrows the cell above it; a multi-row band
  // extends its top row over the rest of the band.
  const handleFillDown = () => {
    endEdit();
    const s = normalizeRange(selection);
    if (s.minRow === s.maxRow) {
      if (s.minRow === 0) return;
      fillNow(
        { start: { row: s.minRow - 1, col: s.minCol }, end: { row: s.minRow - 1, col: s.maxCol } },
        { start: { row: s.minRow, col: s.minCol }, end: { row: s.maxRow, col: s.maxCol } }
      );
      return;
    }
    fillNow(
      { start: { row: s.minRow, col: s.minCol }, end: { row: s.minRow, col: s.maxCol } },
      { start: { row: s.minRow + 1, col: s.minCol }, end: { row: s.maxRow, col: s.maxCol } }
    );
  };

  // Excel's Ctrl+R: the left column of the band extends over the rest; a single
  // cell borrows its left neighbour.
  const handleFillRight = () => {
    endEdit();
    const s = normalizeRange(selection);
    if (s.minCol === s.maxCol) {
      if (s.minCol === 0) return;
      fillNow(
        { start: { row: s.minRow, col: s.minCol - 1 }, end: { row: s.maxRow, col: s.minCol - 1 } },
        { start: { row: s.minRow, col: s.minCol }, end: { row: s.maxRow, col: s.maxCol } }
      );
      return;
    }
    fillNow(
      { start: { row: s.minRow, col: s.minCol }, end: { row: s.maxRow, col: s.minCol } },
      { start: { row: s.minRow, col: s.minCol + 1 }, end: { row: s.maxRow, col: s.maxCol } }
    );
  };

  // The handle's double click fills down as far as the neighbour column holds
  // data: the column left of the selection, or else the one to its right.
  const handleFillFromHandle = () => {
    endEdit();
    const s = normalizeRange(selection);
    const sheet = sheets[activeSheetIndex];
    if (!sheet) return;
    const extentOf = (col: number) => engine.columnExtent(activeSheetIndex, col);
    let endRow = -1;
    if (s.minCol - 1 >= 0 && extentOf(s.minCol - 1) - 1 > s.maxRow) {
      endRow = extentOf(s.minCol - 1) - 1;
    } else if (s.maxCol + 1 < sheet.cols && extentOf(s.maxCol + 1) - 1 > s.maxRow) {
      endRow = extentOf(s.maxCol + 1) - 1;
    }
    if (endRow < 0) return;
    fillNow(
      { start: { row: s.minRow, col: s.minCol }, end: { row: s.maxRow, col: s.maxCol } },
      { start: { row: s.maxRow + 1, col: s.minCol }, end: { row: endRow, col: s.maxCol } }
    );
  };

  return { fillNow, handleFillDown, handleFillRight, handleFillFromHandle };
}
