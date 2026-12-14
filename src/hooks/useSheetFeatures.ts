import { useMemo, useState } from 'react';
import { normalizeRange } from '../engine/address';
import { currentRegionOf, filterOver } from '../engine/autofilter';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type {
  CellAddress,
  CellRange,
  ColumnFilterCriteria,
  ConditionalFormatRule,
  SheetMeta,
} from '../types/grid';
import type { Messages } from '../i18n/messages';
import { clampToSheet } from './sessionRestore';
import { useManualHidden } from './useManualHidden';

interface UseSheetFeaturesOptions {
  engine: WorkbookEngine;
  sheets: SheetMeta[];
  activeSheetIndex: number;
  activeCell: CellAddress;
  selection: CellRange;
  /** Counts the changes of the workbook, so a figure taken from the engine is read again. */
  version: number;
  commit: (next: SheetMeta[]) => SheetMeta[];
  /** Moves the cursor to a cell and makes it the selection. */
  select: (cell: CellAddress) => void;
  report: (error: unknown) => void;
  /** Shows a sentence that is no refusal of the engine. */
  show: (text: string) => void;
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string;
}

/**
 * The sheet features that narrow and paint a table: the auto-filter that narrows it to the
 * values of a column, and the conditional formatting that paints cells by their value.
 * Both live in the sheet's meta, and every change of them is one step of the undo history.
 */
export function useSheetFeatures(options: UseSheetFeaturesOptions) {
  const {
    engine,
    sheets,
    activeSheetIndex,
    activeCell,
    selection,
    version,
    commit,
    report,
    show,
    t,
  } = options;
  const [showRulePanel, setShowRulePanel] = useState(false);

  const sheet = sheets[activeSheetIndex];
  const filter = sheet?.filter;
  const rules = sheet?.conditionalFormats ?? [];

  const handleToggleAutoFilter = () => {
    try {
      if (filter) {
        commit(engine.clearAutoFilter(activeSheetIndex));
        return;
      }
      const norm = normalizeRange(selection);
      // A selection names the block; a single cell names the block around it.
      const region =
        norm.maxRow > norm.minRow || norm.maxCol > norm.minCol
          ? norm
          : currentRegionOf(
              (row, col) => engine.cellDisplay(activeSheetIndex, row, col),
              activeCell.row,
              activeCell.col,
              (sheet?.rows ?? 1) - 1,
              (sheet?.cols ?? 1) - 1
            );
      if (!filterOver(region)) {
        report(t('filter.noRange'));
        return;
      }
      commit(engine.setAutoFilter(activeSheetIndex, region));
    } catch (error) {
      report(error);
    }
  };

  const handleFilterValuesChange = (col: number, values: string[] | undefined) => {
    const next = commit(engine.setColumnFilterValues(activeSheetIndex, col, values));
    // The cursor does not stay on a row that just went hidden: it moves up to the head row.
    if (filter && engine.filterHiddenRows(activeSheetIndex).has(activeCell.row)) {
      const target = next[activeSheetIndex];
      if (target) options.select(clampToSheet({ row: filter.minRow, col: activeCell.col }, target));
    }
  };

  const handleFilterCriteriaChange = (col: number, criteria: ColumnFilterCriteria | undefined) => {
    const next = commit(engine.setColumnFilterCriteria(activeSheetIndex, col, criteria));
    // The cursor does not stay on a row that just went hidden: it moves up to the head row.
    if (filter && engine.filterHiddenRows(activeSheetIndex).has(activeCell.row)) {
      const target = next[activeSheetIndex];
      if (target) options.select(clampToSheet({ row: filter.minRow, col: activeCell.col }, target));
    }
  };

  const manualHidden = useManualHidden({
    engine,
    activeSheetIndex,
    activeCell,
    selection,
    commit,
    select: options.select,
    report,
    show,
    t,
  });

  // The status bar tells how much of the table the filter still shows. The version is what
  // changes when a cell is written, and the hidden rows follow the cells.
  const hiddenCount = useMemo(
    () => (filter ? engine.filterHiddenRows(activeSheetIndex).size : 0),
    [engine, activeSheetIndex, filter, version]
  );
  const rowsInTable = filter ? filter.maxRow - filter.minRow : 0;
  const filterNote =
    filter && hiddenCount > 0
      ? t('filter.showing', { shown: rowsInTable - hiddenCount, total: rowsInTable })
      : undefined;

  const handleAddConditionalRule = (rule: ConditionalFormatRule) => {
    commit(engine.addConditionalRule(activeSheetIndex, rule));
  };

  const handleRemoveConditionalRule = (id: string) => {
    commit(engine.removeConditionalRule(activeSheetIndex, id));
  };

  const handleUpdateConditionalRule = (rule: ConditionalFormatRule) => {
    commit(engine.updateConditionalRule(activeSheetIndex, rule));
  };

  const handleMoveConditionalRule = (id: string, direction: 'up' | 'down') => {
    commit(engine.moveConditionalRule(activeSheetIndex, id, direction));
  };

  return {
    filterActive: filter !== undefined,
    filter,
    /** "{shown} of {total} rows shown" while the filter hides rows; undefined otherwise. */
    filterNote,
    conditionalRules: rules,
    showRulePanel,
    setShowRulePanel,
    handleToggleAutoFilter,
    handleFilterValuesChange,
    handleFilterCriteriaChange,
    ...manualHidden,
    handleAddConditionalRule,
    handleRemoveConditionalRule,
    handleUpdateConditionalRule,
    handleMoveConditionalRule,
  };
}
