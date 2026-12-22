import type { Dispatch, SetStateAction } from 'react';
import type { FreezeMode } from '../engine/freezePanes';
import { useCommandShortcuts } from './useCommandShortcuts';
import type { useCellClipboard } from './useCellClipboard';
import type { useDefinedNames } from './useDefinedNames';
import type { useFillOps } from './useFillOps';
import type { useFindReplace } from './useFindReplace';
import type { useMergeActions } from './useMergeActions';
import type { usePasteSpecial } from './usePasteSpecial';
import type { useSheetFeatures } from './useSheetFeatures';
import type { useSheetList } from './useSheetList';
import type { useSortDialog } from './useSortDialog';
import type { useStructureOps } from './useStructureOps';
import type { useWorkbookFileActions } from './useWorkbookFileActions';

type Panel = Dispatch<SetStateAction<boolean>>;

/** What the commands of the palette and of the keyboard reach. The controller wires it; this hook names which action runs for which command. */
export interface WorkbookCommandSources {
  onRequestImport?: () => void;
  /** The commands wait while a dialog has the keyboard. */
  suspended: boolean;
  /** A cell is being typed: a command that takes the sheet from under the edit waits for it. */
  editing: boolean;
  setHelp: Panel;
  setExamples: Panel;
  setPalette: Panel;
  setRename: Panel;
  setCharts: Panel;
  file: Pick<
    ReturnType<typeof useWorkbookFileActions>,
    'handleExportXlsx' | 'handleExportOds' | 'handleExportCsv' | 'handleLoadSample' | 'handleResetEmpty' | 'handlePrint'
  >;
  addSheet: ReturnType<typeof useSheetList>['handleAddSheet'];
  findReplace: Pick<ReturnType<typeof useFindReplace>, 'openFind' | 'openWorkbookFind' | 'openReplace'>;
  pasteSpecial: ReturnType<typeof usePasteSpecial>;
  clipboard: Pick<
    ReturnType<typeof useCellClipboard>,
    'handleCopy' | 'handleCut' | 'handlePasteFromClipboard'
  >;
  sort: ReturnType<typeof useSortDialog>;
  runStructureOp: ReturnType<typeof useStructureOps>['runStructureOp'];
  setFreezeMode: (mode: FreezeMode) => void;
  features: ReturnType<typeof useSheetFeatures>;
  names: Pick<ReturnType<typeof useDefinedNames>, 'openDefineName' | 'openNameManager'>;
  fill: Pick<ReturnType<typeof useFillOps>, 'handleFillDown' | 'handleFillRight'>;
  merge: Pick<ReturnType<typeof useMergeActions>, 'handleMergeCells' | 'handleUnmergeCells'>;
  // Pivot actions
  openPivotDialog: () => void;
  closePivotDialog: () => void;
  refreshPivot: (sheetIndex: number) => void;
  /** The sheet the commands act on, so a refresh reaches the pivot the user looks at. */
  activeSheetIndex: number;
  getPivotDisabled: () => boolean;
  getPivotRefreshDisabled: () => boolean;
  proActions: {
    openValidation: () => void;
    editComment: () => void;
    openCommentsDrawer: () => void;
    openHyperlink: () => void;
    openHyperlinkTarget: () => void;
    removeDuplicates: () => void;
    textToColumns: () => void;
    goalSeek: () => void;
    openFormatDepth: () => void;
    toggleSheetProtection: () => void;
  };
  formulaAudit?: {
    toggleAuditPanel: () => void;
    tracePrecedents: () => void;
    traceDependents: () => void;
    clearTrace: () => void;
  };
}

