import type { MutableRefObject } from 'react';
import type { LocalSessionStore, WorkbookSnapshot } from '../core/sessionStore';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { Locale, Messages } from '../i18n/messages';
import type { CellAddress, CellRange, SheetMeta } from '../types/grid';
import { ORIGIN, type WorkbookStart, type WorkbookView } from './sessionRestore';
import { usePrivacyControls } from './usePrivacyControls';
import { useSheetList } from './useSheetList';
import { useWorkbookFileActions } from './useWorkbookFileActions';
import { useWorkbookRestore } from './useWorkbookRestore';

interface UseWorkbookDocumentOptions {
  engine: WorkbookEngine;
  locale: Locale;
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string;
  sessionStore: LocalSessionStore<WorkbookSnapshot>;
  start: WorkbookStart;
  /** The document as it is open: its title, its sheets, the sheet and the cells that are shown. */
  docTitle: string;
  setDocTitle: (title: string) => void;
  sheets: SheetMeta[];
  activeSheetIndex: number;
  activeSheet?: SheetMeta;
  activeCell: CellAddress;
  selection: CellRange;
  version: number;
  setSheets: (sheets: SheetMeta[]) => void;
  setActiveSheetIndex: (index: number) => void;
  setActiveCell: (cell: CellAddress) => void;
  setSelection: (range: CellRange) => void;
  /** Reads the interface anew after the sheets of another workbook were taken over. */
  setVersion: (update: (version: number) => number) => void;
  /** Shows the formula of a cell of a sheet in the formula bar. */
  syncFormulaBar: (sheetIndex: number, cell: CellAddress) => void;
  /** Ends an edit without writing it. */
  endEdit: () => void;
  /** Writes an edit that is still open; it belongs to the sheet it was made in. */
  commitOpenEdit: () => void;
  /** Takes over the sheets an operation changed, and notes that the workbook was changed. */
  commit: (sheets: SheetMeta[]) => SheetMeta[];
  /** Notes that the workbook now differs from the saved copy. */
  changed: () => void;
  /** What the workbook holds right now, as a snapshot. */
  getSnapshot: () => { title: string; workbook: WorkbookSnapshot };
  /** Whether the user has changed the workbook; their work is never read over. */
  hasUserMutated: MutableRefObject<boolean>;
  keepLocalCopy: boolean;
  setKeepLocalCopy: (on: boolean) => void;
  /** Forgets the copy the grid holds of the cells; it goes with a workbook that is wiped. */
  forgetCopy: () => void;
  show: (text: string) => void;
  confirm: (text: string) => void;
  report: (error: unknown) => void;
  /** Takes the notice of the start off the screen. */
  dismissNotice: () => void;
  /** Opens the form that sets the page before the sheet goes to the paper. */
  openPrintDialog: () => void;
  onExampleHasCharts?: (hasCharts: boolean) => void;
}

/**
 * The document that is open: its sheets, the sheet and the cells that are shown, the
 * file it is read from and written to, and the copy this browser keeps of it.
 */
export function useWorkbookDocument(options: UseWorkbookDocumentOptions) {
  const {
    engine,
    locale,
    t,
    sessionStore,
    start,
    docTitle,
    setDocTitle,
    sheets,
    activeSheetIndex,
    activeSheet,
    activeCell,
    selection,
    version,
    setSheets,
    setActiveSheetIndex,
    setActiveCell,
    setSelection,
    setVersion,
    syncFormulaBar,
    endEdit,
    commitOpenEdit,
    commit,
    changed,
    getSnapshot,
    hasUserMutated,
    keepLocalCopy,
    setKeepLocalCopy,
    forgetCopy,
    show,
    confirm,
    report,
    dismissNotice,
    openPrintDialog,
    onExampleHasCharts,
  } = options;

  const handleSelectSheet = (index: number) => {
    // An open edit belongs to the sheet it was made on, so it is written and not
    // thrown away when another sheet is opened.
    commitOpenEdit();
    setActiveSheetIndex(index);
    setActiveCell(ORIGIN);
    setSelection({ start: ORIGIN, end: ORIGIN });
    syncFormulaBar(index, ORIGIN);
  };

  const showView = (view: WorkbookView) => {
    setSheets(view.sheets);
    setActiveSheetIndex(view.activeSheetIndex);
    setActiveCell(view.activeCell);
    setSelection(view.selection);
    endEdit();
    syncFormulaBar(view.activeSheetIndex, view.activeCell);
    setVersion((v) => v + 1);
  };

  const { forgetSaved, afterPending, saveNow } = useWorkbookRestore({
    engine,
    sessionStore,
    start,
    hasUserMutated,
    getSnapshot,
    current: [docTitle, sheets, activeSheetIndex, activeCell, selection, version],
    showView,
    setTitle: setDocTitle,
    report,
    dismissNotice,
    showNotice: show,
    t,
  });

  const {
    handleImportFile,
    handleExportXlsx,
    handleExportOds,
    handleExportCsv,
    handlePrint,
    handleResetEmpty,
    handleLoadSample,
    handleLoadExample,
  } = useWorkbookFileActions({
    engine,
    locale,
    sheets,
    activeSheetIndex,
    activeSheet,
    docTitle,
    setDocTitle,
    showView,
    dismissNotice,
    showNotice: show,
    t,
    changed,
    report,
    forgetSaved,
    hasUserMutated,
    openPrintDialog,
    onExampleHasCharts,
    confirmNotice: confirm,
  });

  const { handleToggleKeepLocal, handleDeleteEverything } = usePrivacyControls({
    t,
    keepLocalCopy,
    setKeepLocalCopy,
    hasUserMutated,
    confirm,
    handleResetEmpty,
    forgetCopy,
    afterPending,
    saveNow,
  });

  const {
    handleAddSheet,
    handleRenameSheet,
    handleDeleteSheet,
    handleDuplicateSheet,
    handleMoveSheet,
  } = useSheetList({
    engine,
    sheets,
    activeSheetIndex,
    t,
    report,
    commit,
    selectSheet: handleSelectSheet,
    locale,
  });

  return {
    handleSelectSheet,
    handleAddSheet,
    handleRenameSheet,
    handleDeleteSheet,
    handleDuplicateSheet,
    handleMoveSheet,
    handleImportFile,
    handleExportXlsx,
    handleExportOds,
    handleExportCsv,
    handlePrint,
    handleResetEmpty,
    handleLoadSample,
    handleLoadExample,
    handleToggleKeepLocal,
    handleDeleteEverything,
  };
}
