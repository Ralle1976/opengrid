import { describe, expect, it } from 'vitest';
import type { CellRange } from '../types/grid';
import { SortRefusal, type SortKey, type SortOptions } from './sort';
import { WorkbookEngine } from './workbookEngine';

/**
 * A formula a sort from left to right carries keeps the distance to the columns it reads,
 * the way it keeps it to the rows in a sort from top to bottom. So a formula that read
 * another column of the block reads another column of the table afterwards, and the sort
 * counts those formulas, and the interface says so.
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

/** What the sheet shows in a row, from one column to another. */
const shown = (engine: WorkbookEngine, at: number, fromCol: number, toCol: number): string[] =>
  Array.from({ length: toCol - fromCol + 1 }, (_, index) => engine.cellDisplay(0, at, fromCol + index));

/** The error a call throws, to look at it; `undefined` when it goes through. */
const thrownBy = (call: () => void): unknown => {
  try {
    call();
  } catch (error) {
    return error;
  }
  return undefined;
};

describe('the columns a carried formula reads after a sort from left to right', () => {
  it('are its own column still, so there is nothing to say', () => {
    const engine = engineWith([
      ['Item', 'c', 'a', 'b'],
      ['Amount', '30', '10', '20'],
      ['Twice', '=B2*2', '=C2*2', '=D2*2'],
    ]);
    const summary = engine.sortRange(0, range(2, 3), [byRow(1)], undefined, ACROSS);
    expect(summary.changedReads).toBe(0);
    expect([1, 2, 3].map((col) => engine.getEvaluatedValue(0, 2, col))).toEqual([20, 40, 60]);
    engine.destroy();
  });

  it('are other columns for a formula that reads another column of the block, and the sort counts it', () => {
    const engine = engineWith([
      ['Item', '30', '10', '20'],
      ['Reads', '=C1', '=D1', '=B1'],
    ]);
    const summary = engine.sortRange(0, range(1, 3), [byRow(0)], undefined, ACROSS);
    // The column that keeps its distance to the left of the block reads the column that took
    // the place of the one it read; the one that lands on the block's left reads what stands
    // beside it.
    expect(summary.changedReads).toBe(2);
    expect([1, 2, 3].map((col) => engine.getRawInput(0, 1, col))).toEqual(['=C1', '=A1', '=E1']);
    expect([1, 2, 3].map((col) => engine.getEvaluatedValue(0, 1, col))).toEqual([20, 'Item', null]);
    engine.destroy();
  });

  it('are other columns for a span that reached past the block', () => {
    const engine = engineWith([
      ['Item', 'a', 'b', 'c'],
      ['Amount', '30', '10', '20'],
      ['Share', '=B2/SUM(B2:T2)', '=C2/SUM(C2:T2)', '=D2/SUM(D2:T2)'],
    ]);
    const summary = engine.sortRange(0, range(2, 3), [{ by: 1, direction: 'desc' }], undefined, ACROSS);
    // Each end of the span follows the rule for a cell: the one on a column of the block moves
    // with its formula, the one right of the block stays. The column that keeps its place keeps
    // its span.
    expect(summary.changedReads).toBe(2);
    expect(engine.getRawInput(0, 2, 3)).toBe('=D2/SUM(D2:T2)');
    expect(engine.getRawInput(0, 2, 1)).toBe('=B2/SUM(B2:T2)');
    engine.destroy();
  });

  it('are the same cells for a span with fixed columns, so there is nothing to say', () => {
    const engine = engineWith([
      ['Item', 'a', 'b', 'c'],
      ['Amount', '30', '10', '20'],
      ['Share', '=B2/SUM($B$2:$D$2)', '=C2/SUM($B$2:$D$2)', '=D2/SUM($B$2:$D$2)'],
    ]);
    expect(
      engine.sortRange(0, range(2, 3), [{ by: 1, direction: 'desc' }], undefined, ACROSS).changedReads
    ).toBe(0);
    engine.destroy();
  });
});

