import { describe, expect, it } from 'vitest';
import { formatEvaluatedValue } from './address';
import { WorkbookEngine } from './workbookEngine';
import {
  dateToSerial,
  formatDateTimeValue,
  formatDateValue,
  parseDateInput,
  serialToDate,
  serialToIsoDate,
} from './dateFormat';

describe('dates and currencies', () => {
  it('counts the days the way a spreadsheet counts them', () => {
    expect(serialToIsoDate(1)).toBe('1900-01-01');
    expect(serialToIsoDate(59)).toBe('1900-02-28');
    expect(serialToIsoDate(61)).toBe('1900-03-01');
    expect(serialToIsoDate(46023)).toBe('2026-01-01');
  });

  it('turns a date back into the number of its day', () => {
    expect(dateToSerial(new Date(Date.UTC(2026, 0, 1)))).toBe(46023);
    expect(dateToSerial(serialToDate(46023))).toBe(46023);
  });

  it('writes a date the way the locale writes it', () => {
    expect(formatDateValue(46023, 'en')).toBe('1/1/2026');
    expect(formatDateValue(46023, 'de')).toBe('01.01.2026');
    expect(formatDateTimeValue(46023.5, 'en')).toBe('1/1/2026 12:00 PM');
    expect(formatDateTimeValue(46023.5, 'de')).toBe('01.01.2026 12:00');
  });

  it('reads the date the user typed', () => {
    expect(parseDateInput('2026-12-06', 'en')).toBe(46362);
    expect(parseDateInput('06.12.2026', 'de')).toBe(46362);
    expect(parseDateInput('12/06/2026', 'en')).toBe(46362);
    expect(parseDateInput('2026-12-06 14:30', 'en')).toBeCloseTo(46362.6041666667, 6);
    expect(parseDateInput('not a date', 'en')).toBeNull();
    expect(parseDateInput('2026-13-06', 'en')).toBeNull();
  });

  it('shows a cell with a date format as a day', () => {
    expect(formatEvaluatedValue(46023, 'date', 'en').display).toBe('1/1/2026');
    expect(formatEvaluatedValue(46023, 'date', 'de').display).toBe('01.01.2026');
    expect(formatEvaluatedValue(46023, 'datetime', 'de').display).toBe('01.01.2026 00:00');
  });

  it('writes the currency the locale writes', () => {
    expect(formatEvaluatedValue(1234.5, 'currency', 'en').display).toBe('$1,234.50');
    // The euro sign is written after a space that is not the ordinary one.
    expect(formatEvaluatedValue(1234.5, 'currency', 'de').display).toBe('1.234,50\u00a0€');
  });

  it('auto-applies date, time, or percent format when typed into a General cell (#36)', () => {
    const engine = new WorkbookEngine('en');
    engine.initEmpty('Sheet1');
    const cases: Array<[string, string, string]> = [
      ['12:30', 'time', '12:30 PM'],
      ['06:30:00', 'time', '6:30 AM'],
      ['5%', 'percent', '5.0%'],
      ['10%', 'percent', '10.0%'],
      ['01.03.2024', 'date', '3/1/2024'],
      ['1.2.3', 'date', '2/1/2003'],
      ['25/12/2024', 'date', '12/25/2024'],
      ['3/4/5', 'date', '4/3/2005'],
    ];
    cases.forEach(([raw, expectedFmt, expectedDisplay], r) => {
      engine.setCellInput(0, r, 0, raw);
      expect(engine.getSheets()[0].styles[`${r}:0`]?.numFmt, raw).toBe(expectedFmt);
      expect(engine.cellDisplay(0, r, 0), raw).toBe(expectedDisplay);
    });

    // Undo restores General format.
    engine.undo();
    expect(engine.getSheets()[0].styles['7:0']?.numFmt).toBeUndefined();

    // Text and plain scientific numbers stay General/text as before.
    engine.setCellInput(0, 10, 0, '2024-03-15');
    engine.setCellInput(0, 11, 0, '1/2');
    engine.setCellInput(0, 12, 0, '1e5');
    expect(engine.cellDisplay(0, 10, 0)).toBe('2024-03-15');
    expect(engine.cellDisplay(0, 11, 0)).toBe('1/2');
    expect(engine.cellDisplay(0, 12, 0)).toBe('100000');
    expect(engine.getSheets()[0].styles['12:0']?.numFmt).toBeUndefined();
    engine.destroy();
  });
});
