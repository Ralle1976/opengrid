import { colIndexToLabel } from '../engine/address';
import { autoFitColumnWidth } from '../engine/colAutoFit';
import { freezeAtCell, freezeModeOf, type FreezeMode } from '../engine/freezePanes';
import { autoFitRowHeight } from '../engine/rowAutoFit';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { CellAddress, SheetMeta } from '../types/grid';

interface UseSheetGeometryOptions {
  engine: WorkbookEngine;
  activeSheetIndex: number;
  activeSheet: SheetMeta | undefined;
  activeCell: CellAddress;
  commit: (next: SheetMeta[]) => SheetMeta[];
}

/**
 * The key a drag's steps share in the history. Two drags of the same row carry two keys,
 * so the second drag is a step of its own and one drag is one step to undo.
 */
function dragKey(kind: 'col' | 'row', index: number, gesture?: number): string | undefined {
  return gesture === undefined ? undefined : `${kind}:${index}:${gesture}`;
}

/**
 * The geometry of the sheet the user sees: where the frozen panes sit, how wide the
 * columns are and how tall the rows. All three live in the sheet's meta, and all three
 * are one step of the undo history.
 */
export function useSheetGeometry(options: UseSheetGeometryOptions) {
  const { engine, activeSheetIndex, activeSheet, activeCell, commit } = options;

  const handleSetFreezeMode = (mode: FreezeMode) => {
    const target =
      mode === 'row'
        ? { rows: 1, cols: 0 }
        : mode === 'col'
          ? { rows: 0, cols: 1 }
          : mode === 'selection'
            ? freezeAtCell(activeCell)
            : { rows: 0, cols: 0 };
    commit(engine.setFreezePanes(activeSheetIndex, target.rows, target.cols));
  };

  const handleAutoFitColumn = (col: number) =>
    commit(
      engine.setColumnWidth(
        activeSheetIndex,
        col,
        autoFitColumnWidth(engine.columnTextSamples(activeSheetIndex, col), colIndexToLabel(col))
      )
    );

  const handleResizeColumn = (col: number, width: number, gesture?: number) =>
    commit(engine.setColumnWidth(activeSheetIndex, col, width, dragKey('col', col, gesture)));

  const handleAutoFitRow = (row: number) =>
    commit(
      engine.setRowHeight(
        activeSheetIndex,
        row,
        autoFitRowHeight(engine.rowTextSamples(activeSheetIndex, row))
      )
    );

  const handleResizeRow = (row: number, height: number, gesture?: number) =>
    commit(engine.setRowHeight(activeSheetIndex, row, height, dragKey('row', row, gesture)));

  return {
    freezeMode: activeSheet ? freezeModeOf(activeSheet) : 'none',
    handleSetFreezeMode,
    handleAutoFitColumn,
    handleResizeColumn,
    handleAutoFitRow,
    handleResizeRow,
  };
}
