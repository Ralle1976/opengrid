import React from 'react';
import { hiddenRowsOf } from '../engine/autofilter';
import { hiddenRunsAfter, type HiddenRun } from '../engine/hidden';
import type { SheetMeta } from '../types/grid';
import type { WorkbookEngine } from '../engine/workbookEngine';

/**
 * The hidden rows and columns a grid renders from: the rows the filter hides are
 * worked out from the filter itself, so they cannot go stale when the sheet changes,
 * the rows hidden by hand come in on top of them, and every stretch of rows or columns
 * hidden by hand is keyed by the visible index it can hang a marker on. The markers
 * belong to the hiding by hand alone: a row the filter took out comes back through the
 * filter, and a marker that did nothing would be a lie.
 */
export function useHiddenIndices(
  engine: WorkbookEngine,
  sheet: SheetMeta,
  sheetIndex: number,
  version: number
): {
  filterHiddenRows: Set<number>;
  hiddenRows: Set<number>;
  hiddenCols: Set<number>;
  rowRunsBefore: Map<number, HiddenRun>;
  colRunsBefore: Map<number, HiddenRun>;
  rowRunsLeading: Map<number, HiddenRun>;
  colRunsLeading: Map<number, HiddenRun>;
} {
  const filterHiddenRows = React.useMemo(
    () => hiddenRowsOf(sheet.filter, (row, col) => engine.cellDisplay(sheetIndex, row, col)),
    [sheet.filter, engine, sheetIndex, version]
  );
  const manualRows = React.useMemo(() => new Set(sheet.hiddenRows ?? []), [sheet]);
  const hiddenRows = React.useMemo(() => {
    const set = new Set(filterHiddenRows);
    for (const row of manualRows) set.add(row);
    return set;
  }, [filterHiddenRows, manualRows]);
  const hiddenCols = React.useMemo(() => new Set(sheet.hiddenCols ?? []), [sheet]);
  const rowRunsBefore = React.useMemo(
    () => runsBefore(manualRows, sheet.rows),
    [manualRows, sheet.rows]
  );
  const colRunsBefore = React.useMemo(
    () => runsBefore(hiddenCols, sheet.cols),
    [hiddenCols, sheet.cols]
  );
  const rowRunsLeading = React.useMemo(
    () => runsLeading(manualRows, sheet.rows),
    [manualRows, sheet.rows]
  );
  const colRunsLeading = React.useMemo(
    () => runsLeading(hiddenCols, sheet.cols),
    [hiddenCols, sheet.cols]
  );
  return {
    filterHiddenRows,
    hiddenRows,
    hiddenCols,
    rowRunsBefore,
    colRunsBefore,
    rowRunsLeading,
    colRunsLeading,
  };
}

/** The hidden runs a visible index stands in front of, keyed by that index. */
function runsBefore(hidden: ReadonlySet<number>, size: number): Map<number, HiddenRun> {
  const map = new Map<number, HiddenRun>();
  for (const run of hiddenRunsAfter(hidden, size - 1)) {
    if (run.before >= 0) map.set(run.before, run);
  }
  return map;
}

/**
 * The run that begins at the first row or column, keyed by the visible index behind it:
 * no head stands in front of it, so the marker that brings it back hangs on the head
 * after it. A run that reaches the end of the sheet has no such head and no marker.
 */
function runsLeading(hidden: ReadonlySet<number>, size: number): Map<number, HiddenRun> {
  const map = new Map<number, HiddenRun>();
  for (const run of hiddenRunsAfter(hidden, size - 1)) {
    if (run.before < 0 && run.to + 1 <= size - 1) map.set(run.to + 1, run);
  }
  return map;
}
