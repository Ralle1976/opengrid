import { describe, expect, it } from 'vitest';
import type { CellRange } from '../types/grid';
import { SortProblem, type SortKey, type SortOptions } from './sort';
import { WorkbookEngine } from './workbookEngine';

/**
 * What a sort from left to right leaves behind besides the order: one step to undo, the
 * look of the columns in its new place, and nothing at all where a filter stands in the way.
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

/** The error a call throws, to look at it; `undefined` when it goes through. */
const thrownBy = (call: () => void): unknown => {
  try {
    call();
  } catch (error) {
    return error;
  }
  return undefined;
};

describe('a sort from left to right in the workbook', () => {
  it('is a single undo step and skips writing an already sorted range', () => {
    const engine = engineWith([
      ['30', '10', '20'],
      ['c', 'a', 'b'],
    ]);
    engine.sortRange(0, range(1, 2), [byRow(0)], false, ACROSS);
    expect(row(engine, 0, 0, 2)).toEqual([10, 20, 30]);
    engine.undo();
    expect(row(engine, 0, 0, 2)).toEqual([30, 10, 20]);
    // One redo brings the sorted order back: the sort is one step in both directions.
    engine.redo();
    expect(row(engine, 0, 0, 2)).toEqual([10, 20, 30]);
    engine.undo();
    expect(row(engine, 0, 0, 2)).toEqual([30, 10, 20]);

    engine.sortRange(0, range(1, 2), [{ by: 0, direction: 'desc' }], false, ACROSS);
    expect(row(engine, 0, 0, 2)).toEqual([30, 20, 10]);
    // Already ordered: no write, so the next undo takes back the sort before it.
    const summary = engine.sortRange(0, range(1, 2), [{ by: 0, direction: 'desc' }], false, ACROSS);
    expect(summary).toEqual({
      sortedLines: 3,
      movedLines: 0,
      headerLines: 0,
      movedFormulas: 0,
      changedReads: 0,
      footerLines: 0,
    });
    engine.undo();
    expect(row(engine, 0, 0, 2)).toEqual([30, 10, 20]);
    // The step before the sort is the cell that was typed into last.
    engine.undo();
    expect(engine.getEvaluatedValue(0, 1, 2)).toBe(null);
    engine.destroy();
  });

  it('lets the look of a column travel with it, and come back with an undo', () => {
    const engine = engineWith([
      ['30', '10', '20'],
      ['c', 'a', 'b'],
    ]);
    engine.updateRangeStyle(0, range(1, 0), { bold: true });
    engine.sortRange(0, range(1, 2), [byRow(0)], false, ACROSS);
    const styles = engine.getSheets()[0].styles;
    expect(styles['0:0']?.bold).toBeUndefined();
    expect(styles['0:2']?.bold).toBe(true);
    expect(styles['1:2']?.bold).toBe(true);
    engine.undo();
    expect(engine.getSheets()[0].styles['0:0']?.bold).toBe(true);
    expect(engine.getSheets()[0].styles['0:2']?.bold).toBeUndefined();
    engine.destroy();
  });

  it('refuses a block under a filter, and sorts one beside the table', () => {
    const engine = engineWith([
      ['30', '10', '20', '', 'c', 'a'],
      ['x', 'y', 'z', '', '3', '1'],
    ]);
    engine.setAutoFilter(0, { minRow: 0, maxRow: 1, minCol: 0, maxCol: 2 });
    const thrown = thrownBy(() => engine.sortRange(0, range(1, 2), [byRow(0)], false, ACROSS));
    expect(thrown).toBeInstanceOf(SortProblem);
    expect((thrown as SortProblem).code).toBe('filter-across');
    expect(row(engine, 0, 0, 2)).toEqual([30, 10, 20]);

    // Columns the filter does not reach move freely.
    engine.sortRange(0, { start: { row: 0, col: 4 }, end: { row: 1, col: 5 } }, [byRow(1)], false, ACROSS);
    expect(row(engine, 1, 4, 5)).toEqual([1, 3]);
    engine.destroy();
  });

  it('tells how many columns at the left of a range read like the names of the rows', () => {
    const engine = engineWith([
      ['Metric', 'Apr', 'Jan'],
      ['Sales', '40', '10'],
    ]);
    expect(engine.sortHeaderLines(0, range(1, 2), 'leftToRight')).toBe(1);
    // From top to bottom the same range reads its first row as a row of headers: it is all text.
    expect(engine.sortHeaderLines(0, range(1, 2))).toBe(1);
    // One column has nothing beside it to name.
    expect(engine.sortHeaderLines(0, range(1, 0), 'leftToRight')).toBe(0);
    engine.destroy();
  });
});
