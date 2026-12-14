import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { CellAddress } from '../types/grid';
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
  band: FrozenBand = NO_BAND
): void {
  const shownSheetRef = useRef(sheetId);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const table = tableRef.current;
    if (!viewport || !table) return;
    if (shownSheetRef.current !== sheetId) {
      shownSheetRef.current = sheetId;
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
    }
    const cell = table.rows[activeCell.row + 1]?.cells[activeCell.col + 1];
    const corner = table.rows[0]?.cells[0];
    if (!cell || !corner) return;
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
  ]);
}
