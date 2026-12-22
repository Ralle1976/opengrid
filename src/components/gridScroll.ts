import { useLayoutEffect, useRef, type RefObject } from 'react';
import { HEADER_HEIGHT } from '../engine/gridDefaults';
import { rowHeight } from '../engine/freezePanes';
import type { CellAddress, SheetMeta } from '../types/grid';
import type { RowWindow } from './spreadsheetGridProps';
import type { FrozenBand } from './useFrozenBand';

const NO_BAND: FrozenBand = { rows: 0, cols: 0, width: 0, height: 0 };

export interface ScrollBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** How far a scroll container has to move so `cell` lies fully inside `view`; nothing moves when it already does. */
export function revealDelta(
  cell: ScrollBox,
  view: ScrollBox,
  sticky: { left: number; top: number }
): { dx: number; dy: number } {
  let dx = 0;
  let dy = 0;
  if (cell.left < view.left + sticky.left) dx = cell.left - view.left - sticky.left;
  else if (cell.right > view.right) dx = cell.right - view.right;
  if (cell.top < view.top + sticky.top) dy = cell.top - view.top - sticky.top;
  else if (cell.bottom > view.bottom) dy = cell.bottom - view.bottom;
  return { dx, dy };
}

function scrollCellIntoView(
  viewport: HTMLDivElement,
  table: HTMLTableElement,
  cell: HTMLTableCellElement,
  corner: HTMLTableCellElement,
  activeCell: CellAddress,
  band: FrozenBand
): void {
  const origin = viewport.getBoundingClientRect();
  const { dx, dy } = revealDelta(
    cell.getBoundingClientRect(),
    {
      left: origin.left,
      top: origin.top,
      right: origin.left + viewport.clientWidth,
      bottom: origin.top + viewport.clientHeight,
    },
    {
      left: corner.offsetWidth + band.width,
      top: (table.tHead?.offsetHeight ?? 0) + band.height,
    }
  );
  // A cell inside the frozen band is pinned on screen already; scrolling to reveal it would
  // drag the sheet out from under the band.
  viewport.scrollLeft += activeCell.col < band.cols ? 0 : dx;
  viewport.scrollTop += activeCell.row < band.rows ? 0 : dy;
}

/**
 * Keeps the active cell inside the grid viewport whenever the cursor or the sheet changes,
 * clear of the sticky header row, the row-number gutter and the frozen band; another sheet
 * opens at its corner.
 */
export function useRevealActiveCell(
  viewportRef: RefObject<HTMLDivElement | null>,
  tableRef: RefObject<HTMLTableElement | null>,
  sheetId: string,
  activeCell: CellAddress,
  band: FrozenBand = NO_BAND,
  sheet?: SheetMeta,
  hiddenRows?: ReadonlySet<number>,
  rowWindow?: RowWindow,
  onRevealScroll?: (vp: HTMLDivElement) => void
): void {
  const shownSheetRef = useRef(sheetId);
  const pendingRevealRef = useRef(false);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const table = tableRef.current;
    if (!viewport || !table) return;
    if (shownSheetRef.current !== sheetId) {
      shownSheetRef.current = sheetId;
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
    }
    const cell = table.querySelector<HTMLTableCellElement>(
      `td[data-row="${activeCell.row}"][data-col="${activeCell.col}"]`
    );
    const corner = table.rows[0]?.cells[0];
    if (!cell || !corner) {
      // When virtualization hides the target row outside the rendered window, scroll the
      // viewport into range first so the window mounts the row cleanly.
      if (sheet && activeCell.row >= band.rows) {
        let top = 0;
        for (let r = 0; r < activeCell.row; r += 1) {
          if (!hiddenRows?.has(r)) top += rowHeight(sheet, r);
        }
        const h = hiddenRows?.has(activeCell.row) ? 0 : rowHeight(sheet, activeCell.row);
        const headerH = table.tHead?.offsetHeight ?? HEADER_HEIGHT;
        const viewH = Math.max(200, viewport.clientHeight);
        const prevTop = viewport.scrollTop;
        if (top < prevTop + band.height) {
          viewport.scrollTop = Math.max(0, top - band.height);
        } else if (top + h > prevTop + viewH - headerH) {
          viewport.scrollTop = Math.max(0, top + h - viewH + headerH);
        }
        if (viewport.scrollTop !== prevTop) {
          pendingRevealRef.current = true;
          onRevealScroll?.(viewport);
        }
      }
      return;
    }
    pendingRevealRef.current = false;
    scrollCellIntoView(viewport, table, cell, corner, activeCell, band);
  }, [
    viewportRef,
    tableRef,
    sheetId,
    activeCell.row,
    activeCell.col,
    band.rows,
    band.cols,
    band.width,
    band.height,
    sheet,
    hiddenRows,
  ]);

  // Complete horizontal/fine reveal once the virtual window mounts the target row.
  useLayoutEffect(() => {
    if (!pendingRevealRef.current) return;
    const viewport = viewportRef.current;
    const table = tableRef.current;
    if (!viewport || !table) return;
    const cell = table.querySelector<HTMLTableCellElement>(
      `td[data-row="${activeCell.row}"][data-col="${activeCell.col}"]`
    );
    const corner = table.rows[0]?.cells[0];
    if (!cell || !corner) return;
    pendingRevealRef.current = false;
    scrollCellIntoView(viewport, table, cell, corner, activeCell, band);
  }, [
    rowWindow?.first,
    rowWindow?.last,
    viewportRef,
    tableRef,
    activeCell.row,
    activeCell.col,
    band.rows,
    band.cols,
    band.width,
    band.height,
  ]);
}
