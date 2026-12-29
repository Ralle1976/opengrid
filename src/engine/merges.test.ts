import { beforeEach, describe, expect, it } from 'vitest';
import {
  addMerge,
  coveringRect,
  coveredCells,
  rectOfRange,
  removeMerges,
  sanitizeMerges,
  shiftMerges,
} from './merges';
import { WorkbookEngine } from './workbookEngine';
import type { CellRange, SheetMeta } from '../types/grid';

const sheet: SheetMeta = {
  id: 's1',
  name: 'Sheet1',
  styles: {},
  colWidths: {},
  frozenRows: 0,
  frozenCols: 0,
  merges: [],
  rows: 50,
  cols: 16,
};

const range = (r1: number, c1: number, r2: number, c2: number): CellRange =>
  ({ start: { row: r1, col: c1 }, end: { row: r2, col: c2 } });

beforeEach(() => {
  sheet.merges = [];
  sheet.frozenRows = 0;
  sheet.frozenCols = 0;
});

describe('addMerge guards', () => {
  it('stores the block and reports it as the merge that was added', () => {
    const rect = addMerge(sheet, range(2, 3, 4, 5));
    expect(rect).toEqual({ minRow: 2, maxRow: 4, minCol: 3, maxCol: 5 });
    expect(sheet.merges).toEqual([{ minRow: 2, maxRow: 4, minCol: 3, maxCol: 5 }]);
  });

  it('clips a selection that reaches past the grid', () => {
    expect(rectOfRange(range(40, 10, 99, 99), sheet)).toEqual({
      minRow: 40,
      maxRow: 49,
      minCol: 10,
      maxCol: 15,
    });
  });

  it('refuses a single cell', () => {
    expect(() => addMerge(sheet, range(0, 0, 0, 0))).toThrow('at least two cells');
  });

  it('treats a second merge of the same block as a no-op', () => {
    addMerge(sheet, range(0, 0, 1, 1));
    expect(addMerge(sheet, range(1, 1, 0, 0))).toBeNull();
    expect(sheet.merges).toHaveLength(1);
  });

  it('refuses to overlap a different block', () => {
    addMerge(sheet, range(0, 0, 1, 1));
    expect(() => addMerge(sheet, range(1, 1, 2, 2))).toThrow('overlaps an already merged cell');
  });

  it('refuses a block that would cross the frozen band edge', () => {
    sheet.frozenRows = 1;
    expect(() => addMerge(sheet, range(0, 0, 1, 1))).toThrow('frozen rows');
    sheet.frozenRows = 0;
    sheet.frozenCols = 1;
    expect(() => addMerge(sheet, range(0, 0, 1, 1))).toThrow('frozen columns');
  });
});

describe('removeMerges and lookups', () => {
  it('removes every block the selection touches and keeps the rest', () => {
    const kept = { minRow: 10, maxRow: 10, minCol: 5, maxCol: 6 };
    sheet.merges = [
      { minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 },
      { minRow: 3, maxRow: 3, minCol: 2, maxCol: 4 },
      kept,
    ];
    const removed = removeMerges(sheet, range(1, 1, 3, 3));
    expect(removed).toEqual([
      { minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 },
      { minRow: 3, maxRow: 3, minCol: 2, maxCol: 4 },
    ]);
    expect(sheet.merges).toEqual([kept]);
  });

  it('finds a block by any of its cells, covered ones included', () => {
    const merges = [{ minRow: 2, maxRow: 4, minCol: 3, maxCol: 5 }];
    expect(coveringRect(merges, 3, 4)).toEqual(merges[0]);
    expect(coveringRect(merges, 2, 3)).toEqual(merges[0]);
    expect(coveringRect(merges, 0, 0)).toBeUndefined();
    expect(coveringRect(undefined, 3, 4)).toBeUndefined();
  });

  it('lists every covered cell but the anchor', () => {
    expect(coveredCells({ minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 })).toEqual([
      { row: 0, col: 1 },
      { row: 1, col: 0 },
      { row: 1, col: 1 },
    ]);
    expect(coveredCells({ minRow: 1, maxRow: 1, minCol: 2, maxCol: 3 })).toEqual([
      { row: 1, col: 3 },
    ]);
  });
});

