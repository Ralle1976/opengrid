import { describe, expect, it } from 'vitest';
import { buildOdsBytes, buildXlsxBytes, parseWorkbookBuffer } from './io';
import { toBuffer } from './io/testFixtures';
import { WorkbookEngine } from './workbookEngine';
import type { CellBounds, CellRange } from '../types/grid';

/**
 * A cut that carries a merged block moves the cells and the merge itself: the copy
 * holds the blocks that lie whole in the range, a cut that would tear a block is
 * refused before anything is copied, and the move takes the blocks off the source and
 * lands them at the target in the same step of the history — so one undo takes the
 * whole move back, merge and all, and the files write the merge where it landed.
 */

const block = (minRow: number, maxRow: number, minCol: number, maxCol: number): CellRange => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});

const at = (minRow: number, maxRow: number, minCol: number, maxCol: number): CellBounds => ({
  minRow,
  maxRow,
  minCol,
  maxCol,
});

/** A sheet that holds `a b / c d` in `B2:C3` with the whole block merged. */
function mergedBlock(): { engine: WorkbookEngine; source: CellRange } {
  const engine = new WorkbookEngine();
  engine.initEmpty('Cut');
  engine.setCellInput(0, 1, 1, 'a');
  engine.setCellInput(0, 1, 2, 'b');
  engine.setCellInput(0, 2, 1, 'c');
  engine.setCellInput(0, 2, 2, 'd');
  const source = block(1, 2, 1, 2);
  engine.mergeRange(0, source);
  return { engine, source };
}

describe('what a copy of a merged block holds', () => {
  it('holds the blocks that lie whole in the range, in the copy\'s own coordinates', () => {
    const { engine, source } = mergedBlock();
    const cut = engine.copyPayload(0, source);
    expect(cut.merges).toEqual([{ minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 }]);

    // A range that only takes part of the block holds none of it.
    expect(engine.copyPayload(0, block(1, 1, 1, 2)).merges).toBeUndefined();
    // A plain copy over cells without a merge holds none either.
    expect(engine.copyPayload(0, block(4, 5, 1, 2)).merges).toBeUndefined();
    engine.destroy();
  });

  it('holds none of a block whose rows the view hides', () => {
    const { engine, source } = mergedBlock();
    engine.setRowsHidden(0, [1], true);
    const cut = engine.copyPayload(0, source);
    expect(cut.merges).toBeUndefined();
    expect(cut.rows).toBe(1);
    engine.destroy();
  });
});

describe('whether a cut over merged cells is refused', () => {
  it('refuses a selection that tears a block and leaves the source standing', () => {
    const { engine } = mergedBlock();
    expect(() => engine.assertCuttable(0, block(1, 1, 1, 2))).toThrow(/whole block/);
    expect(() => engine.assertCuttable(0, block(1, 2, 1, 1))).toThrow(/whole block/);
    // The whole block and plain cells pass.
    expect(() => engine.assertCuttable(0, block(1, 2, 1, 2))).not.toThrow();
    expect(() => engine.assertCuttable(0, block(1, 2, 4, 5))).not.toThrow();
    engine.destroy();
  });

  it('refuses a whole block while one of its rows is hidden', () => {
    const { engine, source } = mergedBlock();
    engine.setRowsHidden(0, [2], true);
    expect(() => engine.assertCuttable(0, source)).toThrow(/whole block/);
    engine.destroy();
  });

  it('refuses to transpose a cut that carries a merged block', () => {
    const { engine, source } = mergedBlock();
    const payload = engine.copyPayload(0, source);
    expect(() =>
      engine.movePayload(0, at(5, 6, 5, 6), payload, 0, source, { mode: 'all', transpose: true })
    ).toThrow(/transposed/);
    // Nothing moved: the merge still stands at the source, the target stands empty.
    expect(engine.sourceHoldsCopy(0, source, payload)).toBe(true);
    expect(engine.getRawInput(0, 5, 5)).toBe('');
    engine.destroy();
  });

  it('refuses a block that would land across the frozen band\'s edge', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Cut');
    // The band freezes first, so the block can sit beside it without crossing it.
    engine.setFreezePanes(0, 0, 1);
    engine.setCellInput(0, 0, 2, 'a');
    engine.setCellInput(0, 0, 3, 'b');
    engine.setCellInput(0, 1, 2, 'c');
    engine.setCellInput(0, 1, 3, 'd');
    engine.mergeRange(0, block(0, 1, 2, 3));
    const payload = engine.copyPayload(0, block(0, 1, 2, 3));

    // The landing covers columns A:B with the first column frozen: the block would
    // straddle the band's edge, so the move refuses before anything is written.
    expect(() => engine.movePayload(0, at(2, 2, 0, 0), payload, 0, block(0, 1, 2, 3))).toThrow(
      /frozen/
    );
    expect(engine.sourceHoldsCopy(0, block(0, 1, 2, 3), payload)).toBe(true);
    expect(engine.getRawInput(0, 2, 0)).toBe('');
    engine.destroy();
  });
});

