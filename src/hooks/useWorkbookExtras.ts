import type { Locale, Messages } from '../i18n/messages';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { CellAddress, CellRange, SheetMeta } from '../types/grid';
import { useCellExtras } from './useCellExtras';
import { useFormulaAudit } from './useFormulaAudit';
import { useProTools } from './useProTools';

export type ExtrasTranslate = (
  key: keyof Messages,
  vars?: Record<string, string | number>
) => string;

/** What the features of the cells and the tools of the sheet read from the workbench, and how they answer. */
export interface ExtrasContext {
  engine: WorkbookEngine;
  sheets: SheetMeta[];
  activeSheet: SheetMeta | undefined;
  activeSheetIndex: number;
  activeCell: CellAddress;
  selection: CellRange;
  /** Counts the changes; what a hook derives from the engine follows it. */
  version: number;
  locale: Locale;
  t: ExtrasTranslate;
  /** Takes over the sheets an operation changed, and notes the change. */
  commit: (next: SheetMeta[]) => SheetMeta[];
  /** Notes a change and has the sheet redrawn. */
  changed: () => void;
  /** Writes an open edit into its cell before a dialog or a tool reads the sheet. */
  commitOpenEdit: () => void;
  /** Says why something was refused. */
  show: (text: string) => void;
  /** Says what was done. */
  confirm: (text: string) => void;
  report: (error: unknown) => void;
  /** Moves the cursor to a cell and makes it the selection. */
  select: (cell: CellAddress) => void;
  /** Opens another sheet; a link that points into the sheet lands there. */
  setActiveSheetIndex: (index: number) => void;
  syncFormulaBar: (sheetIdx: number, addr: CellAddress) => void;
}

/** The features of the cells, formula audit, and the tools of the sheet, raised on the same view of the workbook. */
export function useWorkbookExtras(context: ExtrasContext) {
  const cell = useCellExtras(context);
  const pro = useProTools(context);
  const audit = useFormulaAudit({
    engine: context.engine,
    activeSheetIndex: context.activeSheetIndex,
    activeCell: context.activeCell,
    version: context.version,
    locale: context.locale,
    select: context.select,
    setActiveSheetIndex: context.setActiveSheetIndex,
    syncFormulaBar: context.syncFormulaBar,
    commitOpenEdit: context.commitOpenEdit,
  });
  return {
    ...cell,
    ...pro,
    auditOpen: audit.auditOpen,
    traceMode: audit.traceMode,
    activeTrace: audit.activeTrace,
    selectedAuditCell: audit.selectedCell,
    workbookErrors: audit.workbookErrors,
    auditErrorCount: audit.errorCount,
    toggleAuditPanel: audit.toggleAuditPanel,
    openAuditPanel: audit.openAuditPanel,
    closeAuditPanel: audit.closeAuditPanel,
    tracePrecedents: audit.tracePrecedents,
    traceDependents: audit.traceDependents,
    traceBoth: audit.traceBoth,
    clearTrace: audit.clearTrace,
    jumpToAuditCell: audit.jumpToAuditCell,
    cellExtras: {
      ...cell.cellExtras,
      openFormatDepth: pro.openFormatDepth,
      auditRoleAt: audit.auditRoleAt,
    },
  };
}
