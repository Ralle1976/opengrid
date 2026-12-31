import { describe, expect, it } from 'vitest';
import type { SheetMeta } from '../types/grid';
import {
  ProtectedSheetError,
  assertOpen,
  cellIsLocked,
  isProtected,
  sanitizeProtection,
  setLookUnderLock,
  setProtection,
} from './protection';

const sheetWith = (protection?: SheetMeta['protection']): SheetMeta => ({
  id: 's1',
  name: 'Sheet1',
  rows: 2000,
  cols: 30,
  colWidths: {},
  styles: { '1:1': { locked: false } },
  frozenRows: 0,
  frozenCols: 0,
  merges: [],
  protection,
});

const open = { minRow: 1, maxRow: 1, minCol: 1, maxCol: 1 };

describe('the lock of a sheet', () => {
  it('locks every cell of a locked sheet but the ones its style opened', () => {
    const sheet = sheetWith({ enabled: true });
    expect(isProtected(sheet)).toBe(true);
    expect(cellIsLocked(sheet, 1, 1)).toBe(false);
    expect(cellIsLocked(sheet, 1, 2)).toBe(true);
    expect(cellIsLocked(sheet, 1500, 25)).toBe(true);
    expect(isProtected(sheetWith())).toBe(false);
    expect(cellIsLocked(sheetWith(), 0, 0)).toBe(false);
    expect(cellIsLocked(undefined, 0, 0)).toBe(false);
  });

  it('refuses a write over a locked cell, and lets one over open cells pass', () => {
    const sheet = sheetWith({ enabled: true });
    expect(() => assertOpen(sheet, open)).not.toThrow();
    expect(() => assertOpen(sheet, { minRow: 0, maxRow: 1999, minCol: 0, maxCol: 29 })).toThrow(ProtectedSheetError);
    expect(() => assertOpen(sheet, { minRow: 1, maxRow: 1, minCol: 1, maxCol: 2 })).toThrow(ProtectedSheetError);
  });

  it('lets every write pass while the sheet is open, or no sheet is there', () => {
    const anywhere = { minRow: 0, maxRow: 1999, minCol: 0, maxCol: 29 };
    expect(() => assertOpen(sheetWith(), anywhere)).not.toThrow();
    expect(() => assertOpen(undefined, anywhere)).not.toThrow();
  });

  it('puts the lock on and takes it off, and keeps only a lock that is on', () => {
    const sheet = sheetWith();
    setProtection(sheet, { enabled: true });
    expect(sheet.protection).toEqual({ enabled: true });
    setProtection(sheet, { enabled: false });
    expect(sheet.protection).toBeUndefined();
    setProtection(sheet, undefined);
    expect(sheet.protection).toBeUndefined();
  });

  it('lets the look of a copy land and keeps the lock of the cell, whichever way the copy is locked', () => {
    const sheet = sheetWith({ enabled: true });
    // A locked cell stays locked, though the copy says its cell is open; the look lands.
    setLookUnderLock(sheet, '0:0', { locked: false, fillColor: 'FFEEAA' });
    expect(sheet.styles['0:0']).toEqual({ fillColor: 'FFEEAA' });
    // An open cell stays open, though the copy carries no lock of its own; the look lands.
    setLookUnderLock(sheet, '1:1', { bold: true });
    expect(sheet.styles['1:1']).toEqual({ locked: false, bold: true });
    // A copy without a look takes the look of a cell away and still leaves its lock alone.
    setLookUnderLock(sheet, '0:0', undefined);
    expect(sheet.styles['0:0']).toBeUndefined();
    setLookUnderLock(sheet, '1:1', undefined);
    expect(sheet.styles['1:1']).toEqual({ locked: false });
    // A cell the style locked on purpose keeps that lock too.
    sheet.styles['2:2'] = { locked: true };
    setLookUnderLock(sheet, '2:2', { bold: true });
    expect(sheet.styles['2:2']).toEqual({ locked: true, bold: true });
  });

  it('reads the lock from a file or a session', () => {
    expect(sanitizeProtection({ enabled: true })).toEqual({ enabled: true });
    expect(sanitizeProtection({ enabled: false, password: 'no' })).toBeUndefined();
    expect(sanitizeProtection('locked')).toBeUndefined();
    expect(sanitizeProtection(undefined)).toBeUndefined();
  });
});
