import { normalizeRange } from '../engine/address';
import type { CellRange } from '../types/grid';
import { listFromCellValues, type ListFromCells } from './sortLists';

/** Why a list took nothing from the cells of a range. */
export type ListFromCellsProblem = 'line' | 'outside';

/** What a list took from the cells of a range, or what kept it from taking. */
export type TakeListFromCells =
  | ({ ok: true } & ListFromCells)
  | { ok: false; why: ListFromCellsProblem };

/** The bounds a sheet takes: how many rows and columns it holds. */
interface SheetSize {
  rows: number;
  cols: number;
}

/**
 * What a list takes from the cells of a range: the reference spreadsheet takes a list
 * from one row or one column only, and the range has to lie on the sheet. The values
 * are read the way the engine holds them, so a cell that holds a number, a truth value
 * or an error is left out - a list never matches one of them in a sort.
 */
export function takeListFromCells(
  readValue: (row: number, col: number) => unknown,
  sheet: SheetSize | undefined,
  range: CellRange
): TakeListFromCells {
  if (!sheet) return { ok: false, why: 'outside' };
  const bounds = normalizeRange(range);
  if (bounds.minRow < 0 || bounds.minCol < 0 || bounds.maxRow >= sheet.rows || bounds.maxCol >= sheet.cols) {
    return { ok: false, why: 'outside' };
  }
  if (bounds.minRow !== bounds.maxRow && bounds.minCol !== bounds.maxCol) {
    return { ok: false, why: 'line' };
  }
  const values: unknown[] = [];
  for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
    for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
      values.push(readValue(row, col));
    }
  }
  return { ok: true, ...listFromCellValues(values) };
}
