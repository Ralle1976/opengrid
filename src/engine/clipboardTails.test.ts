import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';

const cell = (row: number, col: number) => ({ start: { row, col }, end: { row, col } });
const block = (minRow: number, maxRow: number, minCol: number, maxCol: number) => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});
/** Where a paste or a move lands: the bounds the engine's paste takes. */
const at = (minRow: number, maxRow: number, minCol: number, maxCol: number) => ({
  minRow,
  maxRow,
  minCol,
  maxCol,
});
/** The sentence a refusal said, or '' when the operation went through. */
const refusalOf = (run: () => void): string => {
  try {
    run();
    return '';
  } catch (error) {
    return (error as Error).message;
  }
};

// The one sentence a paste over a merged cell says, whatever carried it.
const MERGE_REFUSAL = 'Pasting over a merged cell is not supported. Unmerge it first.';

describe('clipboard tails: paste over a merged cell', () => {
  const engineOverMerge = () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('A');
    engine.setCellInput(0, 0, 0, 'val');
    engine.mergeRange(0, block(4, 4, 5, 6));
    return engine;
  };
  const target = at(4, 4, 5, 5);

  it('a copy pasted over a merged cell is refused with the paste sentence', () => {
    const engine = engineOverMerge();
    const payload = engine.copyPayload(0, cell(0, 0));
    expect(refusalOf(() => engine.pastePayload(0, target, payload))).toBe(MERGE_REFUSAL);
    engine.destroy();
  });

  it('a cut pasted over a merged cell says exactly the same sentence', () => {
    const engine = engineOverMerge();
    const payload = engine.copyPayload(0, cell(0, 0));
    expect(refusalOf(() => engine.movePayload(0, target, payload, 0, cell(0, 0)))).toBe(MERGE_REFUSAL);
    engine.destroy();
  });

  it('a cut pasted as values over a merged cell says exactly the same sentence', () => {
    const engine = engineOverMerge();
    const payload = engine.copyPayload(0, cell(0, 0));
    expect(
      refusalOf(() => engine.movePayload(0, target, payload, 0, cell(0, 0), { mode: 'values', transpose: false }))
    ).toBe(MERGE_REFUSAL);
    engine.destroy();
  });

  it('a cut pasted as formats over a merged cell says exactly the same sentence', () => {
    const engine = engineOverMerge();
    const payload = engine.copyPayload(0, cell(0, 0));
    expect(
      refusalOf(() => engine.movePayload(0, target, payload, 0, cell(0, 0), { mode: 'formats', transpose: false }))
    ).toBe(MERGE_REFUSAL);
    engine.destroy();
  });
});

describe('clipboard tails: fill beside and into a standing cut', () => {
  const engineWithCut = () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('B');
    engine.setCellInput(0, 0, 0, '10');
    engine.setCellInput(0, 1, 0, '20');
    return engine;
  };

  it('a fill beside the source leaves the cut standing', () => {
    const engine = engineWithCut();
    const payload = engine.copyPayload(0, block(0, 1, 0, 0));
    engine.fillRange(0, block(0, 1, 0, 0), block(2, 3, 0, 0));
    expect(engine.sourceHoldsCopy(0, block(0, 1, 0, 0), payload)).toBe(true);
    engine.destroy();
  });

  it('a fill that writes into the source ends the cut', () => {
    const engine = engineWithCut();
    const payload = engine.copyPayload(0, block(0, 1, 0, 0));
    // Ctrl+D over the band A1:A2: the top row A1 extends over A2, which the cut holds.
    engine.fillRange(0, block(0, 0, 0, 0), block(1, 1, 0, 0));
    expect(engine.sourceHoldsCopy(0, block(0, 1, 0, 0), payload)).toBe(false);
    expect(engine.getRawInput(0, 1, 0)).toBe('10');
    engine.destroy();
  });

  it('a move after a neighbouring fill takes the whole block, never a part of it', () => {
    const engine = engineWithCut();
    const payload = engine.copyPayload(0, block(0, 1, 0, 0));
    engine.fillRange(0, block(0, 1, 0, 0), block(2, 3, 0, 0));
    engine.movePayload(0, at(5, 6, 1, 1), payload, 0, block(0, 1, 0, 0));
    expect([engine.getRawInput(0, 5, 1), engine.getRawInput(0, 6, 1)]).toEqual(['10', '20']);
    expect([engine.getRawInput(0, 0, 0), engine.getRawInput(0, 1, 0)]).toEqual(['', '']);
    expect([engine.getRawInput(0, 2, 0), engine.getRawInput(0, 3, 0)]).toEqual(['30', '40']);
    engine.destroy();
  });

  it('the fill and the later move are two clear steps of the history', () => {
    const engine = engineWithCut();
    const payload = engine.copyPayload(0, block(0, 1, 0, 0));
    engine.fillRange(0, block(0, 1, 0, 0), block(2, 3, 0, 0));
    engine.movePayload(0, at(5, 6, 1, 1), payload, 0, block(0, 1, 0, 0));
    engine.undo();
    expect([engine.getRawInput(0, 0, 0), engine.getRawInput(0, 1, 0)]).toEqual(['10', '20']);
    expect(engine.getRawInput(0, 5, 1)).toBe('');
    engine.undo();
    expect([engine.getRawInput(0, 2, 0), engine.getRawInput(0, 3, 0)]).toEqual(['', '']);
    engine.destroy();
  });
});

describe('clipboard tails: a cut of cells that hold only a look', () => {
  it('the look moves and the source is left plain, and a step back restores both', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('C');
    engine.updateRangeStyle(0, cell(0, 0), { bold: true, fillColor: 'FF0000' });
    const payload = engine.copyPayload(0, cell(0, 0));
    expect(payload.cells[0][0].raw).toBe(null);
    engine.movePayload(0, at(4, 4, 5, 5), payload, 0, cell(0, 0));
    expect(engine.getSheets()[0].styles['4:5']).toEqual({ bold: true, fillColor: 'FF0000' });
    expect(engine.getSheets()[0].styles['0:0']).toBeUndefined();
    engine.undo();
    expect(engine.getSheets()[0].styles['0:0']).toEqual({ bold: true, fillColor: 'FF0000' });
    expect(engine.getSheets()[0].styles['4:5']).toBeUndefined();
    engine.destroy();
  });

  it('a mixed cut travels whole: the styled empty cell keeps its look beside the valued ones', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('C2');
    engine.setCellInput(0, 0, 0, '5');
    engine.updateRangeStyle(0, cell(0, 1), { bold: true });
    const payload = engine.copyPayload(0, block(0, 0, 0, 1));
    engine.movePayload(0, at(3, 3, 2, 3), payload, 0, block(0, 0, 0, 1));
    expect([engine.getRawInput(0, 3, 2), engine.getRawInput(0, 3, 3)]).toEqual(['5', '']);
    expect(engine.getSheets()[0].styles['3:3']).toEqual({ bold: true });
    expect(engine.getSheets()[0].styles['3:2']).toBeUndefined();
    expect(engine.getSheets()[0].styles['0:0']).toBeUndefined();
    expect(engine.getSheets()[0].styles['0:1']).toBeUndefined();
    engine.destroy();
  });
});
