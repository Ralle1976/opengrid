import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { date1904To1900, serialToIsoDate } from '../dateFormat';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, buildXlsxBytes } from './export';
import { patchZipEntry, toBuffer } from './testFixtures';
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

  it('converts 1904-epoch dates on .xlsx import and preserves plain numbers and pure times (#31)', () => {
    expect(serialToIsoDate(date1904To1900(0))).toBe('1904-01-01');
    expect(serialToIsoDate(date1904To1900(-1460))).toBe('1900-01-01');
    expect(serialToIsoDate(date1904To1900(43904))).toBe('2024-03-15');

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      [43904, 43904.5625, 0.5625, 43904, '=A1+1', '=YEAR(A1)'],
    ]);
    ws.A1.z = 'm/d/yyyy';
    ws.B1.z = 'm/d/yyyy h:mm AM/PM';
    ws.C1.z = 'h:mm AM/PM';
    ws.E1 = { t: 'n', v: 0, f: 'A1+1' };
    ws.F1 = { t: 'n', v: 0, f: 'YEAR(A1)', z: '0' };
    XLSX.utils.book_append_sheet(wb, ws, 'Dates1904');
    const baseBytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx', cellStyles: true }) as ArrayBuffer);
    const bytes1904 = patchZipEntry(baseBytes, 'xl/workbook.xml', (xml) =>
      xml.replace('<workbookPr', '<workbookPr date1904="1"')
    );

    const parsed = parseWorkbookBuffer(toBuffer(bytes1904), 'dates_1904.xlsx');
    const engine = new WorkbookEngine('en');
    engine.loadSheets(parsed);

    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(45366);
    expect(engine.cellDisplay(0, 0, 0)).toBe('3/15/2024');
    expect(engine.getEvaluatedValue(0, 0, 1)).toBe(45366.5625);
    expect(engine.cellDisplay(0, 0, 1)).toBe('3/15/2024 1:30 PM');
    // Pure time and plain unformatted numbers keep their exact serials.
    expect(engine.getEvaluatedValue(0, 0, 2)).toBeCloseTo(0.5625, 10);
    expect(engine.cellDisplay(0, 0, 2)).toBe('1:30 PM');
    expect(engine.getEvaluatedValue(0, 0, 3)).toBe(43904);
    expect(engine.getEvaluatedValue(0, 0, 4)).toBe(45367);
    expect(engine.getEvaluatedValue(0, 0, 5)).toBe(2024);

    // Round-trip export uses standard 1900 serials and keeps the 2024 date.
    const reexported = parseWorkbookBuffer(toBuffer(buildXlsxBytes(engine, ['Dates1904'])), 'reexported.xlsx');
    expect(reexported[0].data[0][0]).toBe(45366);
    engine.destroy();
  });

  it('keeps 15-digit datetime precision so 06:30:00 does not display as 6:29 AM (#28)', () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([[45122.27083333334], [45122.27083333334]]);
    ws.A1.z = 'm/d/yyyy h:mm AM/PM';
    ws.A2.z = 'yyyy-mm-dd hh:mm:ss';
    XLSX.utils.book_append_sheet(wb, ws, 'Dates');
    const bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx', cellStyles: true }) as ArrayBuffer);

    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'datetime_precision.xlsx');
    const engine = new WorkbookEngine('en');
    engine.loadSheets(parsed);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(45122.2708333333);
    expect(engine.cellDisplay(0, 0, 0)).toBe('7/15/2023 6:30 AM');
    expect(engine.cellDisplay(0, 1, 0)).toBe('7/15/2023 6:30 AM');
    engine.setLocale('de');
    expect(engine.cellDisplay(0, 1, 0)).toBe('15.07.2023 06:30');
    engine.destroy();
  });
});
