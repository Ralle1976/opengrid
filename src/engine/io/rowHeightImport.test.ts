import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { MAX_ROW_HEIGHT, MIN_ROW_HEIGHT } from '../gridDefaults';
import { parseWorkbookBuffer } from './index';
import { toBuffer } from './testFixtures';

/** A workbook whose first row names its height the way an Excel row does, in points. */
function xlsxWithRowHeight(hpt: number): Uint8Array {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([['Tall']]);
  ws['!rows'] = [{ hpt }];
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

describe('row heights from an xlsx file', () => {
  it('turns the points of the file into the pixels the grid draws', () => {
    const [sheet] = parseWorkbookBuffer(toBuffer(xlsxWithRowHeight(48)), 'tall.xlsx');
    // The file names 48 points; the grid draws 64 pixels.
    expect(sheet.rowHeights?.[0]).toBe(64);
  });

  it('stops a file whose row height lies past either end of the range', () => {
    const [tall] = parseWorkbookBuffer(toBuffer(xlsxWithRowHeight(50000)), 'huge.xlsx');
    expect(tall.rowHeights?.[0]).toBe(MAX_ROW_HEIGHT);
    const [flat] = parseWorkbookBuffer(toBuffer(xlsxWithRowHeight(1)), 'flat.xlsx');
    expect(flat.rowHeights?.[0]).toBe(MIN_ROW_HEIGHT);
  });
});
