import type { TextDelimiter } from '../engine/dataTools';
import type { GoalSeekOutcome } from '../engine/goalSeek';
import type { CellAddress, CellStyle } from '../types/grid';
import { useDataToolsDialogs, type DataToolsDialogsActions, type DataToolsDialogsState } from './useDataToolsDialogs';
import { useSheetProtection, type SheetProtectionActions, type SheetProtectionState } from './useSheetProtection';
import type { ExtrasContext } from './useWorkbookExtras';

/** The tools that work over a range, and the lock of the sheet. */
export interface ProTools {
  /** One of the tool dialogs stands open and has the keyboard. */
  proToolsOpen: boolean;
  sheetProtected: boolean;
  /** Locks the open sheet, or opens the sheet protection dialog. */
  toggleSheetProtection: () => void;
  openRemoveDuplicates: () => void;
  openTextToColumns: () => void;
  openGoalSeek: () => void;
  openFormatDepth: () => void;
  dataToolsState: DataToolsDialogsState;
  dataToolsActions: DataToolsDialogsActions;
  protectionState: SheetProtectionState;
  protectionActions: SheetProtectionActions;
  runRemoveDuplicates: (columns: number[], hasHeader: boolean) => { removed: number; remaining: number };
  runTextToColumns: (delimiter: TextDelimiter, custom?: string) => number;
  runGoalSeek: (setCell: CellAddress, target: number, changingCell: CellAddress) => GoalSeekOutcome | null;
  applyFormatDepth: (patch: Partial<CellStyle>) => void;
}

export function useProTools(context: ExtrasContext): ProTools {
  const {
    engine,
    activeSheet,
    activeSheetIndex,
    activeCell,
    selection,
    commit,
    commitOpenEdit,
    confirm,
    report,
    syncFormulaBar,
    t,
  } = context;

  const [dataToolsState, dataToolsActions] = useDataToolsDialogs(activeSheet, selection);

  const [protectionState, protectionActions] = useSheetProtection(activeSheet, (protect) => {
    commit(engine.setSheetProtection(activeSheetIndex, protect ? { enabled: true } : undefined));
    const name = activeSheet?.name ?? '';
    confirm(
      t(protect ? 'protection.enabledNotice' : 'protection.disabledNotice', { name })
    );
  });

  const runRemoveDuplicates = (columns: number[], hasHeader: boolean) => {
    try {
      const removed = engine.tools.removeDuplicates(activeSheetIndex, selection, columns, hasHeader);
      if (removed > 0) {
        commit(engine.getSheets());
        syncFormulaBar(activeSheetIndex, activeCell);
        confirm(t('dataTools.removeDuplicates.done', { count: removed }));
      } else {
        confirm(t('dataTools.removeDuplicates.none'));
      }
      const rowsTotal =
        Math.abs(selection.end.row - selection.start.row) + 1 - (hasHeader ? 1 : 0);
      return { removed, remaining: Math.max(0, rowsTotal - removed) };
    } catch (error) {
      report(error);
      return { removed: 0, remaining: 0 };
    }
  };

  const runTextToColumns = (delimiter: TextDelimiter, custom?: string) => {
    try {
      const cols = engine.tools.textToColumns(activeSheetIndex, selection, delimiter, custom);
      if (cols > 0) {
        commit(engine.getSheets());
        syncFormulaBar(activeSheetIndex, activeCell);
        confirm(t('dataTools.textToColumns.done', { cols }));
      } else {
        confirm(t('dataTools.textToColumns.nothingToSplit'));
      }
      return cols;
    } catch (error) {
      report(error);
      return 0;
    }
  };

  const runGoalSeek = (setCell: CellAddress, target: number, changingCell: CellAddress) => {
    try {
      const outcome = engine.tools.goalSeek(activeSheetIndex, setCell, target, changingCell);
      if (outcome.ok) {
        commit(engine.getSheets());
        syncFormulaBar(activeSheetIndex, activeCell);
        confirm(
          t('dataTools.goalSeek.result', {
            value: outcome.value.toFixed(4),
            residual: Math.abs(outcome.residual).toFixed(6),
          })
        );
      }
      return outcome;
    } catch (error) {
      report(error);
      return null;
    }
  };

  const applyFormatDepth = (patch: Partial<CellStyle>) => {
    commit(engine.updateRangeStyle(activeSheetIndex, selection, patch));
    confirm(t('dataTools.formatDepth.applied'));
  };

  const openWithCommit = (fn: () => void) => {
    commitOpenEdit();
    fn();
  };

  return {
    proToolsOpen:
      dataToolsState.showRemoveDuplicates ||
      dataToolsState.showTextToColumns ||
      dataToolsState.showGoalSeek ||
      dataToolsState.showFormatDepth ||
      protectionState.dialogOpen,
    sheetProtected: protectionState.sheetProtected,
    toggleSheetProtection: () => openWithCommit(protectionActions.openProtectionDialog),
    openRemoveDuplicates: () => openWithCommit(dataToolsActions.openRemoveDuplicates),
    openTextToColumns: () => openWithCommit(dataToolsActions.openTextToColumns),
    openGoalSeek: () => openWithCommit(dataToolsActions.openGoalSeek),
    openFormatDepth: () => openWithCommit(dataToolsActions.openFormatDepth),
    dataToolsState,
    dataToolsActions,
    protectionState,
    protectionActions,
    runRemoveDuplicates,
    runTextToColumns,
    runGoalSeek,
    applyFormatDepth,
  };
}
