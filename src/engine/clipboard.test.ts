import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';

const cell = (row: number, col: number) => ({ start: { row, col }, end: { row, col } });
const block = (minRow: number, maxRow: number, minCol: number, maxCol: number) => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});

describe('the clipboard of the grid', () => {
  it('keeps a formula a formula and moves its reference with it', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '5');
    engine.setCellInput(0, 0, 1, '=A1*2');

    const payload = engine.copyPayload(0, cell(0, 1));
    expect(payload.cells[0][0].raw).toBe('=A1*2');

    engine.pastePayload(0, { minRow: 2, minCol: 2, maxRow: 2, maxCol: 2 }, payload);
    // The reference follows the paste: what read A1 reads the cell that is one row
    // and one column further, the way a spreadsheet moves a reference.
    expect(engine.getRawInput(0, 2, 2)).toBe('=B3*2');
    engine.destroy();
  });

  it('brings the look of the source with it', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '5');
    engine.updateRangeStyle(0, cell(0, 0), { bold: true, numFmt: 'currency' });

    const payload = engine.copyPayload(0, cell(0, 0));
    engine.pastePayload(0, { minRow: 1, minCol: 1, maxRow: 1, maxCol: 1 }, payload);
    expect(engine.getSheets()[0].styles['1:1']?.bold).toBe(true);
    expect(engine.getSheets()[0].styles['1:1']?.numFmt).toBe('currency');
    engine.destroy();
  });

  it('lays one copied cell over a range', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, '7');

    const payload = engine.copyPayload(0, cell(0, 0));
    engine.pastePayload(0, { minRow: 1, minCol: 1, maxRow: 3, maxCol: 2 }, payload);
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe(7);
    expect(engine.getEvaluatedValue(0, 2, 1)).toBe(7);
    expect(engine.getEvaluatedValue(0, 3, 1)).toBe(7);
    expect(engine.getEvaluatedValue(0, 3, 2)).toBe(7);
    engine.destroy();
  });

  it('takes a paste of a block back with one step', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, 'a');
    engine.setCellInput(0, 1, 0, 'b');

    const payload = engine.copyPayload(0, block(0, 1, 0, 0));
    engine.pastePayload(0, { minRow: 3, minCol: 0, maxRow: 3, maxCol: 0 }, payload);
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe('a');
    expect(engine.getEvaluatedValue(0, 4, 0)).toBe('b');

    engine.undo();
    expect(engine.getEvaluatedValue(0, 3, 0)).toBeNull();
    expect(engine.getEvaluatedValue(0, 4, 0)).toBeNull();
    engine.destroy();
  });

  it('still reads the text of a copy for other programs', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, 'a');
    engine.setCellInput(0, 0, 1, 'b');
    expect(engine.copyRangeAsTsv(0, block(0, 0, 0, 1))).toBe('a\tb');
    engine.destroy();
  });

  it('leaves the rows a filter hides out of the payload, as it does out of the text', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, 'North');
    engine.setCellInput(0, 1, 0, 'South');
    engine.setCellInput(0, 2, 0, 'East');
    engine.setAutoFilter(0, { minRow: 0, maxRow: 2, minCol: 0, maxCol: 0 });
    engine.setColumnFilterValues(0, 0, ['North', 'East']);

    const payload = engine.copyPayload(0, block(0, 2, 0, 0));
    expect(payload.rows).toBe(2);
    expect(payload.cells.map((row) => row[0].raw)).toEqual(['North', 'East']);
    // The payload and the text hold the same rows.
    expect(engine.copyRangeAsTsv(0, block(0, 2, 0, 0))).toBe('North\nEast');
    engine.destroy();
  });

  it('leaves a row hidden by hand out of the payload as well', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, 'a');
    engine.setCellInput(0, 1, 0, 'b');
    engine.setCellInput(0, 2, 0, 'c');
    engine.setRowsHidden(0, [1], true);

    const payload = engine.copyPayload(0, block(0, 2, 0, 0));
    expect(payload.rows).toBe(2);
    expect(payload.cells.map((row) => row[0].raw)).toEqual(['a', 'c']);
    engine.destroy();
  });

  it('writes nothing when the copy holds no visible row, and the cut clears only the shown', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Paste');
    engine.setCellInput(0, 0, 0, 'a');
    engine.setCellInput(0, 1, 0, 'b');
    // A list of nothing hides every row the filter holds; its head row stays shown.
    engine.setAutoFilter(0, { minRow: 0, maxRow: 1, minCol: 0, maxCol: 0 });
    engine.setColumnFilterValues(0, 0, []);

    const payload = engine.copyPayload(0, block(1, 1, 0, 0));
    expect(payload.rows).toBe(0);

    engine.pastePayload(0, { minRow: 3, minCol: 0, maxRow: 3, maxCol: 0 }, payload);
    expect(engine.getEvaluatedValue(0, 3, 0)).toBeNull();
    // The cut clears only what is shown, and under this filter nothing stands shown.
    engine.clearRange(0, block(1, 1, 0, 0));
    expect(engine.getRawInput(0, 1, 0)).toBe('b');
    engine.destroy();
  });

  it('moves the formula of a filtered copy the way it moves on an unfiltered one', () => {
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
    expect(payload.rows).toBe(2);
    engine.pastePayload(0, { minRow: 4, minCol: 0, maxRow: 5, maxCol: 1 }, payload);
    expect(engine.getEvaluatedValue(0, 4, 0)).toBe(10);
    expect(engine.getEvaluatedValue(0, 5, 0)).toBe(30);
    // Each formula reads the row it stands in now, the way it did in the row it came from.
    expect(engine.getRawInput(0, 4, 1)).toBe('=A5*2');
    expect(engine.getRawInput(0, 5, 1)).toBe('=A6*2');
    expect(engine.getEvaluatedValue(0, 5, 1)).toBe(60);
    engine.destroy();
  });
});

