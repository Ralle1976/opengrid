import { describe, expect, it } from 'vitest';
import { snapshotOfWorkbook, restoreSnapshot, ORIGIN } from '../hooks/sessionRestore';
import { WorkbookEngine } from './workbookEngine';
import type { CellRange } from '../types/grid';

const cursor = { activeSheetIndex: 0, activeCell: ORIGIN, selection: { start: ORIGIN, end: ORIGIN } as CellRange };
const whole: CellRange = { start: { row: 0, col: 0 }, end: { row: 3, col: 1 } };

function engineWithTable(): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.loadSheets([
    {
      name: 'Data',
      data: [['Region', 'Amount'], ['North', '120'], ['South', '80'], ['East', '200']],
    },
  ]);
  return engine;
}

describe('rows and columns hidden by hand live on the sheet', () => {
  it('stores the rows sorted and reads them back', () => {
    const engine = engineWithTable();
    engine.setRowsHidden(0, [2, 1], true);
    expect(engine.getSheets()[0].hiddenRows).toEqual([1, 2]);
    expect(engine.hiddenRows(0)).toEqual([1, 2]);
    expect(engine.hiddenCols(0)).toEqual([]);

    engine.setRowsHidden(0, [2], false);
    expect(engine.getSheets()[0].hiddenRows).toEqual([1]);
    engine.setRowsHidden(0, [1], false);
    expect(engine.getSheets()[0].hiddenRows).toBeUndefined();
    engine.destroy();
  });

  it('stores the columns sorted, apart from the rows', () => {
    const engine = engineWithTable();
    engine.setColsHidden(0, [1], true);
    expect(engine.getSheets()[0].hiddenCols).toEqual([1]);
    expect(engine.getSheets()[0].hiddenRows).toBeUndefined();
    engine.destroy();
  });

  it('refuses to hide the last visible row', () => {
    const engine = engineWithTable();
    const sheet = engine.getSheets()[0];
    const all = Array.from({ length: sheet.rows }, (_, index) => index);
    expect(() => engine.setRowsHidden(0, all, true)).toThrow(
      'The last visible row stays. Unhide a row first.'
    );
    engine.setRowsHidden(0, all.slice(1), true);
    expect(() => engine.setRowsHidden(0, [0], true)).toThrow(
      'The last visible row stays. Unhide a row first.'
    );
    // The refused step changed nothing.
    expect(engine.hiddenRows(0)).toEqual(all.slice(1));
    engine.destroy();
  });

  it('refuses to hide the last visible column', () => {
    const engine = engineWithTable();
    const sheet = engine.getSheets()[0];
    const all = Array.from({ length: sheet.cols }, (_, index) => index);
    expect(() => engine.setColsHidden(0, all, true)).toThrow(
      'The last visible column stays. Unhide a column first.'
    );
    engine.setColsHidden(0, all.slice(1), true);
    expect(() => engine.setColsHidden(0, [0], true)).toThrow(
      'The last visible column stays. Unhide a column first.'
    );
    engine.destroy();
  });
});

describe('hiding rows by hand is a step of the undo history', () => {
  it('undoes and redoes the hiding and the showing', () => {
    const engine = engineWithTable();
    engine.setRowsHidden(0, [1, 2], true);
    expect(engine.hiddenRows(0)).toEqual([1, 2]);
    engine.undo();
    expect(engine.hiddenRows(0)).toEqual([]);

    engine.redo();
    expect(engine.hiddenRows(0)).toEqual([1, 2]);
    engine.setRowsHidden(0, [2], false);
    engine.undo();
    expect(engine.hiddenRows(0)).toEqual([1, 2]);
    engine.destroy();
  });

  it('undoes and redoes the hiding of a column', () => {
    const engine = engineWithTable();
    engine.setColsHidden(0, [1], true);
    engine.undo();
    expect(engine.hiddenCols(0)).toEqual([]);
    engine.redo();
    expect(engine.hiddenCols(0)).toEqual([1]);
    engine.destroy();
  });
});

