import { describe, expect, it } from 'vitest';
import { formatEvaluatedValue } from './address';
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
});
