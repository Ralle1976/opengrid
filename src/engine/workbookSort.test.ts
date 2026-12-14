import { describe, expect, it } from 'vitest';
import { formatEvaluatedValue } from './address';
import type { SortKey } from './sort';
import type { CellRange } from '../types/grid';
import { WorkbookEngine } from './workbookEngine';

const ASC: SortKey = { by: 0, direction: 'asc' };

describe('WorkbookEngine.sortRange', () => {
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

  it('moves whole rows together, ascending and descending', () => {
    const engine = engineWith([
      ['30', 'row-c'],
      ['10', 'row-a'],
      ['20', 'row-b'],
    ]);

    engine.sortRange(0, range(2, 1), [ASC]);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(10);
    expect(engine.getEvaluatedValue(0, 0, 1)).toBe('row-a');
    expect(engine.getEvaluatedValue(0, 2, 0)).toBe(30);
    expect(engine.getEvaluatedValue(0, 2, 1)).toBe('row-c');

    engine.sortRange(0, range(2, 1), [{ by: 0, direction: 'desc' }]);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(30);
    expect(engine.getEvaluatedValue(0, 2, 0)).toBe(10);
    engine.destroy();
  });

  it('sorts by any column of the range, not only the first one', () => {
    const engine = engineWith([
      ['row-c', '30'],
      ['row-a', '10'],
      ['row-b', '20'],
    ]);
    engine.sortRange(0, range(2, 1), [{ by: 1, direction: 'asc' }]);
    expect(column(engine, 0, 0, 2)).toEqual(['row-a', 'row-b', 'row-c']);
    expect(column(engine, 1, 0, 2)).toEqual([10, 20, 30]);
    engine.destroy();
  });

  it('keeps a title and a row of headers in place and sorts only the data below them', () => {
    const engine = engineWith([
      ['Q4 Ledger', ''],
      ['Item', 'Amount'],
      ['c', '30'],
      ['a', '10'],
    ]);
    const summary = engine.sortRange(0, range(3, 1), [ASC]);
    expect(summary).toEqual({
      sortedLines: 2,
      movedLines: 2,
      headerLines: 2,
      movedFormulas: 0,
      changedReads: 0,
      footerLines: 0,
    });
    expect(column(engine, 0, 0, 3)).toEqual(['Q4 Ledger', 'Item', 'a', 'c']);
    engine.destroy();
  });

  it('reads a bold row of headers from any cell of the row, not only from the column of the sort', () => {
    // A block of nothing but text: only a bold first row keeps its place.
    const engine = engineWith([
      ['Name', 'Note'],
      ['c', 'x'],
      ['a', 'y'],
      ['b', 'z'],
    ]);
    engine.updateRangeStyle(0, { start: { row: 0, col: 1 }, end: { row: 0, col: 1 } }, { bold: true });
    const summary = engine.sortRange(0, range(3, 1), [ASC]);
    expect(summary.headerLines).toBe(1);
    expect(column(engine, 0, 0, 3)).toEqual(['Name', 'a', 'b', 'c']);
    engine.destroy();
  });

  it('lets the caller say whether the range has a header row', () => {
    const engine = engineWith([
      ['Item', 'Note'],
      ['b', 'x'],
      ['a', 'y'],
    ]);
    // A block of nothing but text: its first row does not read as a header on its own.
    engine.sortRange(0, range(2, 1), [ASC], true);
    expect(column(engine, 0, 0, 2)).toEqual(['Item', 'a', 'b']);

    // A first row of text above numbers reads as a header - unless the caller says it is data.
    engine.setCellInput(0, 0, 0, 'b');
    engine.setCellInput(0, 1, 0, 'a');
    engine.setCellInput(0, 1, 1, '5');
    engine.setCellInput(0, 2, 0, 'c');
    engine.sortRange(0, range(2, 1), [ASC], false);
    expect(column(engine, 0, 0, 2)).toEqual(['a', 'b', 'c']);
    expect(engine.getEvaluatedValue(0, 0, 1)).toBe(5);
    engine.destroy();
  });

  it('sorts by a second column where the first one ties', () => {
    const engine = engineWith([
      ['East', '200', 'b'],
      ['North', '120', 'a'],
      ['East', '100', 'a'],
      ['North', '80', 'c'],
    ]);
    engine.sortRange(
      0,
      range(3, 2),
      [
        { by: 0, direction: 'asc' },
        { by: 1, direction: 'desc' },
      ]
    );
    expect(column(engine, 0, 0, 3)).toEqual(['East', 'East', 'North', 'North']);
    expect(column(engine, 1, 0, 3)).toEqual([200, 100, 120, 80]);
    expect(column(engine, 2, 0, 3)).toEqual(['b', 'a', 'a', 'c']);
    engine.destroy();
  });

  it('carries the formulas of the sorted rows along with them', () => {
    const engine = engineWith([
      ['30', '=A1*2'],
      ['10', 'x'],
      ['20', 'y'],
    ]);
    const summary = engine.sortRange(0, range(2, 1), [ASC]);
    expect(summary).toEqual({
      sortedLines: 3,
      movedLines: 3,
      headerLines: 0,
      movedFormulas: 1,
      changedReads: 0,
      footerLines: 0,
    });
    // The formula row sorts to the last position and keeps its formula; the reference
    // follows the row, so it still reads the value of its own row.
    expect(engine.getRawInput(0, 2, 1)).toBe('=A3*2');
    expect(engine.getEvaluatedValue(0, 2, 1)).toBe(60);
    engine.destroy();
  });

  it('keeps the distance of a formula to another row of the block, an edge row included', () => {
    const engine = engineWith([
      ['Item', 'Delta'],
      ['30', '=A2-A1'],
      ['10', '=A3-A2'],
      ['20', '=A4-A3'],
    ]);
    // Descending: 30, 20, 10. A difference to the row above stays one over the new order.
    const summary = engine.sortRange(0, { start: { row: 1, col: 0 }, end: { row: 3, col: 1 } }, [
      { by: 0, direction: 'desc' },
    ]);
    expect(engine.getRawInput(0, 2, 1)).toBe('=A3-A2');
    expect(engine.getEvaluatedValue(0, 2, 1)).toBe(-10);
    expect(engine.getRawInput(0, 3, 1)).toBe('=A4-A3');
    expect(engine.getEvaluatedValue(0, 3, 1)).toBe(-10);
    // Both differences now run between other lines than before: the sort says so.
    expect(summary.changedReads).toBe(2);
    // The row that lands on top keeps its distance too, so it reads the header above the
    // block. Nothing was torn and nothing is refused: the formula shows what stands there.
    expect(engine.getRawInput(0, 1, 1)).toBe('=A2-A1');
    expect(formatEvaluatedValue(engine.getEvaluatedValue(0, 1, 1)).display).toBe('#VALUE!');
    engine.destroy();
  });

  it('orders mixed categories and keeps empty cells last', () => {
    const engine = engineWith([
      ['5', 'm1'],
      ['true', 'm2'],
      ['#DIV/0!', 'm3'],
      ['', 'm4'],
      ['b', 'm5'],
    ]);
    engine.sortRange(0, range(4, 1), [ASC]);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(5);
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe('b');
    expect(engine.getEvaluatedValue(0, 2, 0)).toBe(true);
    expect(formatEvaluatedValue(engine.getEvaluatedValue(0, 3, 0)).display).toBe('#DIV/0!');
    expect(engine.getEvaluatedValue(0, 4, 0)).toBe(null);
    // The row moved together with its marker.
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe('m5');
    engine.destroy();
  });

  it('is a single undo step and skips writing an already sorted range', () => {
    const engine = engineWith([
      ['30', 'c'],
      ['10', 'a'],
      ['20', 'b'],
    ]);
    engine.sortRange(0, range(2, 1), [ASC]);
    expect(column(engine, 0, 0, 2)).toEqual([10, 20, 30]);
    engine.undo();
    expect(column(engine, 0, 0, 2)).toEqual([30, 10, 20]);
    // One redo brings the sorted order back: the sort is one step in both directions.
    engine.redo();
    expect(column(engine, 0, 0, 2)).toEqual([10, 20, 30]);
    engine.undo();
    expect(column(engine, 0, 0, 2)).toEqual([30, 10, 20]);

    engine.sortRange(0, range(2, 1), [{ by: 0, direction: 'desc' }]);
    expect(column(engine, 0, 0, 2)).toEqual([30, 20, 10]);
    // Already ordered: no write, so the next undo takes back the sort before it.
    const summary = engine.sortRange(0, range(2, 1), [{ by: 0, direction: 'desc' }]);
    expect(summary).toEqual({
      sortedLines: 3,
      movedLines: 0,
      headerLines: 0,
      movedFormulas: 0,
      changedReads: 0,
      footerLines: 0,
    });
    engine.undo();
    expect(column(engine, 0, 0, 2)).toEqual([30, 10, 20]);
    // The step before the sort is the cell that was typed into last.
    engine.undo();
    expect(engine.getEvaluatedValue(0, 2, 1)).toBe(null);
    engine.destroy();
  });

  it('lets the look of a row travel with it, and come back with an undo', () => {
    const engine = engineWith([
      ['30', 'c'],
      ['10', 'a'],
    ]);
    engine.updateRangeStyle(0, range(0, 1), { bold: true });
    engine.sortRange(0, range(1, 1), [ASC]);
    const styles = engine.getSheets()[0].styles;
    expect(styles['0:0']?.bold).toBeUndefined();
    expect(styles['1:0']?.bold).toBe(true);
    engine.undo();
    expect(engine.getSheets()[0].styles['0:0']?.bold).toBe(true);
    expect(engine.getSheets()[0].styles['1:0']?.bold).toBeUndefined();
    engine.destroy();
  });

  it('refuses to sort a single row or a lone header', () => {
    const engine = engineWith([
      ['30', ''],
      ['10', ''],
    ]);
    expect(() => engine.sortRange(0, range(0, 1), [ASC])).toThrow(/two rows of the range/);
    engine.setCellInput(0, 0, 0, 'Item');
    expect(() => engine.sortRange(0, range(1, 1), [ASC])).toThrow(/two rows of data/);
    engine.destroy();
  });

  it('tells how many rows at the top of a range read like a title and a row of headers', () => {
    const engine = new WorkbookEngine();
    engine.loadSampleLedger();
    const block = { start: { row: 0, col: 0 }, end: { row: 7, col: 5 } };
    expect(engine.sortHeaderLines(0, block)).toBe(2);
    expect(engine.sortHeaderLines(0, { ...block, start: { row: 1, col: 0 } })).toBe(1);
    expect(engine.sortHeaderLines(0, { ...block, start: { row: 2, col: 0 } })).toBe(0);
    engine.destroy();
  });
});
