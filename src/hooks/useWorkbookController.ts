import { coveringRect } from '../engine/merges';
import { ProtectedSheetError } from '../engine/protection';
import type { Locale, Messages } from '../i18n/messages';
import { useCellClipboard } from './useCellClipboard';
import { useCellEdits } from './useCellEdits';
import { useFindReplace } from './useFindReplace';
import { useDefinedNames } from './useDefinedNames';
import { useSheetGeometry } from './useSheetGeometry';
import { useSheetTools } from './useSheetTools';
import { useSortDialog } from './useSortDialog';
import { useStyleActions } from './useStyleActions';
import { useWorkbookDocument } from './useWorkbookDocument';
import { useWorkbookState } from './useWorkbookState';
import { useWorkbookCommands } from './useWorkbookCommands';
import { usePasteSpecial } from './usePasteSpecial';
import { usePrintSetup } from './usePrintSetup';
import { useWorkbookPivots } from './useWorkbookPivots';
import { useWorkbookExtras } from './useWorkbookExtras';

interface UseWorkbookControllerOptions {
  onRequestImport?: () => void;
  /** The language formulas are shown in; cells keep the canonical spelling. */
  locale: Locale;
  /** Turns the engine's codes into the sentences the user reads. */
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string;
}

/**
 * The wiring of the workbench: every feature hook is raised here with the state it needs,
 * and the result is one flat door the interface reads. The state itself lives in
 * useWorkbookState, the sheet geometry in useSheetGeometry — this file only connects.
 */