describe('shiftMerges', () => {
  const block = { minRow: 2, maxRow: 4, minCol: 1, maxCol: 3 };

  it('grows a block when rows are inserted inside it', () => {
    expect(shiftMerges([block], 'row', 3, 2, 'insert')).toEqual([
      { minRow: 2, maxRow: 6, minCol: 1, maxCol: 3 },
    ]);
  });

  it('moves a block down when rows are inserted above it', () => {
    expect(shiftMerges([block], 'row', 0, 1, 'insert')).toEqual([
      { minRow: 3, maxRow: 5, minCol: 1, maxCol: 3 },
    ]);
  });

  it('shrinks a block when rows inside it are deleted', () => {
    expect(shiftMerges([block], 'row', 3, 1, 'delete')).toEqual([
      { minRow: 2, maxRow: 3, minCol: 1, maxCol: 3 },
    ]);
  });

  it('drops a block that a deletion shrinks to a single cell', () => {
    expect(shiftMerges([{ minRow: 2, maxRow: 2, minCol: 1, maxCol: 2 }], 'col', 2, 1, 'delete')).toEqual([]);
  });

  it('drops a block fully inside the deleted span', () => {
    expect(shiftMerges([block], 'row', 2, 10, 'delete')).toEqual([]);
  });

  it('shifts columns the same way', () => {
    expect(shiftMerges([block], 'col', 1, 1, 'insert')).toEqual([
      { minRow: 2, maxRow: 4, minCol: 2, maxCol: 4 },
    ]);
  });
});

describe('sanitizeMerges', () => {
  it('keeps sound blocks and drops garbage without throwing', () => {
    expect(
      sanitizeMerges(
        [
          { minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 },
          null,
          'nope',
          { minRow: -1, maxRow: 1, minCol: 0, maxCol: 1 },
          { minRow: 5, maxRow: 5, minCol: 0, maxCol: 0 },
          { minRow: 1.5, maxRow: 2, minCol: 0, maxCol: 1 },
        ],
        sheet
      )
    ).toEqual([{ minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 }]);
  });

  it('clips blocks that reach past the grid', () => {
    expect(sanitizeMerges([{ minRow: 45, maxRow: 90, minCol: 10, maxCol: 20 }], sheet)).toEqual([
      { minRow: 45, maxRow: 49, minCol: 10, maxCol: 15 },
    ]);
  });

  it('drops the later of two overlapping blocks', () => {
    expect(
      sanitizeMerges(
        [
          { minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 },
          { minRow: 1, maxRow: 2, minCol: 1, maxCol: 2 },
        ],
        sheet
      )
    ).toEqual([{ minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 }]);
  });

  it('leaves out blocks that would cross the frozen band edge', () => {
    expect(
      sanitizeMerges([{ minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 }], { ...sheet, frozenRows: 1 })
    ).toEqual([]);
  });
});

describe('the engine facade', () => {
  it('empties the covered cells and keeps the anchor value', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Sheet1', data: [['Head', 'x'], ['y', 'z']] }]);
    engine.mergeRange(0, range(0, 0, 1, 1));
    const meta = engine.getSheets()[0];
    expect(meta.merges).toEqual([{ minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 }]);
    // The extraction trims empty cells, so the emptied covered cells shrink the matrix away.
    expect(engine.extractSheetMatrix(0)).toEqual([['Head']]);
    engine.unmergeRange(0, range(0, 0, 0, 0));
    expect(engine.getSheets()[0].merges).toEqual([]);
    engine.destroy();
  });
});

describe('a block behind lines that were taken away', () => {
  it('moves up as a whole, and shrinks only when the lines went inside it', () => {
    const block = { minRow: 5, maxRow: 7, minCol: 0, maxCol: 1 };
    expect(shiftMerges([block], 'row', 2, 1, 'delete')).toEqual([{ minRow: 4, maxRow: 6, minCol: 0, maxCol: 1 }]);
    expect(shiftMerges([block], 'row', 0, 2, 'delete')).toEqual([{ minRow: 3, maxRow: 5, minCol: 0, maxCol: 1 }]);
    expect(shiftMerges([block], 'row', 6, 1, 'delete')).toEqual([{ minRow: 5, maxRow: 6, minCol: 0, maxCol: 1 }]);
    // A span that starts in front of the block and ends inside it takes its top rows.
    expect(shiftMerges([block], 'row', 3, 3, 'delete')).toEqual([{ minRow: 3, maxRow: 4, minCol: 0, maxCol: 1 }]);
    expect(shiftMerges([block], 'row', 8, 2, 'delete')).toEqual([block]);
    // Both columns of the block gone, the block is no merge any more.
    expect(shiftMerges([block], 'col', 0, 2, 'delete')).toEqual([]);
    expect(shiftMerges([block], 'col', 0, 1, 'delete')).toEqual([{ minRow: 5, maxRow: 7, minCol: 0, maxCol: 0 }]);
  });
});
