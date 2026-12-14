import { useMemo } from 'react';
import { formatRangeRef, normalizeRange } from '../engine/address';
import { readChartData } from '../engine/chartData';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { CellRange, SheetMeta } from '../types/grid';
import type { ChartKind, ChartPatch } from '../types/chart';
import type { Messages } from '../i18n/messages';

interface UseSheetChartsOptions {
  engine: WorkbookEngine;
  sheets: SheetMeta[];
  activeSheetIndex: number;
  /** The range a chart is added over. */
  selection: CellRange;
  /** Changes with every change of the workbook, so the numbers stay fresh. */
  version: number;
  /** Takes over the sheets a change touched. */
  commit: (sheets: SheetMeta[]) => SheetMeta[];
  /** Says why a chart was not added. */
  show: (message: string) => void;
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string;
}

/**
 * The charts of a sheet: they belong to the sheet, they read their numbers from it and
 * they are steps of the undo history like every other change.
 */
export function useSheetCharts(options: UseSheetChartsOptions) {
  const { engine, sheets, activeSheetIndex, selection, version, commit, show, t } = options;
  const activeSheet = sheets[activeSheetIndex] ?? sheets[0];
  const charts = activeSheet?.charts ?? [];

  const chartData = useMemo(
    () => charts.map((chart) => readChartData(engine, activeSheetIndex, chart)),
    [engine, activeSheetIndex, charts, version]
  );

  /** A chart of the given kind over the current selection. */
  const handleAddChart = (kind: ChartKind) => {
    const bounds = normalizeRange(selection);
    if (bounds.maxRow - bounds.minRow < 1 || bounds.maxCol - bounds.minCol < 1) {
      show(t('chart.needRange'));
      return;
    }
    commit(
      engine.addChart(activeSheetIndex, {
        kind,
        title: formatRangeRef(selection),
        minRow: bounds.minRow,
        maxRow: bounds.maxRow,
        minCol: bounds.minCol,
        maxCol: bounds.maxCol,
      })
    );
  };

  const handleRemoveChart = (id: string) => {
    commit(engine.removeChart(activeSheetIndex, id));
  };

  const handleUpdateChart = (id: string, patch: ChartPatch) => {
    commit(engine.updateChart(activeSheetIndex, id, patch));
  };

  return { charts, chartData, handleAddChart, handleRemoveChart, handleUpdateChart };
}