/** The commands of the palette and of the keyboard, bound to the workbook they act on. */
export function useWorkbookCommands(sources: WorkbookCommandSources) {
  const { editing, suspended, setHelp, setExamples, setPalette, setRename, setCharts } = sources;

  // The editor owns the keyboard while a cell is being typed: a chord that hides the row
  // under the edit would take the cell out of view under the text.
  const whenNotEditing = (action: () => void) => () => {
    if (!editing) action();
  };

  return useCommandShortcuts(
    {
      toggleCommandPalette: () => {
        setHelp(false);
        setPalette((prev) => !prev);
      },
      importFile: () => sources.onRequestImport?.(),
      exportXlsx: sources.file.handleExportXlsx,
      exportOds: sources.file.handleExportOds,
      exportCsv: sources.file.handleExportCsv,
      loadSample: sources.file.handleLoadSample,
      openExamples: () => {
        setHelp(false);
        setPalette(false);
        setExamples(true);
      },
      newBlank: sources.file.handleResetEmpty,
      renameWorkbook: () => setRename(true),
      print: sources.file.handlePrint,
      openFind: sources.findReplace.openFind,
      openWorkbookFind: sources.findReplace.openWorkbookFind,
      openReplace: sources.findReplace.openReplace,
      copy: whenNotEditing(sources.clipboard.handleCopy),
      cut: whenNotEditing(sources.clipboard.handleCut),
      paste: whenNotEditing(sources.clipboard.handlePasteFromClipboard),
      openPasteSpecial: sources.pasteSpecial.openPasteSpecial,
      addSheet: sources.addSheet,
      openSortDialog: () => sources.sort.openSortDialog(),
      sortAscending: () => sources.sort.handleSort('asc'),
      sortDescending: () => sources.sort.handleSort('desc'),
      insertRows: () => sources.runStructureOp('row', 'insert'),
      deleteRows: () => sources.runStructureOp('row', 'delete'),
      insertColumns: () => sources.runStructureOp('col', 'insert'),
      deleteColumns: () => sources.runStructureOp('col', 'delete'),
      toggleChart: () => setCharts((prev) => !prev),
      freezeFirstRow: () => sources.setFreezeMode('row'),
      freezeFirstColumn: () => sources.setFreezeMode('col'),
      freezeToSelection: () => sources.setFreezeMode('selection'),
      unfreezePanes: () => sources.setFreezeMode('none'),
      toggleAutoFilter: sources.features.handleToggleAutoFilter,
      openConditionalFormatting: () => sources.features.setShowRulePanel(true),
      defineName: sources.names.openDefineName,
      openNameManager: sources.names.openNameManager,
      hideSelectionRows: whenNotEditing(sources.features.handleHideSelectionRows),
      unhideSelectionRows: whenNotEditing(sources.features.handleUnhideSelectionRows),
      hideSelectionCols: whenNotEditing(sources.features.handleHideSelectionCols),
      unhideSelectionCols: whenNotEditing(sources.features.handleUnhideSelectionCols),
      unhideAllRows: whenNotEditing(sources.features.handleUnhideAllRows),
      unhideAllCols: whenNotEditing(sources.features.handleUnhideAllCols),
      fillDown: sources.fill.handleFillDown,
      fillRight: sources.fill.handleFillRight,
      mergeCells: sources.merge.handleMergeCells,
      unmergeCells: sources.merge.handleUnmergeCells,
      toggleHelp: () => {
        setPalette(false);
        setHelp((prev) => !prev);
      },
      // Pivot commands
      openPivotDialog: () => {
        if (!editing) sources.openPivotDialog();
      },
      closePivotDialog: sources.closePivotDialog,
      refreshPivot: (sheetIndex: number) => sources.refreshPivot(sheetIndex),
      activeSheetIndex: sources.activeSheetIndex,
      getPivotDisabled: sources.getPivotDisabled,
      getPivotRefreshDisabled: sources.getPivotRefreshDisabled,
      openValidation: whenNotEditing(sources.proActions.openValidation),
      editComment: whenNotEditing(sources.proActions.editComment),
      openCommentsDrawer: whenNotEditing(sources.proActions.openCommentsDrawer),
      openHyperlink: whenNotEditing(sources.proActions.openHyperlink),
      openHyperlinkTarget: whenNotEditing(sources.proActions.openHyperlinkTarget),
      removeDuplicates: whenNotEditing(sources.proActions.removeDuplicates),
      textToColumns: whenNotEditing(sources.proActions.textToColumns),
      goalSeek: whenNotEditing(sources.proActions.goalSeek),
      openFormatDepth: whenNotEditing(sources.proActions.openFormatDepth),
      toggleSheetProtection: whenNotEditing(sources.proActions.toggleSheetProtection),
      toggleFormulaAudit: sources.formulaAudit
        ? whenNotEditing(sources.formulaAudit.toggleAuditPanel)
        : undefined,
      tracePrecedents: sources.formulaAudit
        ? whenNotEditing(sources.formulaAudit.tracePrecedents)
        : undefined,
      traceDependents: sources.formulaAudit
        ? whenNotEditing(sources.formulaAudit.traceDependents)
        : undefined,
      clearFormulaAudit: sources.formulaAudit
        ? whenNotEditing(sources.formulaAudit.clearTrace)
        : undefined,
    },
    suspended
  );
}
