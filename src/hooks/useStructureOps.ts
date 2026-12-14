import { normalizeRange } from '../engine/address';
import { remapAddress, type StructureAxis, type StructureOp } from '../engine/structure';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { CellAddress, CellRange, SheetMeta } from '../types/grid';
import { clampToSheet } from './sessionRestore';

interface UseStructureOpsOptions {
  engine: WorkbookEngine;
  activeSheetIndex: number;
  activeCell: CellAddress;
  selection: CellRange;
  /** Leaves the editor without writing, for when the view changes under it. */
  endEdit: () => void;
  /** Takes over the sheets a change touched. */
  commit: (sheets: SheetMeta[]) => SheetMeta[];
  /** Shows why an operation was refused. */
  report: (error: unknown) => void;
  /** Moves the cursor and the selection. */
  setActiveCell: (cell: CellAddress) => void;
  setSelection: (range: CellRange) => void;
  /** Shows the active cell's content in the formula bar. */
  syncFormulaBar: (sheetIndex: number, cell: CellAddress) => void;
}

/**
 * Rows and columns are inserted and deleted. The cells move with them, the formulas
 * around them are rewritten, and the cursor follows the rows it stood in.
 */
export function useStructureOps(options: UseStructureOpsOptions) {
  const {
    engine,
    activeSheetIndex,
    activeCell,
    selection,
    endEdit,
    commit,
    report,
    setActiveCell,
    setSelection,
    syncFormulaBar,
  } = options;

  /** A row or a column is inserted or deleted at a given place, not at the selection. */
  const runStructureOpAt = (axis: StructureAxis, op: StructureOp, at: number, count = 1) => {
    endEdit();
    try {
      const next = commit(
        op === 'insert'
          ? axis === 'row'
            ? engine.insertRows(activeSheetIndex, at, count)
            : engine.insertColumns(activeSheetIndex, at, count)
          : axis === 'row'
            ? engine.deleteRows(activeSheetIndex, at, count)
            : engine.deleteColumns(activeSheetIndex, at, count)
      );
      // The cursor follows the rows and columns: an address inside a deleted span lands at its start.
      const target = next[activeSheetIndex] ?? next[0];
      const nextActive = clampToSheet(
        remapAddress(activeCell, axis, at, count, op),
        target
      );
      const nextSelection = {
        start: clampToSheet(remapAddress(selection.start, axis, at, count, op), target),
        end: clampToSheet(remapAddress(selection.end, axis, at, count, op), target),
      };
      setActiveCell(nextActive);
      setSelection(nextSelection);
      syncFormulaBar(activeSheetIndex, nextActive);
    } catch (error) {
      report(error);
    }
  };

  /** The change works on the rows and columns the selection covers. */
  const runStructureOp = (axis: StructureAxis, op: StructureOp) => {
    const norm = normalizeRange(selection);
    const at = axis === 'row' ? norm.minRow : norm.minCol;
    const count =
      axis === 'row' ? norm.maxRow - norm.minRow + 1 : norm.maxCol - norm.minCol + 1;
    runStructureOpAt(axis, op, at, count);
  };

  return { runStructureOp, runStructureOpAt };
}
