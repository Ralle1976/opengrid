import { describe, expect, it } from 'vitest';
import type { CellRange } from '../types/grid';
import { SortProblem } from './sort';
import { splitsFilter } from './sortStructure';
import { WorkbookEngine } from './workbookEngine';

/**
 * A filtered table is sorted as a whole or not at all: the rows the filter hides take part in
 * the order, so the rows it shows stand in order too.
 */

const DESC = { by: 0, direction: 'desc' } as const;

const range = (lastRow: number, lastCol: number): CellRange => ({
  start: { row: 0, col: 0 },
  end: { row: lastRow, col: lastCol },
});

/** A fresh sheet that holds the given cells, starting at A1. */
const engineWith = (rows: string[][]): WorkbookEngine => {
  const engine = new WorkbookEngine();
  engine.initEmpty('Sort');
  rows.forEach((cells, row) => cells.forEach((text, col) => engine.setCellInput(0, row, col, text)));
  return engine;
};

describe('a sort under a filter', () => {
  it('orders every row of the range, the hidden ones among them', () => {
    const engine = engineWith([
      ['Region', 'Amount'],
      ['North', '120'],
      ['South', '80'],
      ['East', '200'],
    ]);
    engine.setAutoFilter(0, { minRow: 0, maxRow: 3, minCol: 0, maxCol: 1 });
    engine.setColumnFilterValues(0, 0, ['North', 'East']);
    expect([...engine.filterHiddenRows(0)]).toEqual([2]);

    engine.sortRange(0, range(3, 1), [{ by: 1, direction: 'desc' }]);
    // South takes part in the order, so the rows the filter shows are in order as well.
    expect([0, 1, 2, 3].map((row) => engine.cellDisplay(0, row, 0))).toEqual([
      'Region',
      'East',
      'North',
      'South',
    ]);
    expect([...engine.filterHiddenRows(0)]).toEqual([3]);
    engine.destroy();
  });

  it('refuses a part of the filtered table, and leaves the rows alone', () => {
    const engine = engineWith([
      ['Region', 'Amount'],
      ['North', '120'],
      ['South', '80'],
      ['East', '200'],
    ]);
    engine.setAutoFilter(0, { minRow: 0, maxRow: 3, minCol: 0, maxCol: 1 });
    engine.setColumnFilterValues(0, 0, ['North', 'East']);
    const regions = () => [0, 1, 2, 3].map((row) => engine.cellDisplay(0, row, 0));

    // Rows of the table on their own, and the row of headers with only some of them: the rows
    // the filter shows would no longer stand in one order.
    expect(() =>
      engine.sortRange(0, { start: { row: 1, col: 0 }, end: { row: 2, col: 1 } }, [DESC])
    ).toThrow(SortProblem);
    expect(() =>
      engine.sortRange(0, { start: { row: 0, col: 0 }, end: { row: 2, col: 1 } }, [DESC])
    ).toThrow(/whole range of a filtered table/);
    expect(regions()).toEqual(['Region', 'North', 'South', 'East']);
    expect([...engine.filterHiddenRows(0)]).toEqual([2]);
    engine.destroy();
  });

  it('takes a block beside the filtered table, and one that holds it whole', () => {
    const filter = { minRow: 1, maxRow: 4, minCol: 0, maxCol: 2 };
    // The range of the filter itself, and a larger one around it.
    expect(splitsFilter(filter, { minRow: 1, maxRow: 4, minCol: 0, maxCol: 2 })).toBe(false);
    expect(splitsFilter(filter, { minRow: 0, maxRow: 9, minCol: 0, maxCol: 5 })).toBe(false);
    // Below it, above it, and in other columns.
    expect(splitsFilter(filter, { minRow: 5, maxRow: 8, minCol: 0, maxCol: 2 })).toBe(false);
    expect(splitsFilter(filter, { minRow: 0, maxRow: 0, minCol: 0, maxCol: 2 })).toBe(false);
    expect(splitsFilter(filter, { minRow: 1, maxRow: 4, minCol: 4, maxCol: 6 })).toBe(false);
    // A part of it: fewer rows, fewer columns, or shifted.
    expect(splitsFilter(filter, { minRow: 2, maxRow: 4, minCol: 0, maxCol: 2 })).toBe(true);
    expect(splitsFilter(filter, { minRow: 1, maxRow: 4, minCol: 0, maxCol: 1 })).toBe(true);
    expect(splitsFilter(filter, { minRow: 0, maxRow: 3, minCol: 0, maxCol: 2 })).toBe(true);
    expect(splitsFilter(filter, { minRow: 1, maxRow: 4, minCol: 1, maxCol: 3 })).toBe(true);
  });
});
