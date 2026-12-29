import { describe, expect, it } from 'vitest';
import {
  currentRegionOf,
  distinctValuesOf,
  filterOver,
  hiddenRowsOf,
  rowPassesFilter,
  sanitizeFilter,
  shiftFilter,
  stepVisibleRow,
  visibleRowRuns,
} from './autofilter';
import type { AutoFilter } from '../types/grid';

const table = [
  ['Region', 'Amount', 'State'],
  ['North', '120', 'open'],
  ['South', '80', 'closed'],
  ['East', '200', 'open'],
];

const read = (row: number, col: number): string => table[row]?.[col] ?? '';

const filterOf = (columns: AutoFilter['columns']): AutoFilter => ({
  minRow: 0,
  maxRow: 3,
  minCol: 0,
  maxCol: 2,
  columns,
});

describe('the auto-filter of a sheet', () => {
  it('finds the block of cells around the cursor', () => {
    const region = currentRegionOf(read, 1, 1, 10, 10);
    expect(region).toEqual({ minRow: 0, maxRow: 3, minCol: 0, maxCol: 2 });
  });

  it('finds a block that stops at the first gap', () => {
    const rows = [['a', 'b'], [], ['c', 'd']];
    const region = currentRegionOf((row, col) => rows[row]?.[col] ?? '', 2, 0, 10, 10);
    expect(region).toEqual({ minRow: 2, maxRow: 2, minCol: 0, maxCol: 1 });
  });

  it('lists the values of a column once each', () => {
    expect(distinctValuesOf(['open', 'closed', 'open'])).toEqual(['open', 'closed']);
  });

  it('needs a block with a row of data under its head row', () => {
    expect(filterOver({ minRow: 0, maxRow: 0, minCol: 0, maxCol: 2 })).toBeUndefined();
    expect(filterOver({ minRow: 0, maxRow: 3, minCol: 0, maxCol: 2 })).toEqual({
      minRow: 0,
      maxRow: 3,
      minCol: 0,
      maxCol: 2,
      columns: [],
    });
  });

  it('hides the rows a narrowed column turns away', () => {
    const filter = filterOf([{ col: 2, values: ['open'] }]);
    expect([...hiddenRowsOf(filter, read)]).toEqual([2]);
    expect(rowPassesFilter(filter, 1, read)).toBe(true);
    expect(rowPassesFilter(filter, 2, read)).toBe(false);
  });

  it('hides every row when a column passes no value', () => {
    const filter = filterOf([{ col: 2, values: [] }]);
    expect([...hiddenRowsOf(filter, read)]).toEqual([1, 2, 3]);
  });

  it('lets every row through while no column is narrowed', () => {
    expect([...hiddenRowsOf(filterOf([]), read)]).toEqual([]);
  });

  it('steps the cursor over the hidden rows', () => {
    const hidden = new Set([1, 2]);
    expect(stepVisibleRow(0, 1, 4, hidden)).toBe(3);
    expect(stepVisibleRow(3, -1, 4, hidden)).toBe(0);
    // A page counts the rows it shows.
    expect(stepVisibleRow(0, 3, 4, hidden)).toBe(4);
    // Nothing is left behind the last visible row, so the cursor stays.
    expect(stepVisibleRow(4, 1, 4, hidden)).toBe(4);
    expect(stepVisibleRow(3, 5, 4, new Set([4]))).toBe(3);
    expect(stepVisibleRow(2, 0, 4, hidden)).toBe(2);
  });

  it('lists the stretches of rows that stay visible', () => {
    expect(visibleRowRuns(0, 5, new Set([1, 2, 5]))).toEqual([
      { minRow: 0, maxRow: 0 },
      { minRow: 3, maxRow: 4 },
    ]);
    expect(visibleRowRuns(1, 3, new Set([1, 2, 3]))).toEqual([]);
    expect(visibleRowRuns(1, 3, new Set())).toEqual([{ minRow: 1, maxRow: 3 }]);
  });

  it('follows the rows and columns a structure change moves', () => {
    const filter = filterOf([{ col: 2, values: ['open'] }]);
    const shifted = shiftFilter(filter, 'row', 0, 1, 'insert');
    expect(shifted?.minRow).toBe(1);
    expect(shifted?.maxRow).toBe(4);
    expect(shifted?.columns[0].col).toBe(2);

    const moved = shiftFilter(filter, 'col', 0, 1, 'insert');
    expect(moved?.minCol).toBe(1);
    expect(moved?.columns[0].col).toBe(3);
  });

  it('drops the narrowing of a column that was deleted', () => {
    // The criterion of a column that is gone does not travel to the column that moves into
    // its place - the spreadsheet drops it with the column.
    const filter = filterOf([{ col: 0, values: ['North'] }]);
    const shifted = shiftFilter(filter, 'col', 0, 1, 'delete');
    expect(shifted?.minCol).toBe(0);
    expect(shifted?.maxCol).toBe(1);
    expect(shifted?.columns).toEqual([]);
  });

  it('ends a filter with the row in front of the rows that were deleted', () => {
    const filter = filterOf([]);
    expect(filter.minRow).toBe(0);
    expect(filter.maxRow).toBe(3);
    const shifted = shiftFilter(filter, 'row', 3, 1, 'delete');
    expect(shifted?.minRow).toBe(0);
    expect(shifted?.maxRow).toBe(2);
  });

  it('cuts a filter that came from a file to the sheet', () => {
    const clean = sanitizeFilter(
      { minRow: -5, maxRow: 999, minCol: -2, maxCol: 99, columns: [{ col: 1, values: ['a'] }, { col: 42, values: ['b'] }] },
      { rows: 10, cols: 5 }
    );
    expect(clean?.minRow).toBe(0);
    expect(clean?.maxRow).toBe(9);
    expect(clean?.minCol).toBe(0);
    expect(clean?.maxCol).toBe(4);
    // A column outside the range loses its narrowing.
    expect(clean?.columns).toEqual([{ col: 1, values: ['a'] }]);
  });

  it('drops a filter that does not fit the sheet', () => {
    expect(sanitizeFilter({ minRow: 4, maxRow: 4, minCol: 0, maxCol: 1, columns: [] }, { rows: 10, cols: 5 })).toBeUndefined();
    // A filter past the sheet altogether is left out; one that reaches over its edge is cut (#94).
    expect(sanitizeFilter({ minRow: 0, maxRow: 3, minCol: 9, maxCol: 12, columns: [] }, { rows: 10, cols: 5 })).toBeUndefined();
    expect(sanitizeFilter({ minRow: 1, maxRow: 3, minCol: 3, maxCol: 12, columns: [] }, { rows: 10, cols: 5 })).toMatchObject({
      minRow: 1,
      maxRow: 3,
      minCol: 3,
      maxCol: 4,
    });
  });
});
