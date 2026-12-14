import { describe, expect, it } from 'vitest';
import { formatEvaluatedValue } from './address';
import { WorkbookEngine } from './workbookEngine';
import { remapAddress, shiftStyles, shiftSizes } from './structure';

describe('structure remapping helpers', () => {
  it('moves styles with inserted or deleted columns', () => {
    const styles = { '0:1': { bold: true }, '3:1': { italic: true } };
    expect(shiftStyles(styles, 'col', 0, 1, 'insert')).toEqual({
      '0:2': { bold: true },
      '3:2': { italic: true },
    });
    // Both styles sit in the deleted span, so they are dropped with their cells.
    expect(shiftStyles(styles, 'col', 1, 1, 'delete')).toEqual({});
  });

  it('moves widths with inserted columns and drops widths of deleted ones', () => {
    const widths = { 1: 120, 2: 200 };
    expect(shiftSizes(widths, 1, 1, 'insert')).toEqual({ 2: 120, 3: 200 });
    expect(shiftSizes(widths, 1, 1, 'delete')).toEqual({ 1: 200 });
  });

  it('maps cursor addresses to where rows and columns land', () => {
    const addr = { row: 2, col: 1 };
    expect(remapAddress(addr, 'row', 2, 3, 'insert')).toEqual({ row: 5, col: 1 });
    expect(remapAddress(addr, 'row', 2, 3, 'delete')).toEqual({ row: 2, col: 1 });
    expect(remapAddress({ row: 5, col: 1 }, 'row', 2, 3, 'delete')).toEqual({
      row: 2,
      col: 1,
    });
  });

  it('maps column addresses when columns shift', () => {
    const addr = { row: 0, col: 2 };
    expect(remapAddress(addr, 'col', 0, 1, 'insert')).toEqual({ row: 0, col: 3 });
    expect(remapAddress(addr, 'col', 2, 1, 'delete')).toEqual({ row: 0, col: 2 });
  });
});

describe('WorkbookEngine structure operations', () => {
  it('AT-30: inserts rows and rewrites the formulas that point below them', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Struct');
    engine.setCellInput(0, 4, 0, '42');
    engine.setCellInput(0, 0, 0, '=A5');
    engine.insertRows(0, 1, 1);
    expect(engine.getRawInput(0, 0, 0)).toBe('=A6');
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(42);
    engine.destroy();
  });

  it('deletes rows and turns references to them into #REF! errors', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Struct');
    engine.setCellInput(0, 0, 0, '=A5');
    engine.deleteRows(0, 4, 1);
    const cell = engine.getEvaluatedValue(0, 0, 0);
    expect(formatEvaluatedValue(cell).isError).toBe(true);
    expect(formatEvaluatedValue(cell).display).toContain('#REF!');
    engine.destroy();
  });

  it('moves styles and column widths with an inserted column', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Struct');
    engine.updateRangeStyle(0, { start: { row: 0, col: 1 }, end: { row: 0, col: 1 } }, { bold: true });
    engine.setColumnWidth(0, 2, 200);
    engine.insertColumns(0, 0, 1);
    const sheet = engine.getSheets()[0];
    expect(sheet.styles['0:2']?.bold).toBe(true);
    expect(sheet.colWidths[3]).toBe(200);
    expect(sheet.styles['0:1']).toBeUndefined();
    engine.destroy();
  });

  it('refuses an insert that would break a sheet limit and leaves the sheet as it was', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Struct');
    engine.setCellInput(0, 0, 0, 'keep');
    expect(() => engine.insertRows(0, 0, 20000)).toThrow(/supported per sheet/);
    expect(engine.getRawInput(0, 0, 0)).toBe('keep');
    engine.destroy();
  });

  it('keeps at least one row and one column when everything is selected for deletion', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Struct');
    engine.setCellInput(0, 0, 0, '1');
    engine.setCellInput(0, 1, 0, '2');
    engine.setCellInput(0, 2, 0, '3');
    engine.setCellInput(0, 2, 1, 'x');
    engine.setCellInput(0, 2, 2, 'y');
    engine.deleteRows(0, 0, 3);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(3);
    expect(engine.getEvaluatedValue(0, 0, 2)).toBe('y');
    expect(engine.contentSize(0).rows).toBe(1);
    engine.deleteColumns(0, 0, 3);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe('y');
    expect(engine.contentSize(0).cols).toBe(1);
    engine.destroy();
  });

  it('takes a structural step back with the rest of the history', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Struct');
    engine.setCellInput(0, 0, 0, 'first');
    engine.setCellInput(0, 1, 0, 'second');
    engine.insertRows(0, 0, 1);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBeNull();
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe('first');
    expect(engine.getEvaluatedValue(0, 2, 0)).toBe('second');
    // The structural step is a step of the history, so it can be taken back.
    expect(engine.canUndo()).toBe(true);
    engine.undo();
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe('first');
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe('second');
    engine.destroy();
  });
});
