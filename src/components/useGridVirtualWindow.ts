import { useEffect, useMemo, useState, type RefObject } from 'react';
import { DEFAULT_COL_WIDTH, ROW_HEIGHT } from '../engine/gridDefaults';
import { rowHeight } from '../engine/freezePanes';
import type { SheetMeta } from '../types/grid';
import type { RowWindow } from './spreadsheetGridProps';
import { useVirtualGrid } from './useVirtualGrid';

/**
 * Threshold above which row windowing engages. Small sheets render every row
 * directly; large sheets (hundreds to 10,000 rows) render only the visible
 * viewport plus overscan rows while keeping spacers for scroll height.
 */
const VIRTUALIZE_THRESHOLD = 80;
const FALLBACK_VIEWPORT_HEIGHT = 720;

export function useGridVirtualWindow(
  viewportRef: RefObject<HTMLDivElement | null>,
  sheet: SheetMeta
): { rowWindow: RowWindow | undefined; onScroll: (vp: HTMLDivElement) => void } {
  const [scrollTop, setScrollTop] = useState(0);
  const [clientHeight, setClientHeight] = useState(FALLBACK_VIEWPORT_HEIGHT);

  const active = sheet.rows > VIRTUALIZE_THRESHOLD;

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || !active) return;
    const measure = () => {
      setClientHeight(vp.clientHeight > 0 ? vp.clientHeight : FALLBACK_VIEWPORT_HEIGHT);
      setScrollTop(vp.scrollTop);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(vp);
      return () => ro.disconnect();
    }
    return undefined;
  }, [viewportRef, active, sheet.id]);

  const rowHeights = useMemo(
    () => (active ? Array.from({ length: sheet.rows }, (_, r) => rowHeight(sheet, r)) : [ROW_HEIGHT]),
    [active, sheet]
  );

  const colWidths = useMemo(
    () =>
      active
        ? Array.from({ length: sheet.cols }, (_, c) => sheet.colWidths[c] ?? DEFAULT_COL_WIDTH)
        : [DEFAULT_COL_WIDTH],
    [active, sheet.cols, sheet.colWidths]
  );

  const virtual = useVirtualGrid({
    rowCount: active ? sheet.rows : 1,
    colCount: active ? sheet.cols : 1,
    rowHeights,
    colWidths,
    overscan: 8,
    frozenRows: sheet.frozenRows ?? 0,
    frozenCols: sheet.frozenCols ?? 0,
    scrollTop,
    scrollLeft: 0,
    clientHeight,
    clientWidth: 1024,
  });

  return {
    rowWindow: active
      ? { first: virtual.visibleRowRange.start, last: virtual.visibleRowRange.end }
      : undefined,
    onScroll: (vp) => {
      if (active) setScrollTop(vp.scrollTop);
    },
  };
}
