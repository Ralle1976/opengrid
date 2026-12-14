import type { WorkbookEngine } from '../engine/workbookEngine';
import type { Messages } from '../i18n/messages';
import type { CellAddress, CellRange, SheetMeta } from '../types/grid';
import { useFillOps } from './useFillOps';
import { useMergeActions } from './useMergeActions';
import { useSheetCharts } from './useSheetCharts';
import { useSheetFeatures } from './useSheetFeatures';
import { useStructureOps } from './useStructureOps';

interface UseSheetToolsOptions {
  engine: WorkbookEngine;
  sheets: SheetMeta[];
  activeSheetIndex: number;
  activeCell: CellAddress;
  selection: CellRange;
  /** Read anew after every change: the tools look at what the sheet holds now. */
  version: number;
  /** Ends an edit without writing it. */
  endEdit: () => void;
  /** Takes over the sheets an operation changed, and notes that the workbook was changed. */
  commit: (sheets: SheetMeta[]) => SheetMeta[];
  /** Notes that the workbook now differs from the saved copy. */
  changed: () => void;
  /** Says why an operation was refused. */
  report: (error: unknown) => void;
  show: (text: string) => void;
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string;
  /** Moves the cursor to a cell. */
  select: (cell: CellAddress) => void;
  setActiveCell: (cell: CellAddress) => void;
  setSelection: (range: CellRange) => void;
  /** Shows the formula of a cell of the active sheet in the formula bar. */
  syncFormulaBar: (sheetIndex: number, cell: CellAddress) => void;
}

/**
 * What works on the cells of a sheet: rows and columns that come and go, charts, the
 * fill of a selection, merged cells and the filter.
 */
export function useSheetTools(options: UseSheetToolsOptions) {
  const { engine, sheets, activeSheetIndex, activeCell, selection, version } = options;
  const { endEdit, commit, changed, report, show, t, select } = options;

  const { runStructureOp, runStructureOpAt } = useStructureOps({
    engine,
    activeSheetIndex,
    activeCell,
    selection,
    endEdit,
    commit,
    report,
    setActiveCell: options.setActiveCell,
    setSelection: options.setSelection,
    syncFormulaBar: options.syncFormulaBar,
  });

  const { charts, chartData, handleAddChart, handleRemoveChart, handleUpdateChart } = useSheetCharts({
    engine,
    sheets,
    activeSheetIndex,
    selection,
    version,
    commit,
    show,
    t,
  });

  const { fillNow, handleFillDown, handleFillRight, handleFillFromHandle } = useFillOps({
    engine,
    activeSheetIndex,
    sheets,
    selection,
    endEdit,
    commit,
    changed,
    report,
  });

  const { handleMergeCells, handleUnmergeCells, handleToggleMerge } = useMergeActions({
    engine,
    sheets,
    activeSheetIndex,
    activeCell,
    selection,
    endEdit,
    commit,
    report,
  });

  const features = useSheetFeatures({
    engine,
    sheets,
    activeSheetIndex,
    activeCell,
    selection,
    version,
    commit,
    select,
    report,
    show,
    t,
  });

  return {
    runStructureOp,
    runStructureOpAt,
    charts,
    chartData,
    handleAddChart,
    handleRemoveChart,
    handleUpdateChart,
    fillNow,
    handleFillDown,
    handleFillRight,
    handleFillFromHandle,
    handleMergeCells,
    handleUnmergeCells,
    handleToggleMerge,
    features,
  };
}
