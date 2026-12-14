import { normalizeRange } from '../engine/address';
import { stepVisibleRow } from '../engine/autofilter';
import { hiddenBeside, type HiddenRun } from '../engine/hidden';
import { hiddenAroundSpan } from '../engine/hiddenSpan';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { CellAddress, CellRange, SheetMeta } from '../types/grid';
import type { Messages } from '../i18n/messages';
import { clampToSheet } from './sessionRestore';

interface UseManualHiddenOptions {
  engine: WorkbookEngine;
  activeSheetIndex: number;
  activeCell: CellAddress;
  selection: CellRange;
  /** Takes over the sheets a change touched. */
  commit: (next: SheetMeta[]) => SheetMeta[];
  /** Moves the cursor to a cell and makes it the selection. */
  select: (cell: CellAddress) => void;
  /** Shows why an operation was refused. */
  report: (error: unknown) => void;
  /** Shows a sentence that is no refusal of the engine. */
  show: (text: string) => void;
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string;
}

/**
 * The rows and columns taken out of view by hand, apart from the ones the filter hides.
 * The menu of a head works on that head and its neighbours; the chords work on the
 * selection, which is a span, and say so when the span touches nothing hidden.
 */
export function useManualHidden(options: UseManualHiddenOptions) {
  const { engine, activeSheetIndex, activeCell, selection, commit, select, report, show, t } =
    options;

  /** The indices from-to, the way a hide hands its span to the engine. */
  const indices = (from: number, to: number): number[] =>
    Array.from({ length: to - from + 1 }, (_, index) => from + index);

  /** Moves the cursor off a row that just went hidden: up to the last shown one, or down when none stands above. */
  const moveCursorOffHiddenRows = (next: SheetMeta[]) => {
    const hidden = engine.effectiveHiddenRows(activeSheetIndex);
    if (!hidden.has(activeCell.row)) return;
    const target = next[activeSheetIndex];
    if (!target) return;
    const above = stepVisibleRow(activeCell.row, -1, target.rows - 1, hidden);
    const row = hidden.has(above)
      ? stepVisibleRow(activeCell.row, 1, target.rows - 1, hidden)
      : above;
    select(clampToSheet({ row, col: activeCell.col }, target));
  };

  /** The same for a column: left to the last shown one, or right when none stands before it. */
  const moveCursorOffHiddenCols = (next: SheetMeta[]) => {
    const hidden = new Set(engine.hiddenCols(activeSheetIndex));
    if (!hidden.has(activeCell.col)) return;
    const target = next[activeSheetIndex];
    if (!target) return;
    const before = stepVisibleRow(activeCell.col, -1, target.cols - 1, hidden);
    const col = hidden.has(before)
      ? stepVisibleRow(activeCell.col, 1, target.cols - 1, hidden)
      : before;
    select(clampToSheet({ row: activeCell.row, col }, target));
  };

  /** Hides the rows from-to by hand; the engine refuses to hide the last visible one. */
  const handleHideRows = (from: number, to: number) => {
    try {
      const next = commit(engine.setRowsHidden(activeSheetIndex, indices(from, to), true));
      moveCursorOffHiddenRows(next);
    } catch (error) {
      report(error);
    }
  };

  /**
   * Shows rows hidden by hand again: the run of a marker, the runs beside the head the
   * menu was opened over, or every hidden row of the sheet when none stands beside it.
   */
  const handleUnhideRows = (target?: { run?: HiddenRun; beside?: number }) => {
    try {
      const all = engine.hiddenRows(activeSheetIndex);
      const rows = target?.run
        ? indices(target.run.from, target.run.to)
        : target?.beside === undefined
          ? all
          : hiddenBeside(all, target.beside);
      const wanted = rows.length > 0 ? rows : all;
      if (wanted.length > 0) commit(engine.setRowsHidden(activeSheetIndex, wanted, false));
    } catch (error) {
      report(error);
    }
  };

  /** Hides the columns from-to by hand; the engine refuses to hide the last visible one. */
  const handleHideCols = (from: number, to: number) => {
    try {
      const next = commit(engine.setColsHidden(activeSheetIndex, indices(from, to), true));
      moveCursorOffHiddenCols(next);
    } catch (error) {
      report(error);
    }
  };

  /** The same for the columns. */
  const handleUnhideCols = (target?: { run?: HiddenRun; beside?: number }) => {
    try {
      const all = engine.hiddenCols(activeSheetIndex);
      const cols = target?.run
        ? indices(target.run.from, target.run.to)
        : target?.beside === undefined
          ? all
          : hiddenBeside(all, target.beside);
      const wanted = cols.length > 0 ? cols : all;
      if (wanted.length > 0) commit(engine.setColsHidden(activeSheetIndex, wanted, false));
    } catch (error) {
      report(error);
    }
  };

  /** The chord's hide: the rows the selection covers, the way the menu does over its head. */
  const handleHideSelectionRows = () => {
    const norm = normalizeRange(selection);
    handleHideRows(norm.minRow, norm.maxRow);
  };

  /** The chord's hide for the columns. */
  const handleHideSelectionCols = () => {
    const norm = normalizeRange(selection);
    handleHideCols(norm.minCol, norm.maxCol);
  };

  /** The chord's unhide: the hidden rows the selection touches, and a sentence when it touches none. */
  const handleUnhideSelectionRows = () => {
    try {
      const norm = normalizeRange(selection);
      const wanted = hiddenAroundSpan(
        engine.hiddenRows(activeSheetIndex),
        norm.minRow,
        norm.maxRow
      );
      if (wanted.length === 0) {
        show(t('hidden.noneBesideRows'));
        return;
      }
      commit(engine.setRowsHidden(activeSheetIndex, wanted, false));
    } catch (error) {
      report(error);
    }
  };

  /** The same for the columns. */
  const handleUnhideSelectionCols = () => {
    try {
      const norm = normalizeRange(selection);
      const wanted = hiddenAroundSpan(
        engine.hiddenCols(activeSheetIndex),
        norm.minCol,
        norm.maxCol
      );
      if (wanted.length === 0) {
        show(t('hidden.noneBesideCols'));
        return;
      }
      commit(engine.setColsHidden(activeSheetIndex, wanted, false));
    } catch (error) {
      report(error);
    }
  };

  /** Every row hidden by hand comes back, wherever it stands. */
  const handleUnhideAllRows = () => {
    try {
      const all = engine.hiddenRows(activeSheetIndex);
      if (all.length === 0) {
        show(t('hidden.noneRows'));
        return;
      }
      commit(engine.setRowsHidden(activeSheetIndex, all, false));
    } catch (error) {
      report(error);
    }
  };

  /** The same for the columns. */
  const handleUnhideAllCols = () => {
    try {
      const all = engine.hiddenCols(activeSheetIndex);
      if (all.length === 0) {
        show(t('hidden.noneCols'));
        return;
      }
      commit(engine.setColsHidden(activeSheetIndex, all, false));
    } catch (error) {
      report(error);
    }
  };

  return {
    handleHideRows,
    handleUnhideRows,
    handleHideCols,
    handleUnhideCols,
    handleHideSelectionRows,
    handleHideSelectionCols,
    handleUnhideSelectionRows,
    handleUnhideSelectionCols,
    handleUnhideAllRows,
    handleUnhideAllCols,
  };
}