describe('the hidden rows of the hand and of the filter add up', () => {
  function engineWithBoth(): WorkbookEngine {
    const engine = engineWithTable();
    engine.setAutoFilter(0, { minRow: 0, maxRow: 3, minCol: 0, maxCol: 1 });
    engine.setColumnFilterValues(0, 0, ['North', 'East']);
    expect([...engine.filterHiddenRows(0)]).toEqual([2]);
    engine.setRowsHidden(0, [1], true);
    return engine;
  }

  it('counts both kinds as hidden', () => {
    const engine = engineWithBoth();
    expect(engine.effectiveHiddenRows(0)).toEqual(new Set([1, 2]));
    expect(engine.hiddenRows(0)).toEqual([1]);
    engine.destroy();
  });

  it('copies and clears only the rows both kinds leave shown', () => {
    const engine = engineWithBoth();
    // Row 1 is hidden by hand, row 2 by the filter: both stay out of the copy.
    expect(engine.copyRangeAsTsv(0, whole)).toBe('Region\tAmount\nEast\t200');
    engine.clearRange(0, whole);
    // The hidden rows keep their cells, whichever kind hid them.
    expect(engine.cellDisplay(0, 0, 0)).toBe('');
    expect(engine.cellDisplay(0, 1, 0)).toBe('North');
    expect(engine.cellDisplay(0, 2, 0)).toBe('South');
    expect(engine.cellDisplay(0, 3, 0)).toBe('');
    engine.destroy();
  });

  it('keeps the manual rows when the filter goes away', () => {
    const engine = engineWithBoth();
    engine.clearAutoFilter(0);
    expect([...engine.filterHiddenRows(0)]).toEqual([]);
    expect(engine.hiddenRows(0)).toEqual([1]);
    expect(engine.effectiveHiddenRows(0)).toEqual(new Set([1]));
    engine.destroy();
  });
});

describe('a structure change moves the hidden rows and columns along', () => {
  it('pulls the hidden rows behind an insert down', () => {
    const engine = engineWithTable();
    engine.setRowsHidden(0, [1], true);
    engine.insertRows(0, 0, 2);
    expect(engine.hiddenRows(0)).toEqual([3]);
    engine.destroy();
  });

  it('takes a hidden row inside a delete away and pulls the rest up', () => {
    const engine = engineWithTable();
    engine.setRowsHidden(0, [1, 3], true);
    engine.deleteRows(0, 1, 2);
    expect(engine.hiddenRows(0)).toEqual([1]);
    engine.destroy();
  });

  it('moves the hidden columns with a column insert', () => {
    const engine = engineWithTable();
    engine.setColsHidden(0, [1], true);
    engine.insertColumns(0, 0, 1);
    expect(engine.hiddenCols(0)).toEqual([2]);
    engine.destroy();
  });
});

describe('the hidden rows and columns survive a saved session', () => {
  it('round-trips them through a snapshot', () => {
    const engine = engineWithTable();
    engine.setRowsHidden(0, [1], true);
    engine.setColsHidden(0, [1], true);
    const snapshot = snapshotOfWorkbook(engine, cursor);

    const reopened = new WorkbookEngine();
    const sheet = restoreSnapshot(reopened, snapshot).sheets[0];
    expect(sheet.hiddenRows).toEqual([1]);
    expect(sheet.hiddenCols).toEqual([1]);
    expect(reopened.hiddenRows(0)).toEqual([1]);
    expect(reopened.hiddenCols(0)).toEqual([1]);
    engine.destroy();
    reopened.destroy();
  });

  it('opens a session saved before the hiding existed without it', () => {
    const engine = engineWithTable();
    const snapshot = snapshotOfWorkbook(engine, cursor);
    for (const sheet of snapshot.sheets) {
      delete (sheet as { hiddenRows?: unknown }).hiddenRows;
      delete (sheet as { hiddenCols?: unknown }).hiddenCols;
    }

    const reopened = new WorkbookEngine();
    const sheet = restoreSnapshot(reopened, snapshot).sheets[0];
    expect(sheet.hiddenRows).toBeUndefined();
    expect(sheet.hiddenCols).toBeUndefined();
    engine.destroy();
    reopened.destroy();
  });

  it('drops indices a tampered session claims are outside the sheet', () => {
    const engine = engineWithTable();
    const snapshot = snapshotOfWorkbook(engine, cursor);
    snapshot.sheets[0].hiddenRows = [1, 4.5, 99];

    const reopened = new WorkbookEngine();
    const sheet = restoreSnapshot(reopened, snapshot).sheets[0];
    expect(sheet.hiddenRows).toEqual([1]);
    engine.destroy();
    reopened.destroy();
  });
});
