// What a notice is told about the cells the import kept: the sheets that kept some,
// the count, the addresses under the name of the sheet, and the risks sorted by sheet.

import { describe, expect, it } from 'vitest';
import { addressListOf, countKept, keptSheetsOf, risksIn, sheetsOfRisk, type UnsafeSheetCells } from './unsafeCells';

describe('what a notice is told about the cells it kept', () => {
  const groups: UnsafeSheetCells[] = [
    { sheet: 'Data', cells: [{ row: 1, col: 0, risk: 'network' }, { row: 6, col: 2, risk: 'dde' }] },
    { sheet: "It's", cells: [{ row: 0, col: 27, risk: 'dde' }, { row: 0, col: 1, risk: 'network' }] },
  ];

  it('leaves a sheet out that kept none, and counts the cells', () => {
    const kept = { name: 'Data', unsafeCells: groups[0].cells };
    expect(keptSheetsOf([{ name: 'None', unsafeCells: [] }, kept, { name: 'Plain' }])).toEqual([groups[0]]);
    expect(countKept(groups)).toBe(4);
  });

  it('names the first cells under the name of their sheet, and a mark where more follow', () => {
    expect(addressListOf(groups)).toBe(`Data!A2, Data!C7, 'It''s'!AB1, 'It''s'!B1`);
    expect(addressListOf(groups, 2)).toBe('Data!A2, Data!C7 …');
  });

  it('keeps the risks apart, each in the order it first came', () => {
    expect(risksIn(groups)).toEqual(['network', 'dde']);
    expect(sheetsOfRisk(groups, 'dde')).toEqual([
      { sheet: 'Data', cells: [{ row: 6, col: 2, risk: 'dde' }] },
      { sheet: "It's", cells: [{ row: 0, col: 27, risk: 'dde' }] },
    ]);
    expect(sheetsOfRisk(groups, 'macro4')).toEqual([]);
  });
});