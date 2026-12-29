import { formatRangeRef } from './address';
import { criteriaPasses, sanitizeCriteria } from './filterCriteria';
import type { AutoFilter, CellBounds, ColumnFilter, ColumnFilterCriteria } from '../types/grid';

/**
 * The values of a column, read the way the grid shows them. An empty cell reads as the
 * empty string, which the filter menu labels as a blank.
 */
export type FilterValueReader = (row: number, col: number) => string;

/**
 * The block of cells around the cursor that belongs together — Excel's "current region".
 * The block grows while the neighbour in the direction still holds content, which is how
 * a table without empty gaps inside is recognised.
 */
export function currentRegionOf(
  read: FilterValueReader,
  anchorRow: number,
  anchorCol: number,
  limitRow: number,
  limitCol: number
): CellBounds {
  const filled = (row: number, col: number): boolean => read(row, col) !== '';
  const rowFilled = (row: number, from: number, to: number): boolean => {
    for (let c = from; c <= to; c++) if (filled(row, c)) return true;
    return false;
  };
  const colFilled = (col: number, from: number, to: number): boolean => {
    for (let r = from; r <= to; r++) if (filled(r, col)) return true;
    return false;
  };

  let minRow = anchorRow;
  let maxRow = anchorRow;
  let minCol = anchorCol;
  let maxCol = anchorCol;

  // The block grows in four steps: each step uses the span the earlier ones found.
  for (;;) {
    let changed = false;
    while (minRow > 0 && rowFilled(minRow - 1, minCol, maxCol)) {
      minRow -= 1;
      changed = true;
    }
    while (maxRow < limitRow && rowFilled(maxRow + 1, minCol, maxCol)) {
      maxRow += 1;
      changed = true;
    }
    while (minCol > 0 && colFilled(minCol - 1, minRow, maxRow)) {
      minCol -= 1;
      changed = true;
    }
    while (maxCol < limitCol && colFilled(maxCol + 1, minRow, maxRow)) {
      maxCol += 1;
      changed = true;
    }
    if (!changed) break;
  }
  return { minRow, maxRow, minCol, maxCol };
}

/** The distinct values of a column, in the order they first appear. */
export function distinctValuesOf(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const distinct: string[] = [];
  for (const value of values) {
    if (seen.has(value)) continue;
    seen.add(value);
    distinct.push(value);
  }
  return distinct;
}

/** The filter of one column, or undefined when the column lets every row through. */
export function filterColumnOf(filter: AutoFilter | undefined, col: number): ColumnFilter | undefined {
  return filter?.columns.find((entry) => entry.col === col);
}

/** The values a column passes. An undefined answer means the column is not narrowed;
 * an empty list means the column hides every row.
 */
export function allowedValuesOf(
  filter: AutoFilter | undefined,
  col: number
): string[] | undefined {
  return filterColumnOf(filter, col)?.values;
}

/** The custom filter of a column, or undefined while the column is narrowed by its list. */
export function criteriaOf(
  filter: AutoFilter | undefined,
  col: number
): ColumnFilterCriteria | undefined {
  return filterColumnOf(filter, col)?.criteria;
}

/** The cell of every data row of one column of the filter's range, in the order of the rows. */
export function columnValuesOf(
  filter: AutoFilter,
  col: number,
  read: FilterValueReader
): string[] {
  const values: string[] = [];
  for (let row = filter.minRow + 1; row <= filter.maxRow; row++) values.push(read(row, col));
  return values;
}

/** Whether a row survives the filter: every narrowed column has to accept the cell's value. */
export function rowPassesFilter(
  filter: AutoFilter | undefined,
  row: number,
  read: FilterValueReader
): boolean {
  if (!filter) return true;
  // The header row of the range is never filtered away.
  if (row <= filter.minRow) return true;
  for (const column of filter.columns) {
    const cell = read(row, column.col);
    // A column with a custom filter is narrowed by its conditions, not by its list.
    if (column.criteria) {
      if (!criteriaPasses(cell, column.criteria)) return false;
      continue;
    }
    if (!column.values.includes(cell)) return false;
  }
  return true;
}

/** The rows the filter hides; the head row and everything outside the range stay. */
export function hiddenRowsOf(filter: AutoFilter | undefined, read: FilterValueReader): Set<number> {
  const hidden = new Set<number>();
  if (!filter) return hidden;
  for (let row = filter.minRow + 1; row <= filter.maxRow; row++) {
    if (!rowPassesFilter(filter, row, read)) hidden.add(row);
  }
  return hidden;
}

/** The stretches of rows from minRow to maxRow that are not hidden. */
export function visibleRowRuns(
  minRow: number,
  maxRow: number,
  hidden: ReadonlySet<number>
): Array<{ minRow: number; maxRow: number }> {
  const runs: Array<{ minRow: number; maxRow: number }> = [];
  let start = -1;
  for (let row = minRow; row <= maxRow; row++) {
    if (hidden.has(row)) {
      if (start >= 0) runs.push({ minRow: start, maxRow: row - 1 });
      start = -1;
    } else if (start < 0) {
      start = row;
    }
  }
  if (start >= 0) runs.push({ minRow: start, maxRow });
  return runs;
}

