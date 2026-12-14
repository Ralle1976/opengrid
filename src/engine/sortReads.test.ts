import { describe, expect, it } from 'vitest';
import type { CellRange } from '../types/grid';
import type { SortKey } from './sort';
import { WorkbookEngine } from './workbookEngine';

/**
 * A formula a sort carries keeps the distance to the rows it reads, so a formula that read
 * another row of the block reads another row of the table afterwards. The sort counts those
 * formulas, and the interface says so.
 */

const ASC: SortKey = { by: 0, direction: 'asc' };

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

describe('the rows a carried formula reads after the sort', () => {
  it('are its own row still, so there is nothing to say', () => {
    const engine = engineWith([
      ['Item', 'Amount', 'Twice'],
      ['c', '30', '=B2*2'],
      ['a', '10', '=B3*2'],
      ['b', '20', '=B4*2'],
    ]);
    const summary = engine.sortRange(0, range(3, 2), [{ by: 1, direction: 'asc' }]);
    expect(summary.changedReads).toBe(0);
    expect([1, 2, 3].map((row) => engine.getEvaluatedValue(0, row, 2))).toEqual([20, 40, 60]);
    engine.destroy();
  });

  it('are other rows for a formula that reads another row of the block, and the sort counts it', () => {
    const engine = engineWith([
      ['Item', 'Reads'],
      ['30', '=A3'],
      ['10', '=A4'],
      ['20', '=A2'],
    ]);
    const summary = engine.sortRange(0, range(3, 1), [ASC]);
    // The row that stays where it is reads the row that took the place of the one it read.
    expect(summary.changedReads).toBe(2);
    expect([1, 2, 3].map((row) => engine.getRawInput(0, row, 1))).toEqual(['=A3', '=A1', '=A5']);
    expect([1, 2, 3].map((row) => engine.getEvaluatedValue(0, row, 1))).toEqual([20, 'Item', null]);
    engine.destroy();
  });

  it('are other rows for a span that reached past the block', () => {
    const engine = engineWith([
      ['Item', 'Amount', 'Share'],
      ['a', '30', '=B2/SUM(B2:B20)'],
      ['b', '10', '=B3/SUM(B3:B20)'],
      ['c', '20', '=B4/SUM(B4:B20)'],
    ]);
    const summary = engine.sortRange(0, range(3, 2), [{ by: 1, direction: 'desc' }]);
    // Each end of the span follows the rule for a cell: the one on a row of the block moves
    // with its formula, the one below the block stays. The row that keeps its place keeps
    // its span.
    expect(summary.changedReads).toBe(2);
    expect(engine.getRawInput(0, 3, 2)).toBe('=B4/SUM(B4:B20)');
    expect(engine.getRawInput(0, 1, 2)).toBe('=B2/SUM(B2:B20)');
    engine.destroy();
  });

  it('are the same cells for a span with fixed rows, so there is nothing to say', () => {
    const engine = engineWith([
      ['Item', 'Amount', 'Share'],
      ['a', '30', '=B2/SUM($B$2:$B$4)'],
      ['b', '10', '=B3/SUM($B$2:$B$4)'],
      ['c', '20', '=B4/SUM($B$2:$B$4)'],
    ]);
    expect(engine.sortRange(0, range(3, 2), [{ by: 1, direction: 'desc' }]).changedReads).toBe(0);
    engine.destroy();
  });
});