describe('the references of the formulas a sort from left to right carries', () => {
  it('carries them along with their columns', () => {
    const engine = engineWith([
      ['30', '=A1*2', '10', '20'],
      ['x', 'y', 'z', 'w'],
    ]);
    const summary = engine.sortRange(0, range(1, 3), [byRow(0)], false, ACROSS);
    expect(summary).toEqual({
      sortedLines: 4,
      movedLines: 4,
      headerLines: 0,
      movedFormulas: 1,
      changedReads: 0,
      footerLines: 0,
    });
    // The formula column sorts to the last position and keeps its formula; the reference
    // keeps its distance, so it still reads the value that travelled beside it.
    expect(engine.getRawInput(0, 0, 3)).toBe('=C1*2');
    expect(engine.getEvaluatedValue(0, 0, 3)).toBe(60);
    engine.destroy();
  });

  it('keep the distance to another column of the block, an edge column included', () => {
    const engine = engineWith([
      ['Item', '30', '10', '20'],
      ['Delta', '=B1-A1', '=C1-B1', '=D1-C1'],
    ]);
    // Descending: 30, 20, 10. A difference to the column before it stays one over the new order.
    const block = { start: { row: 0, col: 1 }, end: { row: 1, col: 3 } };
    const summary = engine.sortRange(0, block, [{ by: 0, direction: 'desc' }], false, ACROSS);
    expect(engine.getRawInput(0, 1, 2)).toBe('=C1-B1');
    expect(engine.getEvaluatedValue(0, 1, 2)).toBe(-10);
    expect(engine.getRawInput(0, 1, 3)).toBe('=D1-C1');
    expect(engine.getEvaluatedValue(0, 1, 3)).toBe(-10);
    // Both differences now run between other lines than before: the sort says so.
    expect(summary.changedReads).toBe(2);
    // The column that stays at the left of the block keeps its distance too, so it reads the
    // column of names beside the block. Nothing is torn and nothing is refused: the formula
    // shows what stands there.
    expect(engine.getRawInput(0, 1, 1)).toBe('=B1-A1');
    expect(engine.cellDisplay(0, 1, 1)).toBe('#VALUE!');
    engine.destroy();
  });

  it('leave the columns around the block, and other sheets, where they are', () => {
    const engine = engineWith([
      ['10', 'Item', 'b', 'a'],
      ['', 'Price', '30', '20'],
      ['', 'Fee', '=C2+A1', '=D2+A1'],
      ['', 'Ref', '', ''],
    ]);
    const second = engine.addSheet()[1].name;
    engine.setCellInput(1, 0, 0, '7');
    engine.setCellInput(0, 3, 2, `=${second}!A1`);
    engine.setCellInput(0, 3, 3, `=${second}!A1`);

    // The block starts right of the rate in column A; its first column reads as the names of the rows.
    const block = { start: { row: 0, col: 1 }, end: { row: 3, col: 3 } };
    const summary = engine.sortRange(0, block, [byRow(1)], undefined, ACROSS);
    expect(summary).toEqual({
      sortedLines: 2,
      movedLines: 2,
      headerLines: 1,
      movedFormulas: 4,
      changedReads: 0,
      footerLines: 0,
    });

    // A1 is outside the block and keeps its address; the columns of the block follow the formula.
    expect(engine.getRawInput(0, 2, 3)).toBe('=D2+A1');
    expect(engine.getEvaluatedValue(0, 2, 3)).toBe(40);
    expect(engine.getRawInput(0, 2, 2)).toBe('=C2+A1');
    expect(engine.getEvaluatedValue(0, 2, 2)).toBe(30);
    // A reference to another sheet never moves.
    expect(engine.getRawInput(0, 3, 3)).toBe(`=${second}!A1`);
    expect(engine.getEvaluatedValue(0, 3, 3)).toBe(7);
    engine.destroy();
  });

  it('read a column outside the range by its address after the sort', () => {
    const engine = engineWith([
      ['20', '30', '5'],
      ['=A1+B1', '=B1+C1', ''],
    ]);
    engine.sortRange(0, range(1, 1), [{ by: 0, direction: 'desc' }], false, ACROSS);
    // Sorts descending: 30, 20. C1 lies right of the range and keeps its address; the columns of
    // the range follow the formula.
    expect(engine.getRawInput(0, 1, 0)).toBe('=A1+C1');
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe(35);
    expect(engine.getRawInput(0, 1, 1)).toBe('=B1+C1');
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe(25);
    expect(engine.getEvaluatedValue(0, 0, 2)).toBe(5);
    engine.destroy();
  });

  it('refuse a sort that would make a formula read its own cell, and write nothing', () => {
    // `=$C2` reads the fixed column C; in column C it would read itself.
    const engine = engineWith([
      ['30', '20', '10'],
      ['=$C2', 'x', '5'],
    ]);
    engine.setCellInput(0, 9, 9, 'marker');
    const thrown = thrownBy(() => engine.sortRange(0, range(1, 2), [byRow(0)], false, ACROSS));
    expect(thrown).toBeInstanceOf(SortRefusal);
    expect((thrown as SortRefusal).cell).toBe('C2');
    expect((thrown as SortRefusal).formula).toBe('=$C2');
    // The columns are as they were, and the sort left no step: the undo takes back the marker.
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(30);
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe(5);
    engine.undo();
    expect(engine.getEvaluatedValue(0, 9, 9)).toBe(null);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(30);
    // Sorted the other way round the column keeps its place, and nothing is written.
    expect(engine.sortRange(0, range(1, 2), [{ by: 0, direction: 'desc' }], false, ACROSS)).toEqual({
      sortedLines: 3,
      movedLines: 0,
      headerLines: 0,
      movedFormulas: 0,
      changedReads: 0,
      footerLines: 0,
    });
    engine.destroy();
  });

  it('refuse a kept distance that would leave the left of the sheet, and write nothing', () => {
    // Each formula reads the column right or left of its own; no column of names stands beside the block.
    const engine = engineWith([
      ['30', '10', '20'],
      ['=B1', '=C1', '=A1'],
    ]);
    const thrown = thrownBy(() => engine.sortRange(0, range(1, 2), [byRow(0)], false, ACROSS));
    expect(thrown).toBeInstanceOf(SortRefusal);
    expect((thrown as SortRefusal).cell).toBe('B2');
    expect((thrown as SortRefusal).formula).toBe('=#REF!');
    expect(shown(engine, 1, 0, 2)).toEqual(['10', '20', '30']);
    engine.destroy();
  });
});