export function useWorkbookController(options: UseWorkbookControllerOptions) {
  const { onRequestImport, locale, t } = options;
  const state = useWorkbookState(locale);
  const {
    engine,
    start,
    sessionStore,
    report: reportAny,
    show,
    confirm,
    docTitle,
    setDocTitle,
    sheets,
    setSheets,
    activeSheetIndex,
    setActiveSheetIndex,
    activeSheet,
    activeCell,
    setActiveCell,
    selection,
    setSelection,
    version,
    setVersion,
    changed,
    commit,
    selectCell,
    syncFormulaBar,
    getSnapshot,
    dismissNotice,
  } = state;
  // A locked sheet refuses in the words of the interface, whatever engine step ran into the lock.
  const report = (error: unknown) =>
    error instanceof ProtectedSheetError ? show(t('protection.blocked')) : reportAny(error);

  const clipboard = useCellClipboard({
    engine,
    view: { sheets, activeSheetIndex, selection, version },
    report,
    commit,
    selectRange: setSelection,
    syncFormulaBar: () => syncFormulaBar(activeSheetIndex, activeCell),
  });

  const { endEdit, ...cellEdits } = useCellEdits({
    engine,
    locale,
    view: { sheets, activeSheetIndex, activeCell, selection },
    formulaBarValue: state.formulaBarValue,
    setFormulaBarValue: state.setFormulaBarValue,
    syncFormulaBar: () => syncFormulaBar(activeSheetIndex, activeCell),
    report,
    commit,
    changed,
    select: selectCell,
    breakCut: clipboard.breakCut,
    clearCut: clipboard.clearCut,
  });

  const styleActions = useStyleActions({
    engine,
    activeSheetIndex,
    selection,
    activeStyle: state.activeStyle,
    commit,
  });

  const printSetup = usePrintSetup({
    engine,
    activeSheet,
    activeSheetIndex,
    commit,
    changed,
    commitOpenEdit: () => cellEdits.handleCommitEdit(),
  });

  const document = useWorkbookDocument({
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
    commitOpenEdit: () => cellEdits.handleCommitEdit(),
    commit,
    changed,
    getSnapshot,
    hasUserMutated: state.hasUserMutatedRef,
    keepLocalCopy: state.keepLocalCopy,
    setKeepLocalCopy: state.setKeepLocalCopy,
    forgetCopy: clipboard.forgetCopy,
    show,
    confirm,
    report,
    dismissNotice,
    openPrintDialog: printSetup.openPrintDialog,
    onExampleHasCharts: (hasCharts) => state.setShowChartPanel(hasCharts),
  });
  const {
    handleExportXlsx,
    handleExportOds,
    handleExportCsv,
    handleLoadSample,
    handleResetEmpty,
    handlePrint,
    handleAddSheet,
  } = document;

  const names = useDefinedNames({
    engine,
    sheets,
    activeSheetIndex,
    activeSheet,
    selection,
    version,
    setActiveSheetIndex,
    setActiveCell,
    setSelection,
    syncFormulaBar,
    commitOpenEdit: () => cellEdits.handleCommitEdit(),
    changed,
    show,
    confirm,
    select: state.handleSelect,
    t,
  });

  const { openFind, openReplace, ...findReplace } = useFindReplace({
    engine,
    activeSheetIndex,
    activeCell,
    version,
    select: selectCell,
    changed,
    refreshFormulaBar: (addr) => syncFormulaBar(activeSheetIndex, addr),
  });

  const sheetTools = useSheetTools({
    engine,
    sheets,
    activeSheetIndex,
    activeCell,
    selection,
    version,
    endEdit,
    commit,
    changed,
    report,
    show,
    t,
    select: selectCell,
    setActiveCell,
    setSelection,
    syncFormulaBar,
  });
  const {
    runStructureOp,
    runStructureOpAt,
    fillNow,
    handleFillDown,
    handleFillRight,
    handleMergeCells,
    handleUnmergeCells,
  } = sheetTools;

  const sort = useSortDialog({
    engine,
    sheets,
    activeSheetIndex,
    activeCell,
    selection,
    endEdit,
    commit,
    select: selectCell,
    show,
    confirm,
    refreshFormulaBar: (cell) => syncFormulaBar(activeSheetIndex, cell),
    breakCut: clipboard.breakCut,
    t,
  });

  const pasteSpecial = usePasteSpecial({
    apply: (request) => clipboard.handlePasteSpecial(request),
  });

  const geometry = useSheetGeometry({
    engine,
    activeSheetIndex,
    activeSheet,
    activeCell,
    commit,
  });

  const pivots = useWorkbookPivots({
    engine,
    sheets,
    activeSheetIndex,
    selection,
    t,
    commit,
    confirm,
    show,
    report,
    setActiveSheetIndex,
    pivotDialog: state.pivotDialog,
    setPivotDialog: state.setPivotDialog,
    closePivotDialog: state.closePivotDialog,
  });
  const {
    getPivotDisabled,
    getPivotRefreshDisabled,
    refreshPivot: refreshPivotSheet,
    handleCreatePivot,
  } = pivots;

  const extras = useWorkbookExtras({
    ...state, locale, t, select: state.selectCell,
    commitOpenEdit: () => cellEdits.handleCommitEdit(),
  });

  const commands = useWorkbookCommands({
    onRequestImport,
    suspended:
      sort.sortDialog !== null ||
      pasteSpecial.pasteSpecialOpen ||
      names.nameDialog !== null ||
      printSetup.printDialogOpen ||
      state.showExamples ||
      extras.dialogOpen ||
      extras.proToolsOpen ||
      (state.pivotDialog?.open ?? false),
    editing: cellEdits.editingCell !== null,
    setHelp: state.setShowHelp,
    setExamples: state.setShowExamples,
    setPalette: state.setShowCommandPalette,
    setCharts: state.setShowChartPanel,
    file: { handleExportXlsx, handleExportOds, handleExportCsv, handleLoadSample, handleResetEmpty, handlePrint },
    addSheet: handleAddSheet,
    findReplace: { openFind, openReplace },
    pasteSpecial,
    clipboard,
    sort,
    runStructureOp,
    setFreezeMode: geometry.handleSetFreezeMode,
    features: sheetTools.features,
    names,
    fill: { handleFillDown, handleFillRight },
    merge: { handleMergeCells, handleUnmergeCells },
    openPivotDialog: state.openPivotDialog,
    closePivotDialog: state.closePivotDialog,
    refreshPivot: refreshPivotSheet,
    activeSheetIndex,
    getPivotDisabled,
    getPivotRefreshDisabled,
  });

  return {
    ...state,
    ...clipboard,
    ...cellEdits,
    ...findReplace,
    ...styleActions,
    ...geometry,
    ...sheetTools.features,
    ...sort,
    ...document,
    ...printSetup,
    commands,
    ...extras,
    setDocTitle: (nextTitle: string) => {
      state.hasUserMutatedRef.current = true;
      setDocTitle(nextTitle);
    },
    pasteSpecialOpen: pasteSpecial.pasteSpecialOpen,
    openPasteSpecial: pasteSpecial.openPasteSpecial,
    closePasteSpecial: pasteSpecial.closePasteSpecial,
    applyPasteSpecial: pasteSpecial.applyPasteSpecial,
    ...sheetTools,
    handleFill: fillNow,
    ...names,
    handleToggleMerge: sheetTools.handleToggleMerge,
    mergeActive: activeSheet
      ? Boolean(coveringRect(activeSheet.merges, activeCell.row, activeCell.col))
      : false,
    handleInsertRow: (row: number) => runStructureOpAt('row', 'insert', row),
    handleDeleteRow: (row: number) => runStructureOpAt('row', 'delete', row),
    handleInsertColumn: (col: number) => runStructureOpAt('col', 'insert', col),
    handleDeleteColumn: (col: number) => runStructureOpAt('col', 'delete', col),
    handleCreatePivot,
    getPivotDisabled,
    getPivotRefreshDisabled,
    refreshPivot: refreshPivotSheet,
    t,
  };
}
