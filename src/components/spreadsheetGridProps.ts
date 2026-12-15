import type { RefObject } from 'react';
import type { HiddenRun } from '../engine/hidden';
import type { SortDirection } from '../engine/sort';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { CellAddress, CellRange, ColumnFilterCriteria, SheetMeta } from '../types/grid';
import type { GridCellExtras } from './gridExtras';

/** What the grid is given: the sheet it shows, where the cursor is, and what the user can do with it. */
export interface SpreadsheetGridProps {
  engine: WorkbookEngine;
  sheet: SheetMeta;
  sheetIndex: number;
  version: number;
  /** The viewport from outside, so that another part of the workbench can give the grid the focus. */
  viewportRef?: RefObject<HTMLDivElement | null>;
  activeCell: CellAddress;
  selection: CellRange;
  editingCell: CellAddress | null;
  editBuffer: string;
  findMatches?: CellAddress[];
  currentMatchIndex?: number;
  onSelect: (active: CellAddress, range: CellRange) => void;
  onStartEdit: (addr: CellAddress, initialValue?: string) => void;
  onChangeEditBuffer: (val: string) => void;
  onCommitEdit: (moveDelta?: { dr: number; dc: number }) => void;
  onCancelEdit: () => void;
  onClearRange: (range: CellRange) => void;
  /** The drag of a column's handle; `gesture` names the drag, so one drag is one undo step. */
  onResizeColumn: (col: number, width: number, gesture?: number) => void;
  onAutoFitColumn: (col: number) => void;
  /** The drag of a row's handle; `gesture` names the drag, so one drag is one undo step. */
  onResizeRow: (row: number, height: number, gesture?: number) => void;
  /** A double click on a row's handle fits the row to its content. */
  onAutoFitRow: (row: number) => void;
  onCopy: (range?: CellRange) => string;
  onCut: (range?: CellRange) => string;
  onPaste: (text?: string, target?: CellRange) => void;
  /** Pastes what the system holds now; for a paste that does not come from the keyboard of the grid. */
  onPasteFromSystem: (target?: CellRange) => void;
  /** Opens the paste special; without a copy of the grid there is nothing to choose from. */
  onOpenPasteSpecial: () => void;
  /** Whether the grid holds a copy of its own. */
  canPasteSpecial: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** The drag from the handle extends the selection into `target`; the grid computes the preview. */
  onFill: (source: CellRange, target: CellRange) => void;
  /** The handle's double click fills the selection down as far as its neighbour column holds data. */
  onFillDoubleClick: () => void;
  onFillDown: () => void;
  onFillRight: () => void;
  /** Narrows one column of the filter to the values that pass it. */
  onFilterValuesChange: (col: number, values: string[] | undefined) => void;
  onFilterCriteriaChange: (col: number, criteria: ColumnFilterCriteria | undefined) => void;
  /** Inserts a row above the given one. */
  onInsertRow: (row: number) => void;
  /** Deletes the given row. */
  onDeleteRow: (row: number) => void;
  /** Inserts a column to the left of the given one. */
  onInsertColumn: (col: number) => void;
  /** Deletes the given column. */
  onDeleteColumn: (col: number) => void;
  /** Hides the rows from the first to the last, as one step of the undo history. */
  onHideRows: (from: number, to: number) => void;
  /** Shows rows hidden by hand again: the run of a marker, the runs beside a head, or every one of the sheet. */
  onUnhideRows: (target?: { run?: HiddenRun; beside?: number }) => void;
  /** Hides the columns from the first to the last, as one step of the undo history. */
  onHideCols: (from: number, to: number) => void;
  /** Shows columns hidden by hand again: the run of a marker, the runs beside a head, or every one of the sheet. */
  onUnhideCols: (target?: { run?: HiddenRun; beside?: number }) => void;
  /** Opens the sort dialog on the cell its menu was opened for. */
  onSort: (row: number, col: number) => void;
  /** Sorts the range of the filter by one of its columns. */
  onSortFilter: (direction: SortDirection, col: number) => void;
  /** Takes a standing message off the screen; Escape in the grid calls it. */
  onDismissNotice: () => void;
  /** The source of a cut that waits for its paste, shown with the marching outline. */
  cutSource?: CellRange | null;
  /** Breaks the standing cut without moving it; Escape in the grid calls it. */
  onCancelCut?: () => void;
  /** Opens the sort dialog on the range of the filter, with that column in the first line. */
  onOpenSortDialog: (col: number) => void;
  /** Whether to draw cell gridlines (true by default). */
  showGridlines?: boolean;
  /** The notes, links and lists of the cells, and what the keys and the menu do with them. */
  cells?: GridCellExtras;
}

/** The rows the body draws when the viewport shows a window of the sheet; without it, the body draws every row. */
export interface RowWindow {
  first: number;
  last: number;
}
