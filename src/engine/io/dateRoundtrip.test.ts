import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, buildXlsxBytes } from './export';
import { parseWorkbookBuffer } from './workbookImport';

const cell = (row: number, col: number) => ({ start: { row, col }, end: { row, col } });

describe('the date format in a file', () => {
  it('holds the number of the day in a cell that is formatted as a date', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Dates');
    engine.updateRangeStyle(0, cell(0, 0), { numFmt: 'date' });
    engine.setCellInput(0, 0, 0, '2026-12-06');
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(46362);
    expect(engine.cellDisplay(0, 0, 0)).toBe('12/6/2026');
    engine.destroy();
  });

  it('travels through an .xlsx', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Dates');
    engine.updateRangeStyle(0, cell(0, 0), { numFmt: 'date' });
    engine.updateRangeStyle(0, cell(1, 0), { numFmt: 'datetime' });
    engine.setCellInput(0, 0, 0, '2026-12-06');
    engine.setCellInput(0, 1, 0, '2026-12-06');

    const bytes = buildXlsxBytes(engine, ['Dates']);
    const parsed = parseWorkbookBuffer(new Uint8Array(bytes).buffer, 'dates.xlsx');
    const fromFile = new WorkbookEngine();
    const sheets = fromFile.loadSheets(parsed);
    expect(sheets[0].styles['0:0']?.numFmt).toBe('date');
    expect(sheets[0].styles['1:0']?.numFmt).toBe('datetime');
    expect(fromFile.getEvaluatedValue(0, 0, 0)).toBe(46362);
    engine.destroy();
    fromFile.destroy();
  });

  it('travels through an .ods', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Dates');
    engine.updateRangeStyle(0, cell(0, 0), { numFmt: 'date' });
    engine.setCellInput(0, 0, 0, '2026-12-06');

    const bytes = buildOdsBytes(engine, ['Dates']);
    const parsed = parseWorkbookBuffer(new Uint8Array(bytes).buffer, 'dates.ods');
    const fromFile = new WorkbookEngine();
    const sheets = fromFile.loadSheets(parsed);
    expect(sheets[0].styles['0:0']?.numFmt).toBe('date');
    expect(fromFile.getEvaluatedValue(0, 0, 0)).toBe(46362);
    engine.destroy();
    fromFile.destroy();
  });

  it('keeps a day and a moment of the day apart in an .ods', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Dates');
    engine.updateRangeStyle(0, cell(0, 0), { numFmt: 'date' });
    engine.updateRangeStyle(0, cell(1, 0), { numFmt: 'datetime' });
    engine.setCellInput(0, 0, 0, '2026-12-06');
    engine.setCellInput(0, 1, 0, '2026-12-06');

    const bytes = buildOdsBytes(engine, ['Dates']);
    const parsed = parseWorkbookBuffer(new Uint8Array(bytes).buffer, 'dates.ods');
    const fromFile = new WorkbookEngine();
    const sheets = fromFile.loadSheets(parsed);
    // A date style that names the hours holds a moment of the day; one that does not holds a day.
    expect(sheets[0].styles['0:0']?.numFmt).toBe('date');
    expect(sheets[0].styles['1:0']?.numFmt).toBe('datetime');
    engine.destroy();
    fromFile.destroy();
  });
});
