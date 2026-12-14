// Helpers shared by the example workbook builders beside this file.

import type { CellStyle } from '../types/grid';
import { styleKey } from './address';
import { dateToSerial } from './dateFormat';

export function serialYmd(year: number, month: number, day: number): number {
  return dateToSerial(new Date(Date.UTC(year, month - 1, day)));
}

export function headerRowStyle(styles: Record<string, CellStyle>, row: number, cols: number, rightFrom = 1): void {
  for (let c = 0; c < cols; c++) {
    styles[styleKey(row, c)] = {
      bold: true,
      fillColor: 'E3EFE8',
      align: c >= rightFrom ? 'right' : 'left',
      borders: { bottom: '1B5E3F' },
    };
  }
}
