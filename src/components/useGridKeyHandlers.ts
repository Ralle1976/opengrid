import type React from 'react';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { SheetMeta } from '../types/grid';
import { handleGridViewportKeyDown } from './gridKeyboard';
import type { GridCellExtras } from './gridExtras';
import type { SpreadsheetGridProps } from './spreadsheetGridProps';

type GridActions = Pick<
  SpreadsheetGridProps,
  | 'onSelect'
  | 'onStartEdit'
  | 'onClearRange'
  | 'onCopy'
  | 'onCut'
  | 'onPaste'
  | 'onUndo'
  | 'onRedo'
  | 'onFillDown'
  | 'onFillRight'
  | 'onDismissNotice'
  | 'onCancelCut'
>;

interface GridKeyHandlersOptions extends GridActions {
  engine: WorkbookEngine;
  sheet: SheetMeta;
  sheetIndex: number;
  activeCell: SpreadsheetGridProps['activeCell'];
  selection: SpreadsheetGridProps['selection'];
  editingCell: SpreadsheetGridProps['editingCell'];
  hiddenRows: ReadonlySet<number>;
  hiddenCols: ReadonlySet<number>;
  cells?: GridCellExtras;
}

/** The keys and the clipboard events of the grid's viewport, bound to what the grid shows now. */
export function useGridKeyHandlers(options: GridKeyHandlersOptions) {
  const { engine, sheet, sheetIndex, activeCell, selection, editingCell, hiddenRows, hiddenCols, cells } = options;
  // What the workbook stores (skipping hidden rows), so style-only cells read as empty.
  const cellFilled = (row: number, col: number) =>
    !hiddenRows.has(row) && engine.getRawInput(sheetIndex, row, col) !== '';
  return {
    onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) =>
      handleGridViewportKeyDown(event, {
        sheet,
        activeCell,
        selection,
        editingCell,
        hiddenRows,
        hiddenCols,
        cellFilled,
        onSelect: options.onSelect,
        onStartEdit: options.onStartEdit,
        onClearRange: options.onClearRange,
        onCopy: options.onCopy,
        onCut: options.onCut,
        onPaste: options.onPaste,
        onUndo: options.onUndo,
        onRedo: options.onRedo,
        onFillDown: options.onFillDown,
        onFillRight: options.onFillRight,
        onDismissNotice: options.onDismissNotice,
        onCancelCut: options.onCancelCut,
        cells,
      }),
    // An edit that is open has the keys and the clipboard of its own field.
    onCopy: (event: React.ClipboardEvent<HTMLDivElement>) => {
      if (editingCell) return;
      event.preventDefault();
      event.clipboardData.setData('text/plain', options.onCopy());
    },
    onCut: (event: React.ClipboardEvent<HTMLDivElement>) => {
      if (editingCell) return;
      event.preventDefault();
      event.clipboardData.setData('text/plain', options.onCut());
    },
    onPaste: (event: React.ClipboardEvent<HTMLDivElement>) => {
      if (editingCell) return;
      event.preventDefault();
      options.onPaste(event.clipboardData.getData('text/plain'));
    },
  };
}
