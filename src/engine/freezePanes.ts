import type { CellAddress, SheetMeta } from '../types/grid';
import { colIndexToLabel } from './address';
import { DEFAULT_COL_WIDTH, HEADER_HEIGHT, ROW_HEADER_WIDTH, ROW_HEIGHT } from './gridDefaults';

export interface FreezeState {
  rows: number;
  cols: number;
}

export const NO_FREEZE: FreezeState = { rows: 0, cols: 0 };

/** What the toolbar offers; anything but a preset is reported as a band set by the selection. */
export type FreezeMode = 'none' | 'row' | 'col' | 'selection';

export function freezeModeOf(sheet: { frozenRows?: number; frozenCols?: number }): FreezeMode {
  const rows = sheet.frozenRows ?? 0;
  const cols = sheet.frozenCols ?? 0;
  if (rows === 0 && cols === 0) return 'none';
  if (rows === 1 && cols === 0) return 'row';
  if (rows === 0 && cols === 1) return 'col';
  return 'selection';
}

/**
 * Freeze counts that fit the sheet. A band never covers the whole grid, so at least one row
 * and one column stay scrollable, and a value that is not a whole number is treated as none.
 */
export function clampFreeze(
  rows: unknown,
  cols: unknown,
  sheet: { rows: number; cols: number }
): FreezeState {
  const limit = (value: unknown, size: number): number => {
    if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) return 0;
    return Math.min(value, Math.max(0, size - 1));
  };
  return { rows: limit(rows, sheet.rows), cols: limit(cols, sheet.cols) };
}

/** What "freeze up to the selection" pins: everything above and left of the active cell. */
export function freezeAtCell(addr: CellAddress): FreezeState {
  return { rows: Math.max(0, addr.row), cols: Math.max(0, addr.col) };
}

/** The width of a column as the grid lays it out. */
export function columnWidth(sheet: SheetMeta, col: number): number {
  return sheet.colWidths[col] ?? DEFAULT_COL_WIDTH;
}

/** The height of a row as the grid lays it out: the one the user gave it, or the default. */
export function rowHeight(sheet: SheetMeta, row: number): number {
  return sheet.rowHeights?.[row] ?? ROW_HEIGHT;
}

/**
 * Where a frozen column sticks, counted from the left edge of the viewport: the row-number
 * gutter plus every frozen column before it.
 */
export function frozenColumnLeft(sheet: SheetMeta, col: number): number {
  let left = ROW_HEADER_WIDTH;
  for (let c = 0; c < col; c++) left += columnWidth(sheet, c);
  return left;
}

/** Where a frozen row sticks, counted from the top edge of the viewport: the column header plus every row above it. */
export function frozenRowTop(sheet: SheetMeta, row: number): number {
  let top = HEADER_HEIGHT;
  for (let r = 0; r < row; r++) top += rowHeight(sheet, r);
  return top;
}

/** How much of the viewport the frozen band covers on each axis, which is what a reveal has to clear. */
export function frozenInsets(sheet: SheetMeta): { left: number; top: number } {
  const frozenCols = sheet.frozenCols ?? 0;
  const frozenRows = sheet.frozenRows ?? 0;
  return {
    left: frozenCols > 0 ? frozenColumnLeft(sheet, frozenCols) : ROW_HEADER_WIDTH,
    top: frozenRows > 0 ? frozenRowTop(sheet, frozenRows) : HEADER_HEIGHT,
  };
}

/**
 * The `<pane>` a spreadsheet writes for a frozen band, or null when nothing is frozen.
 * `topLeftCell` names the first cell that still scrolls, which is one past the band.
 */
export function xlsxPaneXml(freeze: FreezeState): string | null {
  const { rows, cols } = freeze;
  if (rows <= 0 && cols <= 0) return null;

  const topLeft = `${colIndexToLabel(cols)}${rows + 1}`;
  const activePane = rows > 0 && cols > 0 ? 'bottomRight' : rows > 0 ? 'bottomLeft' : 'topRight';
  const split = `${cols > 0 ? ` xSplit="${cols}"` : ''}${rows > 0 ? ` ySplit="${rows}"` : ''}`;
  return (
    `<pane${split} topLeftCell="${topLeft}" activePane="${activePane}" state="frozen"/>` +
    `<selection pane="${activePane}" activeCell="${topLeft}" sqref="${topLeft}"/>`
  );
}
