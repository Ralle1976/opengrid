import { describe, expect, it } from 'vitest';
import { HyperFormula } from 'hyperformula';
import { formatEvaluatedValue } from './address';
import { WorkbookEngine } from './workbookEngine';
import { applyStructureOp, applyStructureRemoval, remapAddress, shiftSizes } from './structure';
import type { SheetMeta } from '../types/grid';

const meta = (rows: number, cols: number): SheetMeta => ({
  id: 'sheet-test',
  name: 'Sheet1',
  rows,
  cols,
  colWidths: {},
  styles: {},
  frozenRows: 0,
  frozenCols: 0,
  merges: [],
  conditionalFormats: [],
  charts: [],
});

describe('taking lines away at many places in one go', () => {
  it('takes the rows named, moves the others up, and rewrites the references once', () => {
    const hf = HyperFormula.buildFromArray(
      [['a'], ['b'], ['c'], ['d'], ['e'], ['f'], ['g'], ['=A7']],
      { licenseKey: 'gpl-v3' }
    );
    const sheet = meta(8, 1);
    sheet.styles = { '1:0': { bold: true }, '2:0': { italic: true }, '5:0': { bold: true } };
    sheet.comments = { '4:0': { text: 'on e' } };
    sheet.hyperlinks = { '1:0': { target: 'https://example.org' } };
    sheet.rowHeights = { 1: 30, 2: 40 };
    sheet.hiddenRows = [2];
    expect(applyStructureRemoval(hf, 0, sheet, 'row', [4, 1])).toBe(2);
    // What is left is a, c, d, f, g and the formula, which now reads the row three down.
    expect(hf.getSheetDimensions(0).height).toBe(6);
    expect(hf.getCellValue({ sheet: 0, row: 1, col: 0 })).toBe('c');
    expect(hf.getCellFormula({ sheet: 0, row: 5, col: 0 })).toBe('=A5');
    expect(hf.getCellValue({ sheet: 0, row: 5, col: 0 })).toBe('g');
    expect(sheet.styles).toEqual({ '1:0': { italic: true }, '3:0': { bold: true } });
    expect(sheet.comments).toBeUndefined();
    expect(sheet.hyperlinks).toBeUndefined();
    expect(sheet.rowHeights).toEqual({ 1: 40 });
    expect(sheet.hiddenRows).toEqual([1]);
    expect(sheet.rows).toBe(6);
    hf.destroy();
  });

  it('takes columns the same way, moving the widths with them', () => {
    const hf = HyperFormula.buildFromArray([['a', 'b', 'c', 'd']], { licenseKey: 'gpl-v3' });
    const sheet = meta(1, 4);
    sheet.colWidths = { 0: 100, 1: 120, 3: 200 };
    sheet.styles = { '0:1': { bold: true } };
    expect(applyStructureRemoval(hf, 0, sheet, 'col', [1, 2])).toBe(2);
    expect(hf.getSheetDimensions(0).width).toBe(2);
    expect(sheet.colWidths).toEqual({ 0: 100, 1: 200 });
    expect(sheet.styles).toEqual({});
    expect(sheet.cols).toBe(2);
    hf.destroy();
  });

  it('keeps the last line when every one is named, and does nothing when none is on the sheet', () => {
    const hf = HyperFormula.buildFromArray([['1'], ['2'], ['3']], { licenseKey: 'gpl-v3' });
    const sheet = meta(3, 1);
    expect(applyStructureRemoval(hf, 0, sheet, 'row', [0, 1, 2])).toBe(2);
    expect(hf.getSheetDimensions(0).height).toBe(1);
    expect(sheet.rows).toBe(1);
    expect(applyStructureRemoval(hf, 0, sheet, 'row', [9])).toBe(0);
    expect(applyStructureRemoval(hf, 0, sheet, 'row', [])).toBe(0);
    expect(sheet.rows).toBe(1);
    hf.destroy();
  });
});