/**
 * The row the cursor lands on when it moves `step` rows up or down: the rows the filter
 * hides are stepped over and do not count, the way a page of a filtered table holds its
 * visible rows. When nothing is left in that direction the cursor stays where it is.
 */
export function stepVisibleRow(
  row: number,
  step: number,
  lastRow: number,
  hidden: ReadonlySet<number>
): number {
  if (step === 0) return row;
  const direction = Math.sign(step);
  let next = row;
  for (let moved = 0; moved < Math.abs(step); moved++) {
    let candidate = next + direction;
    while (candidate >= 0 && candidate <= lastRow && hidden.has(candidate)) candidate += direction;
    if (candidate < 0 || candidate > lastRow) break;
    next = candidate;
  }
  return next;
}

/** The range the filter covers, as the grid spells it. */
export function filterRangeRef(filter: AutoFilter): string {
  return formatRangeRef({
    start: { row: filter.minRow, col: filter.minCol },
    end: { row: filter.maxRow, col: filter.maxCol },
  });
}

/**
 * A filter that is put on a range: the first row holds the headers, so the data runs
 * from the second row on. A range of a single row has no data to filter.
 */
export function filterOver(range: CellBounds): AutoFilter | undefined {
  if (range.maxRow <= range.minRow) return undefined;
  return {
    minRow: range.minRow,
    maxRow: range.maxRow,
    minCol: range.minCol,
    maxCol: range.maxCol,
    columns: [],
  };
}

/**
 * A filter that one of the file readers hands over: its bounds are cut to the sheet,
 * the columns that fell outside the range lose their narrowing, and a narrowing the
 * grid cannot spell is cut the way the readers cut a rule the grid does not hold.
 */
export function sanitizeFilter(
  filter: AutoFilter | undefined,
  sheet: { rows: number; cols: number }
): AutoFilter | undefined {
  if (!filter || !Number.isInteger(filter.minRow) || !Number.isInteger(filter.maxRow)) {
    return undefined;
  }
  // The part of the range on the sheet; a filter past it altogether is left out, not moved to its edge.
  const minRow = Math.max(0, filter.minRow);
  const maxRow = Math.min(sheet.rows - 1, filter.maxRow);
  if (maxRow <= minRow) return undefined;
  const minCol = Math.max(0, filter.minCol);
  const maxCol = Math.min(sheet.cols - 1, filter.maxCol);
  if (maxCol < minCol) return undefined;
  const columns = (Array.isArray(filter.columns) ? filter.columns : [])
    .filter(
      (column) =>
        column &&
        Number.isInteger(column.col) &&
        column.col >= minCol &&
        column.col <= maxCol &&
        Array.isArray(column.values)
    )
    .map((column) => ({
      col: column.col,
      values: column.values.filter((value) => typeof value === 'string'),
      criteria: sanitizeCriteria(column.criteria),
    }));
  return { minRow, maxRow, minCol, maxCol, columns };
}

/**
 * The filter of a sheet after rows or columns moved: the range follows the change and
 * the columns that fell outside it lose their narrowing.
 */
export function shiftFilter(
  filter: AutoFilter | undefined,
  axis: 'row' | 'col',
  at: number,
  count: number,
  op: 'insert' | 'delete'
): AutoFilter | undefined {
  if (!filter) return undefined;
  // An edge that lies inside the removed span ends up in front of it when it is the lower
  // one, behind it when it is the upper one - a block that loses its last row ends with the
  // row in front of it, not with the row that moved into the gap.
  const shift = (value: number, edge: 'min' | 'max'): number => {
    if (op === 'insert') return value >= at ? value + count : value;
    if (value < at) return value;
    if (value >= at + count) return value - count;
    return edge === 'min' ? at : at - 1;
  };
  const next: AutoFilter = {
    minRow: axis === 'row' ? shift(filter.minRow, 'min') : filter.minRow,
    maxRow: axis === 'row' ? shift(filter.maxRow, 'max') : filter.maxRow,
    minCol: axis === 'col' ? shift(filter.minCol, 'min') : filter.minCol,
    maxCol: axis === 'col' ? shift(filter.maxCol, 'max') : filter.maxCol,
    columns: [],
  };
  // A block that no longer covers a row has nothing to filter.
  if (next.maxRow <= next.minRow || next.maxCol < next.minCol) return undefined;
  // A column that was deleted takes its narrowing with it, the way a spreadsheet drops the
  // criterion of a column that is gone; the other columns follow the ones that moved.
  next.columns = filter.columns
    .filter(
      (column) =>
        !(axis === 'col' && op === 'delete' && column.col >= at && column.col < at + count)
    )
    .map((column) => ({
      ...column,
      col: axis === 'col' ? shift(column.col, 'min') : column.col,
    }))
    .filter((column) => column.col >= next.minCol && column.col <= next.maxCol);
  return next;
}
