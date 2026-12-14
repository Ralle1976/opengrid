import { describe, expect, it } from 'vitest';
import type { CellRange } from '../types/grid';
import type { SortKey, SortOptions } from './sort';
import { WorkbookEngine } from './workbookEngine';

/**
 * Two orders the sort dialog offers besides ascending and descending: one that tells
 * upper and lower case apart, and one by a custom list.
 */

const CASE: SortOptions = { caseSensitive: true };
const ASC: SortKey = { by: 0, direction: 'asc' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr'];
const byMonth = (direction: 'asc' | 'desc' = 'asc'): SortKey => ({ by: 0, direction, list: MONTHS });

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

const column = (engine: WorkbookEngine, col: number, fromRow: number, toRow: number): unknown[] =>
  Array.from({ length: toRow - fromRow + 1 }, (_, index) =>
    engine.getEvaluatedValue(0, fromRow + index, col)
  );

describe('a sort that tells case apart', () => {
  it('orders the lower-case letter before the capital right after it: a A b B', () => {
    const engine = engineWith([['b'], ['A'], ['a'], ['B'], ['c'], ['C']]);
    engine.sortRange(0, range(5, 0), [ASC], false, CASE);
    expect(column(engine, 0, 0, 5)).toEqual(['a', 'A', 'b', 'B', 'c', 'C']);
    engine.destroy();
  });

  it('puts the capitals first when it goes the other way', () => {
    const engine = engineWith([['b'], ['A'], ['a'], ['B'], ['c'], ['C']]);
    engine.sortRange(0, range(5, 0), [{ by: 0, direction: 'desc' }], false, CASE);
    expect(column(engine, 0, 0, 5)).toEqual(['C', 'c', 'B', 'b', 'A', 'a']);
    engine.destroy();
  });

  it('keeps upper and lower case one letter without the switch', () => {
    const engine = engineWith([['b'], ['A'], ['a'], ['B']]);
    engine.sortRange(0, range(3, 0), [ASC], false);
    // The two pairs tie, and the stable sort leaves their order as it was.
    expect(column(engine, 0, 0, 3)).toEqual(['A', 'a', 'b', 'B']);
    engine.destroy();
  });

  it('tells case apart from left to right as well', () => {
    const engine = engineWith([['B', 'a', 'A', 'b'], ['2', '4', '3', '1']]);
    engine.sortRange(0, range(1, 3), [{ by: 0, direction: 'asc' }], false, {
      orientation: 'leftToRight',
      caseSensitive: true,
    });
    expect([0, 1, 2, 3].map((col) => engine.getEvaluatedValue(0, 0, col))).toEqual(['a', 'A', 'b', 'B']);
    expect([0, 1, 2, 3].map((col) => engine.getEvaluatedValue(0, 1, col))).toEqual([4, 3, 1, 2]);
    engine.destroy();
  });
});

describe('a sort by a custom list', () => {
  it('puts the lines whose values are on the list first, in the order of the list', () => {
    const engine = engineWith([
      ['Apr', '4'],
      ['Jan', '1'],
      ['Mar', '3'],
      ['Feb', '2'],
      ['May', '5'],
    ]);
    engine.sortRange(0, range(4, 1), [byMonth()], false);
    expect(column(engine, 0, 0, 4)).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May']);
    // The rest of the row travels with its value.
    expect(column(engine, 1, 0, 4)).toEqual([1, 2, 3, 4, 5]);
    engine.destroy();
  });

  it('matches the whole value whatever its case, and never a number', () => {
    const engine = engineWith([
      ['10', 'e'],
      ['JAN', 'a'],
      ['5', 'c'],
      ['January', 'x'],
      ['feb', 'b'],
    ]);
    // A part of a value is no match, so "January" is not on the list of the short months.
    engine.sortRange(0, range(4, 1), [byMonth()], false);
    expect(column(engine, 0, 0, 4)).toEqual(['JAN', 'feb', 5, 10, 'January']);
    expect(column(engine, 1, 0, 4)).toEqual(['a', 'b', 'c', 'e', 'x']);
    engine.destroy();
  });

  it('leaves empty cells last, and no error is on a list', () => {
    const engine = engineWith([
      ['', 'e'],
      ['#N/A', 'x'],
      ['Feb', 'b'],
      ['Jan', 'a'],
    ]);
    engine.sortRange(0, range(3, 1), [byMonth()], false);
    expect([0, 1, 2, 3].map((at) => engine.cellDisplay(0, at, 0))).toEqual(['Jan', 'Feb', '#N/A', '']);
    engine.destroy();
  });

  it('turns the list around for a descending order, and the rest stays after it', () => {
    const engine = engineWith([
      ['Jan', '1'],
      ['May', '5'],
      ['Mar', '3'],
      ['Feb', '2'],
    ]);
    engine.sortRange(0, range(3, 1), [byMonth('desc')], false);
    expect(column(engine, 0, 0, 3)).toEqual(['Mar', 'Feb', 'Jan', 'May']);
    engine.destroy();
  });

  it('moves the columns from left to right by a list', () => {
    const engine = engineWith([
      ['Jan', 'Mar', 'Apr', 'Feb', 'May'],
      ['1', '3', '4', '2', '5'],
    ]);
    engine.sortRange(0, range(1, 4), [{ by: 0, direction: 'asc', list: MONTHS }], false, {
      orientation: 'leftToRight',
    });
    expect([0, 1, 2, 3, 4].map((col) => engine.getEvaluatedValue(0, 0, col))).toEqual([
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
    ]);
    engine.destroy();
  });

  it('takes the list at the first key, and the next key decides where it ties', () => {
    const engine = engineWith([
      ['Low', '3'],
      ['High', '1'],
      ['Low', '1'],
      ['High', '2'],
    ]);
    const bySize = { by: 0, direction: 'asc' as const, list: ['Low', 'Mid', 'High'] };
    engine.sortRange(0, range(3, 1), [bySize, { by: 1, direction: 'desc' }], false);
    expect(column(engine, 1, 0, 3)).toEqual([3, 1, 2, 1]);
    engine.destroy();
  });
});
