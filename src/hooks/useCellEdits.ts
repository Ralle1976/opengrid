import { useState } from 'react';
import { stepVisibleRow } from '../engine/autofilter';
import { cellIsLocked, ProtectedSheetError } from '../engine/protection';
import type { ValidationVerdict } from '../engine/validation';
import { type WorkbookEngine } from '../engine/workbookEngine';
import type { CellAddress, CellRange, SheetMeta } from '../types/grid';
import { clampToSheet, type WorkbookView } from './sessionRestore';
import type { Locale } from '../i18n/messages';

interface CellEditsOptions {
  engine: WorkbookEngine;
  /** The language formulas are shown in; the workbook keeps them canonical. */
  locale: Locale;
  /** The sheets and where the user is in them. */
  view: WorkbookView;
  /** The formula bar's text; while a cell is edited it shows the editor's text instead. */
  formulaBarValue: string;
  setFormulaBarValue: (text: string) => void;
  /** Shows the active cell's content in the formula bar. */
  syncFormulaBar: () => void;
  /** Shows why an operation was refused. */
  report: (error: unknown) => void;
  /** Checks typed input against cell validation rules before committing. */
  validateInput?: (row: number, col: number, raw: string) => ValidationVerdict;
  /** Called when validation rejects or warns on input. */
  onValidationNotice?: (verdict: Extract<ValidationVerdict, { ok: false }>) => void;
  /** Takes over the sheets an operation changed. */
  commit: (sheets: SheetMeta[]) => SheetMeta[];
  /** Notes that the workbook now differs from the saved one, and has it redrawn. */
  changed: () => void;
  /** Moves the cursor to a cell and makes it the selection. */
  select: (cell: CellAddress) => void;
  /** Writing into a cell of the cut's source breaks the standing cut. */
  breakCut: (range: CellRange) => void;
  /** A step taken back may change the cells a cut points at, so the cut goes with it. */
  clearCut: () => void;
}

