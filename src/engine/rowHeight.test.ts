import { describe, expect, it } from 'vitest';
import { MIN_ROW_HEIGHT, ROW_HEIGHT } from './gridDefaults';
import { autoFitRowHeight } from './rowAutoFit';
import { clampRowHeight, sanitizeRowHeights } from './rowHeights';
import { WorkbookEngine } from './workbookEngine';

const engineWithRow = (): WorkbookEngine => {
  const engine = new WorkbookEngine();
  engine.initEmpty('Sheet1');
  engine.setCellInput(0, 0, 0, 'Row one');
  engine.setCellInput(0, 1, 0, 'Row two');
  engine.setCellInput(0, 2, 0, 'Row three');
  return engine;
};

describe('row heights', () => {
  it('keeps the height the user gave a row', () => {
    const engine = engineWithRow();
    const sheets = engine.setRowHeight(0, 1, 64);
    expect(sheets[0].rowHeights).toEqual({ 1: 64 });
    engine.destroy();
  });

  it('stops a height at the ends of the range a row may take', () => {
    const engine = engineWithRow();
    expect(engine.setRowHeight(0, 0, 2)[0].rowHeights?.[0]).toBe(clampRowHeight(2));
    expect(engine.setRowHeight(0, 0, 5000)[0].rowHeights?.[0]).toBe(clampRowHeight(5000));
    engine.destroy();
  });

  it('writes nothing for a height that is not a number', () => {
    const engine = engineWithRow();
    const sheets = engine.setRowHeight(0, 0, Number.NaN);
    expect(sheets[0].rowHeights).toBeUndefined();
    engine.destroy();
  });

  it('takes the height back in one step of the history', () => {
    const engine = engineWithRow();
    engine.setRowHeight(0, 2, 72);
    expect(engine.canUndo()).toBe(true);
    engine.undo();
    expect(engine.getSheets()[0].rowHeights).toBeUndefined();
    engine.destroy();
  });

  it('keeps the steps of one drag as one step to undo', () => {
    const engine = engineWithRow();
    engine.setRowHeight(0, 1, 40, 'row:1:1');
    engine.setRowHeight(0, 1, 52, 'row:1:1');
    engine.setRowHeight(0, 1, 66, 'row:1:1');
    expect(engine.getSheets()[0].rowHeights?.[1]).toBe(66);
    engine.undo();
    expect(engine.getSheets()[0].rowHeights).toBeUndefined();
    engine.destroy();
  });

  it('keeps the next drag a step of its own', () => {
    const engine = engineWithRow();
    engine.setRowHeight(0, 1, 40, 'row:1:1');
    engine.setRowHeight(0, 1, 52, 'row:1:1');
    engine.setRowHeight(0, 1, 80, 'row:1:2');
    engine.undo();
    // The second drag is taken back alone; the first one still stands.
    expect(engine.getSheets()[0].rowHeights?.[1]).toBe(52);
    engine.undo();
    expect(engine.getSheets()[0].rowHeights).toBeUndefined();
    engine.destroy();
  });

  it('moves a height with the row an insert pushes back', () => {
    const engine = engineWithRow();
    engine.setRowHeight(0, 1, 60);
    engine.insertRows(0, 0, 1);
    expect(engine.getSheets()[0].rowHeights).toEqual({ 2: 60 });
    engine.destroy();
  });

  it('drops the height of a row that is deleted', () => {
    const engine = engineWithRow();
    engine.setRowHeight(0, 1, 60);
    engine.deleteRows(0, 1, 1);
    expect(engine.getSheets()[0].rowHeights).toEqual({});
    engine.destroy();
  });
});

describe('clampRowHeight', () => {
  it('falls back to the smallest row for a height that is no number', () => {
    expect(clampRowHeight(Number.NaN)).toBe(MIN_ROW_HEIGHT);
    expect(clampRowHeight(Number.POSITIVE_INFINITY)).toBe(MIN_ROW_HEIGHT);
    expect(clampRowHeight(Number.NEGATIVE_INFINITY)).toBe(MIN_ROW_HEIGHT);
  });
});

describe('sanitizeRowHeights', () => {
  it('drops a height that names no row of the sheet', () => {
    expect(sanitizeRowHeights({ 0: 40, 99: 40 }, 3)).toEqual({ 0: 40 });
  });

  it('cuts a height to the range a row may take', () => {
    expect(sanitizeRowHeights({ 0: 1 }, 3)).toEqual({ 0: clampRowHeight(1) });
  });

  it('reports nothing when no height survives', () => {
    expect(sanitizeRowHeights(undefined, 3)).toBeUndefined();
    expect(sanitizeRowHeights({ 5: 40 }, 3)).toBeUndefined();
  });
});

describe('autoFitRowHeight', () => {
  const sample = (text: string, wrap: boolean, columnWidth = 112) => ({
    text,
    numeric: false,
    wrap,
    columnWidth,
  });

  it('leaves a row of one line at the default height', () => {
    expect(autoFitRowHeight([sample('Row one', false)])).toBe(ROW_HEIGHT);
  });

  it('grows a wrapped row by the lines its text needs', () => {
    const long = 'A description that needs more than one line inside its column';
    const fitted = autoFitRowHeight([sample(long, true)]);
    expect(fitted).toBeGreaterThan(ROW_HEIGHT);
  });

  it('does not grow a row whose cells do not wrap', () => {
    const long = 'A description that needs more than one line inside its column';
    expect(autoFitRowHeight([sample(long, false)])).toBe(ROW_HEIGHT);
  });

  it('takes the tallest cell of the row', () => {
    const long = 'A description that needs a good many lines inside a narrow column of the grid';
    const one = autoFitRowHeight([sample(long, true, 70)]);
    const two = autoFitRowHeight([sample(long, true, 70), sample(long, true, 40)]);
    expect(two).toBeGreaterThanOrEqual(one);
  });
});
