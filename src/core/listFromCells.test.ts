import { describe, expect, it } from 'vitest';
import { listFromCellValues } from './sortLists';
import { takeListFromCells } from './listFromCells';
import type { CellRange } from '../types/grid';

/** Reads the values of a sheet of rows as a sheet would hold them. */
function sheetOf(rows: unknown[][]): (row: number, col: number) => unknown {
  return (row: number, col: number) => rows[row][col];
}

const COLUMN: CellRange = { start: { row: 0, col: 0 }, end: { row: 2, col: 0 } };

describe('a list taken from the cells of a range', () => {
  it('takes the text of the cells and leaves the rest out', () => {
    const sheet = sheetOf([
      [' Low ', 42, true],
      ['Low', { error: '#REF!' }, ''],
      ['Medium', 7, 'High'],
    ]);
    const taken = takeListFromCells(sheet, { rows: 50, cols: 16 }, COLUMN);
    expect(taken).toEqual({ ok: true, entries: ['Low', 'Medium'], leftOut: 0 });
  });

  it('refuses a range that is no line of the sheet', () => {
    const sheet = sheetOf([['Low', 'High', 'Done']]);
    const taken = takeListFromCells(sheet, { rows: 50, cols: 16 }, {
      start: { row: 0, col: 0 },
      end: { row: 1, col: 1 },
    });
    expect(taken).toEqual({ ok: false, why: 'line' });
  });

  it('refuses a range that lies outside the sheet', () => {
    const sheet = sheetOf([['Low'], ['High']]);
    const taken = takeListFromCells(sheet, { rows: 2, cols: 1 }, {
      start: { row: 0, col: 0 },
      end: { row: 5, col: 0 },
    });
    expect(taken).toEqual({ ok: false, why: 'outside' });
  });

  it('refuses a range when there is no sheet', () => {
    const taken = takeListFromCells(sheetOf([['x']]), undefined, COLUMN);
    expect(taken).toEqual({ ok: false, why: 'outside' });
  });

  it('reads the values one by one, the way listFromCellValues keeps them', () => {
    expect(listFromCellValues(['a', 5, '', true, 'a', null])).toEqual({
      entries: ['a'],
      leftOut: 2,
    });
    expect(listFromCellValues(['b', ' c ', 'C'])).toEqual({ entries: ['b', 'c'], leftOut: 0 });
  });
});
