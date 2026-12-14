import { coveringRect } from '../engine/merges';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { CellAddress, CellRange, SheetMeta } from '../types/grid';

interface MergeActionsOptions {
  engine: WorkbookEngine;
  sheets: SheetMeta[];
  activeSheetIndex: number;
  activeCell: CellAddress;
  selection: CellRange;
  /** Leaves the cell editor without writing, before the merge changes the cells. */
  endEdit: () => void;
  commit: (next: SheetMeta[]) => SheetMeta[];
  report: (error: unknown) => void;
}

/** Merging and splitting the selection; a click inside a merged block splits it again. */
export function useMergeActions(options: MergeActionsOptions) {
  const { engine, sheets, activeSheetIndex, activeCell, selection, endEdit, commit, report } =
    options;

  const handleMergeCells = () => {
    endEdit();
    try {
      commit(engine.mergeRange(activeSheetIndex, selection));
    } catch (error) {
      report(error);
    }
  };

  const handleUnmergeCells = () => {
    endEdit();
    try {
      commit(engine.unmergeRange(activeSheetIndex, selection));
    } catch (error) {
      report(error);
    }
  };

  const handleToggleMerge = () => {
    const activeSheet = sheets[activeSheetIndex];
    const inside = activeSheet
      ? coveringRect(activeSheet.merges, activeCell.row, activeCell.col)
      : undefined;
    if (inside) handleUnmergeCells();
    else handleMergeCells();
  };

  return { handleMergeCells, handleUnmergeCells, handleToggleMerge };
}