describe('structure remapping helpers', () => {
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

describe('the frozen band and the print area of a sheet whose lines moved', () => {
  const setup = () => {
    const hf = HyperFormula.buildFromArray(
      Array.from({ length: 8 }, () => ['x', 'y', 'z']),
      { licenseKey: 'gpl-v3' }
    );
    const sheet = meta(8, 3);
    sheet.merges = [{ minRow: 5, maxRow: 7, minCol: 0, maxCol: 1 }];
    sheet.frozenRows = 3;
    sheet.pageSetup = {
      orientation: 'portrait',
      size: 'a4',
      top: 12,
      bottom: 12,
      left: 10,
      right: 10,
      area: { minRow: 3, maxRow: 5, minCol: 0, maxCol: 1 },
    };
    return { hf, sheet };
  };

  it('follow a row taken away in front of them: the band loses one, the area moves up, a block keeps its size', () => {
    const { hf, sheet } = setup();
    applyStructureOp(hf, 0, sheet, 'row', 'delete', 2, 1);
    expect(sheet.merges).toEqual([{ minRow: 4, maxRow: 6, minCol: 0, maxCol: 1 }]);
    expect(sheet.frozenRows).toBe(2);
    expect(sheet.pageSetup?.area).toEqual({ minRow: 2, maxRow: 4, minCol: 0, maxCol: 1 });
    hf.destroy();
  });

  it('follow a row put in in front of them', () => {
    const { hf, sheet } = setup();
    applyStructureOp(hf, 0, sheet, 'row', 'insert', 1, 2);
    expect(sheet.merges).toEqual([{ minRow: 7, maxRow: 9, minCol: 0, maxCol: 1 }]);
    expect(sheet.frozenRows).toBe(5);
    expect(sheet.pageSetup?.area).toEqual({ minRow: 5, maxRow: 7, minCol: 0, maxCol: 1 });
    hf.destroy();
  });

  it('lose a print area whose columns all went, and follow columns the other ways', () => {
    const { hf, sheet } = setup();
    sheet.frozenCols = 1;
    applyStructureOp(hf, 0, sheet, 'col', 'delete', 0, 2);
    expect(sheet.pageSetup?.area).toBeUndefined();
    expect(sheet.frozenCols).toBe(0);
    expect(sheet.merges).toEqual([]);
    hf.destroy();

    const second = setup();
    second.sheet.frozenCols = 1;
    applyStructureOp(second.hf, 0, second.sheet, 'col', 'insert', 0, 1);
    expect(second.sheet.frozenCols).toBe(2);
    expect(second.sheet.pageSetup?.area).toEqual({ minRow: 3, maxRow: 5, minCol: 1, maxCol: 2 });
    second.hf.destroy();
  });

  it('follow rows taken away at many places in one go, as the tool that removes duplicates does', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      {
        name: 'S',
        data: [
          ['h'],
          ['a'],
          ['b'],
          ['a'],
          ['c'],
          ['d'],
          ['e'],
          ['f'],
        ],
      },
    ]);
    engine.mergeRange(0, { start: { row: 5, col: 0 }, end: { row: 7, col: 0 } });
    engine.setFreezePanes(0, 3, 0);
    engine.setPageSetup(0, {
      orientation: 'portrait',
      size: 'a4',
      top: 12,
      bottom: 12,
      left: 10,
      right: 10,
      area: { minRow: 3, maxRow: 7, minCol: 0, maxCol: 0 },
    });

    expect(engine.tools.removeDuplicates(0, { start: { row: 0, col: 0 }, end: { row: 7, col: 0 } }, [0], true)).toBe(1);
    const after = engine.getSheets()[0];
    // Row 3 (the second a) went: the block that was rows 6-8 is rows 5-7 now, the band of three lost nothing in front of it,
    // and the area that reached to the last row ends one row earlier.
    expect(after.merges).toEqual([{ minRow: 4, maxRow: 6, minCol: 0, maxCol: 0 }]);
    expect(after.frozenRows).toBe(3);
    expect(after.pageSetup?.area).toEqual({ minRow: 3, maxRow: 6, minCol: 0, maxCol: 0 });
    engine.destroy();
  });
});