describe('how a move carries a merged block', () => {
  it('takes the merge off the source and lands it at the target whole', () => {
    const { engine, source } = mergedBlock();
    const payload = engine.copyPayload(0, source);
    const moved = engine.movePayload(0, at(5, 5, 5, 5), payload, 0, source);

    // The merge stands at the target with the anchor's value, its covered cells
    // empty, and the source stands empty and plain.
    expect(moved[0].merges).toEqual([{ minRow: 5, maxRow: 6, minCol: 5, maxCol: 6 }]);
    expect(engine.getRawInput(0, 5, 5)).toBe('a');
    expect(engine.getRawInput(0, 6, 6)).toBe('');
    expect(engine.getRawInput(0, 1, 1)).toBe('');
    expect(engine.getRawInput(0, 2, 2)).toBe('');

    // The cells between the source and the landing stand untouched.
    expect(engine.getRawInput(0, 3, 3)).toBe('');
    engine.destroy();
  });

  it('takes the merge along when the landing is on another sheet', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'Cut', data: [['', 'a', 'b'], ['', 'c', 'd']] },
      { name: 'Land', data: [] },
    ]);
    const source = block(0, 1, 1, 2);
    engine.mergeRange(0, source);
    const payload = engine.copyPayload(0, source);
    const moved = engine.movePayload(1, at(3, 3, 1, 1), payload, 0, source);

    expect(moved[1].merges).toEqual([{ minRow: 3, maxRow: 4, minCol: 1, maxCol: 2 }]);
    expect(moved[0].merges).toEqual([]);
    expect(engine.getRawInput(0, 0, 1)).toBe('');
    expect(engine.getRawInput(1, 3, 1)).toBe('a');
    engine.destroy();
  });

  it('takes one undo back whole and one redo forward again', () => {
    const { engine, source } = mergedBlock();
    const payload = engine.copyPayload(0, source);
    engine.movePayload(0, at(5, 5, 5, 5), payload, 0, source);

    // One undo brings the merge and its cells home; the landing stands empty and plain.
    engine.undo();
    const home = engine.copyPayload(0, source);
    expect(home.merges).toEqual([{ minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 }]);
    expect(home.cells[0][0].raw).toBe('a');
    expect(engine.getRawInput(0, 5, 5)).toBe('');
    expect(engine.copyPayload(0, block(5, 6, 5, 6)).merges).toBeUndefined();

    // One redo moves the block away again, merge and all.
    engine.redo();
    const away = engine.copyPayload(0, block(5, 6, 5, 6));
    expect(away.merges).toEqual([{ minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 }]);
    expect(away.cells[0][0].raw).toBe('a');
    expect(engine.getRawInput(0, 1, 1)).toBe('');
    expect(engine.copyPayload(0, source).merges).toBeUndefined();
    engine.destroy();
  });

  it('lets a formula beside the move follow its read into the merged block', () => {
    const { engine, source } = mergedBlock();
    engine.setCellInput(0, 4, 1, '=B2*2');
    const payload = engine.copyPayload(0, source);
    engine.movePayload(0, at(5, 5, 5, 5), payload, 0, source);

    // The formula read the block's anchor; the anchor moved, so the read follows it.
    expect(engine.getRawInput(0, 4, 1)).toBe('=F6*2');
    engine.destroy();
  });

  it('writes the merge where it landed into a .xlsx and an .ods', () => {
    const { engine, source } = mergedBlock();
    const payload = engine.copyPayload(0, source);
    engine.movePayload(0, at(5, 5, 5, 5), payload, 0, source);

    for (const [bytes, filename] of [
      [buildXlsxBytes(engine, ['Cut']), 'moved.xlsx'],
      [buildOdsBytes(engine, ['Cut']), 'moved.ods'],
    ] as const) {
      const [sheet] = parseWorkbookBuffer(toBuffer(bytes), filename);
      expect(sheet.merges, filename).toEqual([{ minRow: 5, maxRow: 6, minCol: 5, maxCol: 6 }]);
      // The anchor's value stands at the target; the source holds nothing to read.
      expect(sheet.data?.[5]?.[5], filename).toBe('a');
      expect(sheet.data?.[1]?.[1] ?? null, filename).toBeNull();
    }
    engine.destroy();
  });
});

describe('whether a standing cut survives changes to its merged source', () => {
  it('breaks when the block is unmerged by hand', () => {
    const { engine, source } = mergedBlock();
    const payload = engine.copyPayload(0, source);
    expect(engine.sourceHoldsCopy(0, source, payload)).toBe(true);

    engine.unmergeRange(0, source);
    expect(engine.sourceHoldsCopy(0, source, payload)).toBe(false);
    engine.destroy();
  });
});
