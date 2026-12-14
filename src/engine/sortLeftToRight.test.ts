import { describe, expect, it } from 'vitest';
import { formatEvaluatedValue } from './address';
import type { CellRange } from '../types/grid';
import type { SortKey, SortOptions } from './sort';
import { WorkbookEngine } from './workbookEngine';

/**
 * A sort from left to right moves the columns of a range by the values of a row. Every
 * rule of the sort from top to bottom holds for it as well, with rows and columns
 * traded. Each test here is one of the tests of the sort from top to bottom, turned by
 * ninety degrees.
 */

const ACROSS: SortOptions = { orientation: 'leftToRight' };
const byRow = (row: number): SortKey => ({ by: row, direction: 'asc' });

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

/** The values of a row of the sheet, from one column to another. */
const row = (engine: WorkbookEngine, at: number, fromCol: number, toCol: number): unknown[] =>
  Array.from({ length: toCol - fromCol + 1 }, (_, index) =>
    engine.getEvaluatedValue(0, at, fromCol + index)
  );

describe('the order a sort from left to right gives', () => {
  it('moves whole columns together, ascending and descending', () => {
    const engine = engineWith([
      ['30', '10', '20'],
      ['c', 'a', 'b'],
    ]);
    engine.sortRange(0, range(1, 2), [byRow(0)], undefined, ACROSS);
    expect(row(engine, 0, 0, 2)).toEqual([10, 20, 30]);
    expect(row(engine, 1, 0, 2)).toEqual(['a', 'b', 'c']);

    engine.sortRange(0, range(1, 2), [{ by: 0, direction: 'desc' }], undefined, ACROSS);
    expect(row(engine, 0, 0, 2)).toEqual([30, 20, 10]);
    expect(row(engine, 1, 0, 2)).toEqual(['c', 'b', 'a']);
    engine.destroy();
  });

  it('sorts by any row of the range, not only the first one', () => {
    const engine = engineWith([
      ['row-c', 'row-a', 'row-b'],
      ['30', '10', '20'],
    ]);
    // A block whose first row is nothing but text: that row does not read as names on its own.
    engine.sortRange(0, range(1, 2), [byRow(1)], false, ACROSS);
    expect(row(engine, 0, 0, 2)).toEqual(['row-a', 'row-b', 'row-c']);
    expect(row(engine, 1, 0, 2)).toEqual([10, 20, 30]);
    engine.destroy();
  });

  it('keeps a title and a column of names in place and sorts only the data right of them', () => {
    const engine = engineWith([
      ['Q4 Ledger', 'Item', 'c', 'a'],
      ['', 'Amount', '30', '10'],
    ]);
    const summary = engine.sortRange(0, range(1, 3), [byRow(1)], undefined, ACROSS);
    expect(summary).toEqual({
      sortedLines: 2,
      movedLines: 2,
      headerLines: 2,
      movedFormulas: 0,
      changedReads: 0,
      footerLines: 0,
    });
    expect(row(engine, 0, 0, 3)).toEqual(['Q4 Ledger', 'Item', 'a', 'c']);
    expect(row(engine, 1, 0, 3)).toEqual([null, 'Amount', 10, 30]);
    engine.destroy();
  });

  it('reads a bold column of names from any cell of the column, not only from the row of the sort', () => {
    // A block of nothing but text: only a bold first column keeps its place.
    const engine = engineWith([
      ['Name', 'c', 'a', 'b'],
      ['Note', 'x', 'y', 'z'],
    ]);
    engine.updateRangeStyle(0, { start: { row: 1, col: 0 }, end: { row: 1, col: 0 } }, { bold: true });
    const summary = engine.sortRange(0, range(1, 3), [byRow(0)], undefined, ACROSS);
    expect(summary.headerLines).toBe(1);
    expect(row(engine, 0, 0, 3)).toEqual(['Name', 'a', 'b', 'c']);
    engine.destroy();
  });

  it('lets the caller say whether the range has a column of names', () => {
    const engine = engineWith([
      ['Item', 'b', 'a'],
      ['Note', 'x', 'y'],
    ]);
    // A block of nothing but text: its first column does not read as names on its own.
    engine.sortRange(0, range(1, 2), [byRow(0)], true, ACROSS);
    expect(row(engine, 0, 0, 2)).toEqual(['Item', 'a', 'b']);

    engine.setCellInput(0, 0, 0, 'b');
    engine.setCellInput(0, 0, 1, 'a');
    engine.setCellInput(0, 1, 1, '5');
    engine.setCellInput(0, 0, 2, 'c');
    // A first column of text beside numbers reads as names - unless the caller says it is data.
    engine.sortRange(0, range(1, 2), [byRow(0)], false, ACROSS);
    expect(row(engine, 0, 0, 2)).toEqual(['a', 'b', 'c']);
    expect(row(engine, 1, 0, 2)).toEqual([5, 'Note', 'x']);
    engine.destroy();
  });

  it('sorts by a second row where the first one ties', () => {
    const engine = engineWith([
      ['East', 'North', 'East', 'North'],
      ['200', '120', '100', '80'],
      ['b', 'a', 'a', 'c'],
    ]);
    engine.sortRange(
      0,
      range(2, 3),
      [
        { by: 0, direction: 'asc' },
        { by: 1, direction: 'desc' },
      ],
      false,
      ACROSS
    );
    expect(row(engine, 0, 0, 3)).toEqual(['East', 'East', 'North', 'North']);
    expect(row(engine, 1, 0, 3)).toEqual([200, 100, 120, 80]);
    expect(row(engine, 2, 0, 3)).toEqual(['b', 'a', 'a', 'c']);
    engine.destroy();
  });

  it('keeps the column of names at the left and the total at the right where they are', () => {
    const engine = engineWith([
      ['Metric', 'Apr', 'Jan', 'Mar', 'Feb', 'Total'],
      ['Sales', '40', '10', '30', '20', '=SUM(B2:E2)'],
      ['Cost', '4', '1', '3', '2', '=SUM(B3:E3)'],
    ]);
    const summary = engine.sortRange(0, range(2, 5), [byRow(1)], undefined, ACROSS);
    // Jan, Feb, Mar, Apr: the column of March alone is where it was already.
    expect(summary).toEqual({
      sortedLines: 4,
      movedLines: 3,
      headerLines: 1,
      movedFormulas: 0,
      changedReads: 0,
      footerLines: 1,
    });
    expect(row(engine, 0, 0, 5)).toEqual(['Metric', 'Jan', 'Feb', 'Mar', 'Apr', 'Total']);
    expect(row(engine, 1, 0, 5)).toEqual(['Sales', 10, 20, 30, 40, 100]);
    // The total sums the same four columns, wherever they stand now.
    expect(engine.getRawInput(0, 1, 5)).toBe('=SUM(B2:E2)');
    expect(row(engine, 2, 0, 5)).toEqual(['Cost', 1, 2, 3, 4, 10]);
    engine.destroy();
  });

  it('orders mixed categories and keeps empty cells last, at the right', () => {
    const engine = engineWith([
      ['5', 'true', '#DIV/0!', '', 'b'],
      ['m1', 'm2', 'm3', 'm4', 'm5'],
    ]);
    engine.sortRange(0, range(1, 4), [byRow(0)], false, ACROSS);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(5);
    expect(engine.getEvaluatedValue(0, 0, 1)).toBe('b');
    expect(engine.getEvaluatedValue(0, 0, 2)).toBe(true);
    expect(formatEvaluatedValue(engine.getEvaluatedValue(0, 0, 3)).display).toBe('#DIV/0!');
    expect(engine.getEvaluatedValue(0, 0, 4)).toBe(null);
    // The column moved together with its marker.
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe('m5');
    engine.destroy();
  });

  it('refuses to sort a single column or a lone column of names', () => {
    const engine = engineWith([
      ['30', '10'],
      ['', ''],
    ]);
    expect(() => engine.sortRange(0, range(1, 0), [byRow(0)], false, ACROSS)).toThrow(
      /two columns of the range/
    );
    engine.setCellInput(0, 0, 0, 'Item');
    expect(() => engine.sortRange(0, range(1, 1), [byRow(0)], undefined, ACROSS)).toThrow(
      /two columns of data/
    );
    engine.destroy();
  });

  it('refuses a key row outside the range, and a sort without a key', () => {
    const engine = engineWith([
      ['30', '10'],
      ['c', 'a'],
    ]);
    expect(() => engine.sortRange(0, range(1, 1), [{ by: 2, direction: 'asc' }], false, ACROSS)).toThrow(
      /Row 3 is outside the range/
    );
    expect(() => engine.sortRange(0, range(1, 1), [{ by: Number.NaN, direction: 'asc' }], false, ACROSS)).toThrow(
      /Row NaN is outside the range/
    );
    expect(() => engine.sortRange(0, range(1, 1), [{ by: 0.5, direction: 'asc' }], false, ACROSS)).toThrow(
      /outside the range/
    );
    expect(() => engine.sortRange(0, range(1, 1), [], false, ACROSS)).toThrow(/Choose a row to sort by/);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(30);
    // The last row of the range is one of its rows, and gives the order as well as the first one.
    engine.sortRange(0, range(1, 1), [byRow(1)], false, ACROSS);
    expect(row(engine, 0, 0, 1)).toEqual([10, 30]);
    expect(row(engine, 1, 0, 1)).toEqual(['a', 'c']);
    engine.destroy();
  });

  it('takes a row once, whatever a caller repeats', () => {
    const engine = engineWith([
      ['b', 'a', 'c'],
      ['1', '2', '3'],
    ]);
    engine.sortRange(
      0,
      range(1, 2),
      [
        { by: 0, direction: 'asc' },
        { by: 0, direction: 'desc' },
      ],
      false,
      ACROSS
    );
    expect(row(engine, 0, 0, 2)).toEqual(['a', 'b', 'c']);
    engine.destroy();
  });
});
