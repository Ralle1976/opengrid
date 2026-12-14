// What a reader kept as text, gathered for a notice: how many cells it is, where they stand,
// and what each of them would have made another program do.

import { colIndexToLabel } from '../address';
import { sheetPrefix } from '../sheetNames';
import type { FormulaRisk } from './formulaSafety';
import type { UnsafeCell } from '../../types/grid';

/** The cells of one sheet that travel as text, under the name the file gives the sheet. */
export interface UnsafeSheetCells {
  sheet: string;
  cells: UnsafeCell[];
}

/** How many cells a notice names: a list of every cell of a long sheet says nothing anymore. */
export const CELLS_IN_NOTICE = 5;

/** The cells a reader kept as text, each sheet's under its name; a sheet with none is left out. */
export function keptSheetsOf(sheets: { name: string; unsafeCells?: UnsafeCell[] }[]): UnsafeSheetCells[] {
  return sheets.flatMap((sheet) =>
    sheet.unsafeCells?.length ? [{ sheet: sheet.name, cells: sheet.unsafeCells }] : []
  );
}

export function countKept(groups: UnsafeSheetCells[]): number {
  return groups.reduce((sum, group) => sum + group.cells.length, 0);
}

/** The risks among the cells, each once, in the order of the first cell that carries them. */
export function risksIn(groups: UnsafeSheetCells[]): FormulaRisk[] {
  return [...new Set(groups.flatMap((group) => group.cells.map((cell) => cell.risk)))];
}

/** The cells of one risk, each sheet's under its name. */
export function sheetsOfRisk(groups: UnsafeSheetCells[], risk: FormulaRisk): UnsafeSheetCells[] {
  return groups.flatMap((group) => {
    const cells = group.cells.filter((cell) => cell.risk === risk);
    return cells.length > 0 ? [{ sheet: group.sheet, cells }] : [];
  });
}

/**
 * Where the cells of a notice stand — `Data!B2, Data!C7` — the first ones of the first sheets,
 * and a mark where more follow.
 */
export function addressListOf(groups: UnsafeSheetCells[], limit = CELLS_IN_NOTICE): string {
  const addresses = groups.flatMap((group) =>
    group.cells.map((cell) => `${sheetPrefix(group.sheet)}${colIndexToLabel(cell.col)}${cell.row + 1}`)
  );
  return addresses.slice(0, limit).join(', ') + (addresses.length > limit ? ' …' : '');
}
