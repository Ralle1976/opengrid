import { useMemo, useCallback } from 'react';

/** A block of merged cells, bounds inclusive; the cell at minRow/minCol is its anchor. */
export interface MergedBlock {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
}

export interface VirtualGridOptions {
  rowCount: number;
  colCount: number;
  rowHeights: number[];      // or default height
  colWidths: number[];       // or default width
  overscan?: number;         // default 5
  frozenRows?: number;
  frozenCols?: number;
  scrollTop: number;
  scrollLeft: number;
  clientHeight: number;
  clientWidth: number;
}

export interface VirtualGridResult {
  visibleRowRange: { start: number; end: number };
  visibleColRange: { start: number; end: number };
  rowOffset: number;      // pixel offset for first visible row
  colOffset: number;      // pixel offset for first visible col
  totalHeight: number;
  totalWidth: number;
  getRowTop: (row: number) => number;
  getColLeft: (col: number) => number;
  isRowFrozen: (row: number) => boolean;
  isColFrozen: (col: number) => boolean;
}

const DEFAULT_ROW_HEIGHT = 22;
const DEFAULT_COL_WIDTH = 100;
const DEFAULT_OVERSCAN = 5;

export function useVirtualGrid(options: VirtualGridOptions): VirtualGridResult {
  const {
    rowCount,
    colCount,
    rowHeights,
    colWidths,
    overscan = DEFAULT_OVERSCAN,
    frozenRows = 0,
    frozenCols = 0,
    scrollTop,
    scrollLeft,
    clientHeight,
    clientWidth,
  } = options;

  // Memoize prefix sums for O(1) position lookups
  const rowPrefix = useMemo(() => {
    const prefix = new Array(rowCount + 1).fill(0);
    for (let i = 0; i < rowCount; i++) {
      prefix[i + 1] = prefix[i] + (rowHeights[i] ?? DEFAULT_ROW_HEIGHT);
    }
    return prefix;
  }, [rowCount, rowHeights]);

  const colPrefix = useMemo(() => {
    const prefix = new Array(colCount + 1).fill(0);
    for (let i = 0; i < colCount; i++) {
      prefix[i + 1] = prefix[i] + (colWidths[i] ?? DEFAULT_COL_WIDTH);
    }
    return prefix;
  }, [colCount, colWidths]);

  const totalHeight = rowPrefix[rowCount];
  const totalWidth = colPrefix[colCount];

  // Binary search for first row at or below scrollTop
  const findFirstVisibleRow = useCallback((targetScroll: number): number => {
    let lo = frozenRows;
    let hi = rowCount;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (rowPrefix[mid] < targetScroll) lo = mid + 1;
      else hi = mid;
    }
    return Math.max(frozenRows, lo - 1); // one row before for overscan
  }, [frozenRows, rowCount, rowPrefix]);

  // Binary search for first col at or after scrollLeft
  const findFirstVisibleCol = useCallback((targetScroll: number): number => {
    let lo = frozenCols;
    let hi = colCount;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (colPrefix[mid] < targetScroll) lo = mid + 1;
      else hi = mid;
    }
    return Math.max(frozenCols, lo - 1);
  }, [frozenCols, colCount, colPrefix]);

  // Find last visible row
  const findLastVisibleRow = useCallback(
    (firstRow: number, viewportHeight: number): number => {
      const target = scrollTop + viewportHeight;
      let lo = firstRow;
      let hi = rowCount;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (rowPrefix[mid] <= target) lo = mid + 1;
        else hi = mid;
      }
      return Math.min(rowCount - 1, lo + overscan);
    },
    [rowCount, rowPrefix, scrollTop, overscan]
  );

  // Find last visible col
  const findLastVisibleCol = useCallback(
    (firstCol: number, viewportWidth: number): number => {
      const target = scrollLeft + viewportWidth;
      let lo = firstCol;
      let hi = colCount;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (colPrefix[mid] <= target) lo = mid + 1;
        else hi = mid;
      }
      return Math.min(colCount - 1, lo + overscan);
    },
    [colCount, colPrefix, scrollLeft, overscan]
  );

  // Compute visible ranges
  const firstVisibleRow = useMemo(
    () => findFirstVisibleRow(scrollTop),
    [findFirstVisibleRow, scrollTop]
  );

  const firstVisibleCol = useMemo(
    () => findFirstVisibleCol(scrollLeft),
    [findFirstVisibleCol, scrollLeft]
  );

  const lastVisibleRow = useMemo(
    () => findLastVisibleRow(firstVisibleRow, clientHeight),
    [findLastVisibleRow, firstVisibleRow, clientHeight]
  );

  const lastVisibleCol = useMemo(
    () => findLastVisibleCol(firstVisibleCol, clientWidth),
    [findLastVisibleCol, firstVisibleCol, clientWidth]
  );

  // Include frozen rows/cols in visible range; start keeps firstVisibleRow so large sheets only render the viewport window.
  const visibleRowRange = {
    start: firstVisibleRow,
    end: Math.max(lastVisibleRow, frozenRows - 1),
  };

  const visibleColRange = {
    start: firstVisibleCol,
    end: Math.max(lastVisibleCol, frozenCols - 1),
  };

  // Row/col offset for positioning
  const rowOffset = rowPrefix[firstVisibleRow];
  const colOffset = colPrefix[firstVisibleCol];

  // Position helpers
  const getRowTop = useCallback(
    (row: number) => rowPrefix[row],
    [rowPrefix]
  );

  const getColLeft = useCallback(
    (col: number) => colPrefix[col],
    [colPrefix]
  );

  const isRowFrozen = useCallback(
    (row: number) => row < frozenRows,
    [frozenRows]
  );

  const isColFrozen = useCallback(
    (col: number) => col < frozenCols,
    [frozenCols]
  );

  return {
    visibleRowRange,
    visibleColRange,
    rowOffset,
    colOffset,
    totalHeight,
    totalWidth,
    getRowTop,
    getColLeft,
    isRowFrozen,
    isColFrozen,
  };
}