/** Writing into cells: typed, pasted over, cleared, undone. */
export function useCellEdits(options: CellEditsOptions) {
  const { engine, view, formulaBarValue, locale } = options;
  const { activeSheetIndex, activeCell } = view;
  const [editingCell, setEditingCell] = useState<CellAddress | null>(null);
  const [editBuffer, setEditBuffer] = useState('');

  // Formulas are shown in the locale's spelling and stored canonically, so the
  // "did the user change anything" comparison runs in the display language.
  const shownRaw = (row: number, col: number) =>
    engine.getDisplayInput(activeSheetIndex, row, col, locale);

  const handleStartEdit = (addr: CellAddress, initialValue?: string) => {
    const raw =
      initialValue !== undefined
        ? initialValue
        : shownRaw(addr.row, addr.col);
    setEditingCell(addr);
    setEditBuffer(raw);
    options.setFormulaBarValue(raw);
  };

  const checkWriteGate = (row: number, col: number, raw: string): boolean => {
    const sheet = view.sheets[activeSheetIndex];
    if (cellIsLocked(sheet, row, col)) {
      options.report(new ProtectedSheetError());
      return false;
    }
    if (!options.validateInput) return true;
    const verdict = options.validateInput(row, col, raw);
    if (verdict.ok) return true;
    options.onValidationNotice?.(verdict);
    return (verdict.rule.errorStyle ?? 'stop') !== 'stop';
  };

  const handleCommitEdit = (moveDelta?: { dr: number; dc: number }) => {
    if (!editingCell) return;
    const committed = editingCell;
    let target = view.sheets[activeSheetIndex] ?? view.sheets[0];
    if (editBuffer !== shownRaw(committed.row, committed.col)) {
      if (!checkWriteGate(committed.row, committed.col, editBuffer)) return;
      // Writing into a cell of the source breaks a standing cut; a commit that writes
      // nothing leaves the cut as it stands.
      options.breakCut({ start: committed, end: committed });
      try {
        const grown = options.commit(
          engine.setCellInput(activeSheetIndex, committed.row, committed.col, editBuffer)
        );
        target = grown[activeSheetIndex];
      } catch (error) {
        // Refused, e.g. for a cell beyond the sheet limits: the typed text stays in the editor.
        options.report(error);
        return;
      }
    }
    setEditingCell(null);
    if (moveDelta && target) {
      const hidden = engine.filterHiddenRows(activeSheetIndex);
      // A row that goes hidden under the cursor hands the cursor up to the head row, the
      // way a spreadsheet does - the edit itself can be what turned the row away. Every
      // other move steps over the hidden rows without counting them.
      const row = hidden.has(committed.row)
        ? (engine.autoFilterOf(activeSheetIndex)?.minRow ?? committed.row)
        : moveDelta.dr === 0
          ? committed.row
          : stepVisibleRow(committed.row, moveDelta.dr, target.rows - 1, hidden);
      options.select(clampToSheet({ row, col: committed.col + moveDelta.dc }, target));
    } else {
      options.syncFormulaBar();
    }
  };

  const handleCancelEdit = () => {
    setEditingCell(null);
    options.syncFormulaBar();
  };

  const handleFormulaBarCommit = () => {
    if (formulaBarValue === shownRaw(activeCell.row, activeCell.col)) {
      return;
    }
    if (!checkWriteGate(activeCell.row, activeCell.col, formulaBarValue)) return;
    // Writing into the active cell of a cut's source breaks the cut; a commit that
    // writes nothing leaves the cut as it stands.
    options.breakCut({ start: activeCell, end: activeCell });
    try {
      options.commit(
        engine.setCellInput(activeSheetIndex, activeCell.row, activeCell.col, formulaBarValue)
      );
    } catch (error) {
      // The typed text stays in the formula bar.
      options.report(error);
    }
  };

  const handleClearRange = (range: CellRange) => {
    try {
      engine.clearRange(activeSheetIndex, range);
      // Clearing the source of a standing cut breaks the cut.
      options.breakCut(range);
      options.syncFormulaBar();
      options.changed();
    } catch (error) {
      options.report(error);
    }
  };

  const handleUndo = () => {
    if (!engine.canUndo()) return;
    try {
      engine.undo();
      // A step taken back may change the cells a cut points at, so the cut goes with it.
      options.clearCut();
      // The step that is taken back reaches the look of the sheet as well, so the
      // sheets are taken over, not only the cells.
      options.commit(engine.getSheets());
      options.syncFormulaBar();
    } catch (error) {
      options.report(error);
    }
  };

  const handleRedo = () => {
    if (!engine.canRedo()) return;
    try {
      engine.redo();
      options.clearCut();
      options.commit(engine.getSheets());
      options.syncFormulaBar();
    } catch (error) {
      options.report(error);
    }
  };

  /**
   * The function guide's example goes into the cell the user is on, unless a
   * cell is being edited; then it fills the editor.
   */
  const handleInsertFormula = (formula: string) => {
    if (editingCell) {
      setEditBuffer(formula);
      options.setFormulaBarValue(formula);
      return;
    }
    try {
      // Writing into the active cell of a cut's source breaks the cut.
      options.breakCut({ start: activeCell, end: activeCell });
      options.commit(engine.setCellInput(activeSheetIndex, activeCell.row, activeCell.col, formula));
      options.setFormulaBarValue(formula);
    } catch (error) {
      options.report(error);
    }
  };

  return {
    editingCell,
    editBuffer,
    setEditBuffer,
    /** Leaves the editor without writing, for when the view changes under it. */
    endEdit: () => setEditingCell(null),
    handleStartEdit,
    handleCommitEdit,
    handleCancelEdit,
    handleFormulaBarCommit,
    handleClearRange, handleUndo, handleRedo, handleInsertFormula,
  };
}
