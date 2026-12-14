import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';

const cell = (row: number, col: number) => ({ start: { row, col }, end: { row, col } });
const block = (minRow: number, maxRow: number, minCol: number, maxCol: number) => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});
const at = (row: number, col: number) => ({ minRow: row, maxRow: row, minCol: col, maxCol: col });

describe('a paste special', () => {
  it('writes what a formula has come to, and not the formula', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '5');
    engine.setCellInput(0, 0, 1, '=A1*2');

    const payload = engine.copyPayload(0, cell(0, 1));
    engine.pastePayload(0, at(2, 2), payload, { mode: 'values', transpose: false });

    expect(engine.getEvaluatedValue(0, 2, 2)).toBe(10);
    expect(engine.getRawInput(0, 2, 2)).not.toContain('=');
    engine.destroy();
  });

  it('leaves the look of the target alone when it writes the values', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '5');
    engine.updateRangeStyle(0, cell(0, 0), { bold: true, numFmt: 'currency' });
    engine.updateRangeStyle(0, cell(2, 2), { italic: true });

    const payload = engine.copyPayload(0, cell(0, 0));
    engine.pastePayload(0, at(2, 2), payload, { mode: 'values', transpose: false });

    const styles = engine.getSheets()[0].styles;
    expect(styles['2:2']?.bold).toBeUndefined();
    expect(styles['2:2']?.numFmt).toBeUndefined();
    expect(styles['2:2']?.italic).toBe(true);
    engine.destroy();
  });

  it('writes the look of the copy and leaves the content of the target alone', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '5');
    engine.updateRangeStyle(0, cell(0, 0), { bold: true, numFmt: 'currency' });
    engine.setCellInput(0, 2, 2, 'keep me');

    const payload = engine.copyPayload(0, cell(0, 0));
    engine.pastePayload(0, at(2, 2), payload, { mode: 'formats', transpose: false });

    expect(engine.getEvaluatedValue(0, 2, 2)).toBe('keep me');
    const styles = engine.getSheets()[0].styles;
    expect(styles['2:2']?.bold).toBe(true);
    expect(styles['2:2']?.numFmt).toBe('currency');
    engine.destroy();
  });

  it('mirrors the copy: a row becomes a column', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '1');
    engine.setCellInput(0, 0, 1, '2');
    engine.setCellInput(0, 1, 0, '3');
    engine.setCellInput(0, 1, 1, '4');

    const payload = engine.copyPayload(0, block(0, 1, 0, 1));
    engine.pastePayload(0, at(3, 0), payload, { mode: 'all', transpose: true });

    expect(engine.getEvaluatedValue(0, 3, 0)).toBe(1);
    expect(engine.getEvaluatedValue(0, 4, 0)).toBe(2);
    expect(engine.getEvaluatedValue(0, 3, 1)).toBe(3);
    expect(engine.getEvaluatedValue(0, 4, 1)).toBe(4);
    engine.destroy();
  });

  it('mirrors a block that is not square', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    // Three rows of two columns.
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 2; col++) {
        engine.setCellInput(0, row, col, String(row * 2 + col));
      }
    }

    const payload = engine.copyPayload(0, block(0, 2, 0, 1));
    engine.pastePayload(0, at(5, 0), payload, { mode: 'all', transpose: true });

    // Two rows of three columns now.
    expect(engine.getEvaluatedValue(0, 5, 0)).toBe(0);
    expect(engine.getEvaluatedValue(0, 5, 1)).toBe(2);
    expect(engine.getEvaluatedValue(0, 5, 2)).toBe(4);
    expect(engine.getEvaluatedValue(0, 6, 0)).toBe(1);
    expect(engine.getEvaluatedValue(0, 6, 1)).toBe(3);
    expect(engine.getEvaluatedValue(0, 6, 2)).toBe(5);
    engine.destroy();
  });

  it('mirrors the reference of a formula with it', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '5');
    engine.setCellInput(0, 0, 1, '=A1*2');

    const payload = engine.copyPayload(0, block(0, 0, 0, 1));
    engine.pastePayload(0, at(2, 0), payload, { mode: 'all', transpose: true });

    // The formula now stands below its value, and reads the cell it was mirrored to.
    expect(engine.getRawInput(0, 3, 0)).toBe('=A3*2');
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe(10);
    engine.destroy();
  });

  it('takes a paste special back with one step', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '7');
    engine.updateRangeStyle(0, cell(0, 0), { bold: true });

    const payload = engine.copyPayload(0, cell(0, 0));
    engine.pastePayload(0, at(2, 2), payload, { mode: 'all', transpose: false });
    expect(engine.getEvaluatedValue(0, 2, 2)).toBe(7);

    engine.undo();
    expect(engine.getEvaluatedValue(0, 2, 2)).toBeNull();
    expect(engine.getSheets()[0].styles['2:2']).toBeUndefined();
    engine.destroy();
  });

  it('refuses a paste special over a merged cell and writes nothing', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '7');
    engine.mergeRange(0, block(2, 2, 2, 3));

    const payload = engine.copyPayload(0, cell(0, 0));
    expect(() =>
      engine.pastePayload(0, at(2, 2), payload, { mode: 'all', transpose: false })
    ).toThrow(/merged/i);
    expect(engine.getEvaluatedValue(0, 2, 2)).toBeNull();
    engine.destroy();
  });

  it('writes the values of a mirror without the formulas', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '5');
    engine.setCellInput(0, 0, 1, '=A1*2');

    const payload = engine.copyPayload(0, block(0, 0, 0, 1));
    engine.pastePayload(0, at(2, 0), payload, { mode: 'values', transpose: true });

    expect(engine.getEvaluatedValue(0, 2, 0)).toBe(5);
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe(10);
    expect(engine.getRawInput(0, 3, 0)).not.toContain('=');
    engine.destroy();
  });

  it('writes a mirror once, and not over and over', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '1');
    engine.setCellInput(0, 0, 1, '2');

    const payload = engine.copyPayload(0, block(0, 0, 0, 1));
    // The target is four times the size of the mirrored block.
    engine.pastePayload(0, { minRow: 3, maxRow: 8, minCol: 0, maxCol: 3 }, payload, {
      mode: 'all',
      transpose: true,
    });

    expect(engine.getEvaluatedValue(0, 3, 0)).toBe(1);
    expect(engine.getEvaluatedValue(0, 4, 0)).toBe(2);
    // The block ends after the two mirrored cells.
    expect(engine.getEvaluatedValue(0, 5, 0)).toBeNull();
    expect(engine.getEvaluatedValue(0, 3, 1)).toBeNull();
    engine.destroy();
  });

  it('keeps a text a text, where the engine would read it as a number', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    // The cell holds the text "123", written with an apostrophe so that it stays a text.
    engine.setCellInput(0, 0, 0, "'123");
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe('123');

    const payload = engine.copyPayload(0, cell(0, 0));
    engine.pastePayload(0, at(2, 2), payload, { mode: 'all', transpose: false });

    expect(engine.getEvaluatedValue(0, 2, 2)).toBe('123');
    expect(typeof engine.getEvaluatedValue(0, 2, 2)).toBe('string');
    engine.destroy();
  });

  it('keeps a text a text when it comes from a formula', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '="123"');

    const payload = engine.copyPayload(0, cell(0, 0));
    engine.pastePayload(0, at(2, 2), payload, { mode: 'values', transpose: false });

    expect(engine.getEvaluatedValue(0, 2, 2)).toBe('123');
    expect(typeof engine.getEvaluatedValue(0, 2, 2)).toBe('string');
    engine.destroy();
  });

  it('keeps a reference outside the copied block at its distance to the formula', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '1');
    engine.setCellInput(0, 0, 1, '2');
    engine.setCellInput(0, 9, 0, '42');
    // The formula reads a cell that lies outside the copied block.
    engine.setCellInput(0, 1, 0, '=A10');

    const payload = engine.copyPayload(0, block(0, 1, 0, 1));
    engine.pastePayload(0, at(3, 0), payload, { mode: 'all', transpose: true });

    // A2 lands at B4, so its reference keeps its distance: the cell nine rows below it.
    expect(engine.getRawInput(0, 3, 1)).toBe('=B12');
    engine.destroy();
  });

  it('mirrors kept-row references across hidden filter gaps on transpose paste', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '10');
    engine.setCellInput(0, 1, 0, '20');
    engine.setCellInput(0, 2, 0, '30');
    engine.setCellInput(0, 0, 1, '=A1*2');
    engine.setCellInput(0, 2, 1, '=A3*2');
    engine.setAutoFilter(0, { minRow: 0, maxRow: 2, minCol: 0, maxCol: 1 });
    engine.setColumnFilterValues(0, 0, ['10', '30']);

    const payload = engine.copyPayload(0, block(0, 2, 0, 1));
    expect(payload.originRows).toEqual([0, 2]);
    engine.pastePayload(0, at(5, 0), payload, { mode: 'all', transpose: true });

    expect(engine.getEvaluatedValue(0, 5, 0)).toBe(10);
    expect(engine.getEvaluatedValue(0, 5, 1)).toBe(30);
    expect(engine.getRawInput(0, 6, 0)).toBe('=A6*2');
    expect(engine.getRawInput(0, 6, 1)).toBe('=B6*2');
    expect(engine.getEvaluatedValue(0, 6, 1)).toBe(60);
    engine.destroy();
  });
});
