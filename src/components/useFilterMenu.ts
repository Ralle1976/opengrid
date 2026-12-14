import { useEffect, useRef, useState } from 'react';
import {
  allowedValuesOf,
  criteriaOf,
  columnValuesOf,
  distinctValuesOf,
} from '../engine/autofilter';
import type { WorkbookEngine } from '../engine/workbookEngine';
import type { ColumnFilterCriteria, SheetMeta } from '../types/grid';

export interface FilterMenuState {
  col: number;
  anchor: { left: number; top: number; bottom: number };
  openedScroll: { left: number; top: number };
}

interface UseFilterMenuOptions {
  engine: WorkbookEngine;
  sheet: SheetMeta;
  sheetIndex: number;
  onFilterValuesChange: (col: number, values: string[] | undefined) => void;
  onFilterCriteriaChange: (col: number, criteria: ColumnFilterCriteria | undefined) => void;
}

/**
 * The list of the values of one column, opened by the filter button of its head cell.
 * It hangs at a fixed place in the window, so it closes when the grid scrolls, when
 * the window changes its size and when a click happens outside of it.
 */
export function useFilterMenu(options: UseFilterMenuOptions) {
  const { engine, sheet, sheetIndex } = options;
  const [filterMenu, setFilterMenu] = useState<FilterMenuState | null>(null);
  const lastReportedScrollRef = useRef({ left: 0, top: 0 });
  // Scrolling a far column button into view shifts the scroll before the click fires,
  // while the browser dispatches the matching scroll event on the next frame.
  const ignorePendingScrollRef = useRef(false);

  useEffect(() => {
    if (!filterMenu) return;
    const close = () => setFilterMenu(null);
    window.addEventListener('resize', close);
    return () => window.removeEventListener('resize', close);
  }, [filterMenu]);

  const openFilterMenu = (
    col: number,
    anchor: DOMRect,
    scroll: { left: number; top: number }
  ) => {
    if (!sheet.filter) return;
    // Scrolling a far column button into view shifts the scroll before the click fires,
    // while the browser dispatches the matching scroll event on the next frame.
    ignorePendingScrollRef.current =
      scroll.left !== lastReportedScrollRef.current.left ||
      scroll.top !== lastReportedScrollRef.current.top;
    setFilterMenu({
      col,
      anchor: { left: anchor.left, top: anchor.top, bottom: anchor.bottom },
      openedScroll: scroll,
    });
  };

  /** The list closes when the grid scrolls away from the place it hangs at. */
  const handleScroll = (scrollLeft: number, scrollTop: number) => {
    lastReportedScrollRef.current = { left: scrollLeft, top: scrollTop };
    if (!filterMenu) return;
    if (
      ignorePendingScrollRef.current &&
      scrollLeft === filterMenu.openedScroll.left &&
      scrollTop === filterMenu.openedScroll.top
    ) {
      ignorePendingScrollRef.current = false;
      return;
    }
    ignorePendingScrollRef.current = false;
    setFilterMenu(null);
  };

  /** The values the column offers, read while the list is open, so they follow the sheet. */
  const valuesOf = (col: number): string[] => {
    const filter = sheet.filter;
    if (!filter) return [];
    return distinctValuesOf(
      columnValuesOf(filter, col, (row, c) => engine.cellDisplay(sheetIndex, row, c))
    );
  };

  return {
    filterMenu,
    openFilterMenu,
    handleScroll,
    closeFilterMenu: () => setFilterMenu(null),
    allowedValuesOf: (col: number) => allowedValuesOf(sheet.filter, col),
    criteriaOf: (col: number) => criteriaOf(sheet.filter, col),
    valuesOf,
  };
}