describe('the move of a cut', () => {
  it('empties the source and fills the landing in one step, and takes both back with one step', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, 'a');
    engine.setCellInput(0, 1, 0, 'b');

    const payload = engine.copyPayload(0, block(0, 1, 0, 0));
    engine.movePayload(0, { minRow: 2, minCol: 2, maxRow: 3, maxCol: 2 }, payload, 0, block(0, 1, 0, 0));
    expect(engine.getRawInput(0, 2, 2)).toBe('a');
    expect(engine.getRawInput(0, 3, 2)).toBe('b');
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(null);
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe(null);

    engine.undo();
    expect(engine.getRawInput(0, 0, 0)).toBe('a');
    expect(engine.getRawInput(0, 1, 0)).toBe('b');
    expect(engine.getEvaluatedValue(0, 2, 2)).toBe(null);
    engine.destroy();
  });

  it('moves across the sheets in one step', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('One');
    engine.setCellInput(0, 0, 0, '42');
    engine.addSheet();

    const payload = engine.copyPayload(0, cell(0, 0));
    engine.movePayload(1, { minRow: 0, minCol: 0, maxRow: 0, maxCol: 0 }, payload, 0, cell(0, 0));
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(null);
    expect(engine.getRawInput(1, 0, 0)).toBe('42');

    engine.undo();
    expect(engine.getRawInput(0, 0, 0)).toBe('42');
    expect(engine.getEvaluatedValue(1, 0, 0)).toBe(null);
    engine.destroy();
  });

  it('refuses over a merged cell and leaves the source standing', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, 'keep');
    engine.mergeRange(0, block(4, 5, 0, 0));
    const undoable = engine.canUndo();

    const payload = engine.copyPayload(0, cell(0, 0));
    expect(() =>
      engine.movePayload(0, { minRow: 4, minCol: 0, maxRow: 4, maxCol: 0 }, payload, 0, cell(0, 0))
    ).toThrow();
    expect(engine.getRawInput(0, 0, 0)).toBe('keep');
    // A refused move is no step: the history has not grown by it.
    expect(engine.canUndo()).toBe(undoable);
    engine.destroy();
  });

  it('moves the values alone when the paste special asks for them', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, '3');
    engine.setCellInput(0, 1, 0, '=A1*2');

    const payload = engine.copyPayload(0, cell(1, 0));
    engine.movePayload(
      0,
      { minRow: 2, minCol: 0, maxRow: 2, maxCol: 0 },
      payload,
      0,
      cell(1, 0),
      { mode: 'values', transpose: false }
    );
    // The landing holds the number the formula evaluated to, not the formula.
    expect(engine.getEvaluatedValue(0, 2, 0)).toBe(6);
    expect(engine.getRawInput(0, 2, 0)).toBe('6');
    // The move empties the source the way a move of everything does.
    expect(engine.getEvaluatedValue(0, 1, 0)).toBeNull();
    // The move was one step: it comes apart again whole.
    engine.undo();
    expect(engine.getRawInput(0, 1, 0)).toBe('=A1*2');
    expect(engine.getEvaluatedValue(0, 2, 0)).toBeNull();
    engine.destroy();
  });

  it('moves the look alone and leaves the content of the landing standing', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, 'b');
    engine.updateRangeStyle(0, cell(0, 0), { bold: true });
    engine.setCellInput(0, 2, 0, 'keep');

    const payload = engine.copyPayload(0, cell(0, 0));
    engine.movePayload(
      0,
      { minRow: 2, minCol: 0, maxRow: 2, maxCol: 0 },
      payload,
      0,
      cell(0, 0),
      { mode: 'formats', transpose: false }
    );
    // The look moved: the landing is bold, and it kept the content it already held.
    expect(engine.getSheets()[0].styles['2:0']?.bold).toBe(true);
    expect(engine.getRawInput(0, 2, 0)).toBe('keep');
    // The move empties the source, its look included: it stands as if it had been
    // emptied before the look landed.
    expect(engine.getEvaluatedValue(0, 0, 0)).toBeNull();
    expect(engine.getSheets()[0].styles['0:0']).toBeUndefined();
    engine.undo();
    expect(engine.getRawInput(0, 0, 0)).toBe('b');
    expect(engine.getSheets()[0].styles['0:0']?.bold).toBe(true);
    expect(engine.getSheets()[0].styles['2:0']?.bold).toBeUndefined();
    engine.destroy();
  });

  it('moves mirrored when the paste special asks for the mirror', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, '1');
    engine.setCellInput(0, 0, 1, '2');

    const payload = engine.copyPayload(0, block(0, 0, 0, 1));
    engine.movePayload(
      0,
      { minRow: 3, minCol: 0, maxRow: 3, maxCol: 0 },
      payload,
      0,
      block(0, 0, 0, 1),
      { mode: 'all', transpose: true }
    );
    // The row of two became a column of two, and the source stands empty.
    expect(engine.getRawInput(0, 3, 0)).toBe('1');
    expect(engine.getRawInput(0, 4, 0)).toBe('2');
    expect(engine.getEvaluatedValue(0, 0, 0)).toBeNull();
    expect(engine.getEvaluatedValue(0, 0, 1)).toBeNull();
    engine.undo();
    expect(engine.getRawInput(0, 0, 0)).toBe('1');
    expect(engine.getEvaluatedValue(0, 3, 0)).toBeNull();
    engine.destroy();
  });
});
