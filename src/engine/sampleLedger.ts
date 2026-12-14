import type { CellStyle, ParsedSheetData, RawCellValue } from '../types/grid';
import { styleKey } from './address';

const LEDGER_ROWS: RawCellValue[][] = [
  ['Q4 Operating Ledger', null, null, null, null, null],
  ['Category', 'Planned ($)', 'Actual ($)', 'Variance ($)', 'Variance (%)', 'Status'],
  ['Infrastructure & Hosting', 4200, 3950, '=B3-C3', '=D3/B3', '=IF(C3<=B3,"On Budget","Over")'],
  ['Software Licenses', 1850, 1850, '=B4-C4', '=D4/B4', '=IF(C4<=B4,"On Budget","Over")'],
  ['Hardware & Lab Gear', 6500, 7120, '=B5-C5', '=D5/B5', '=IF(C5<=B5,"On Budget","Over")'],
  ['Security Audits', 3200, 2900, '=B6-C6', '=D6/B6', '=IF(C6<=B6,"On Budget","Over")'],
  ['Documentation & QA', 1400, 1280, '=B7-C7', '=D7/B7', '=IF(C7<=B7,"On Budget","Over")'],
  [
    'Total Operating Spend',
    '=SUM(B3:B7)',
    '=SUM(C3:C7)',
    '=B8-C8',
    '=D8/B8',
    '=IF(C8<=B8,"Under Plan","Over Plan")',
  ],
  [null, null, null, null, null, null],
  ['Average Line Item', '=AVERAGE(B3:B7)', '=AVERAGE(C3:C7)', '=B10-C10', null, null],
];

const SUMMARY_ROWS: RawCellValue[][] = [
  ['Executive Summary (Cross-Sheet)', null, null],
  ['Metric', 'Value', 'Notes'],
  ['Total Planned', "='Operating Ledger'!B8", 'Synced from Operating Ledger'],
  ['Total Actual', "='Operating Ledger'!C8", 'Synced from Operating Ledger'],
  ['Net Remaining', "='Operating Ledger'!D8", 'Positive = savings'],
  ['Utilization Rate', "='Operating Ledger'!C8/'Operating Ledger'!B8", 'Actual / Planned'],
];

function ledgerStyles(): Record<string, CellStyle> {
  const styles: Record<string, CellStyle> = { [styleKey(0, 0)]: { bold: true } };
  for (let c = 0; c <= 5; c++) {
    styles[styleKey(1, c)] = { bold: true, align: c === 0 || c === 5 ? 'left' : 'right', fillColor: 'DDEBF7' };
    styles[styleKey(7, c)] = {
      bold: true,
      numFmt: c >= 1 && c <= 3 ? 'currency' : c === 4 ? 'percent' : 'general',
    };
  }
  for (let r = 2; r <= 6; r++) {
    for (let c = 1; c <= 3; c++) styles[styleKey(r, c)] = { numFmt: 'currency' };
    styles[styleKey(r, 4)] = { numFmt: 'percent' };
  }
  styles[styleKey(9, 0)] = { italic: true };
  for (let c = 1; c <= 3; c++) styles[styleKey(9, c)] = { numFmt: 'currency', italic: true };
  return styles;
}

function summaryStyles(): Record<string, CellStyle> {
  return {
    [styleKey(0, 0)]: { bold: true },
    [styleKey(1, 0)]: { bold: true },
    [styleKey(1, 1)]: { bold: true, align: 'right' },
    [styleKey(1, 2)]: { bold: true },
    [styleKey(2, 1)]: { numFmt: 'currency' },
    [styleKey(3, 1)]: { numFmt: 'currency' },
    [styleKey(4, 1)]: { numFmt: 'currency', bold: true },
    [styleKey(5, 1)]: { numFmt: 'percent' },
  };
}

/** The workbook that opens on first start: an operating ledger and a summary that reads from it. */
export function createSampleLedger(): ParsedSheetData[] {
  return [
    {
      name: 'Operating Ledger',
      data: LEDGER_ROWS,
      colWidths: { 0: 210, 1: 120, 2: 120, 3: 120, 4: 115, 5: 120 },
      styles: ledgerStyles(),
    },
    {
      name: 'Summary',
      data: SUMMARY_ROWS,
      colWidths: { 0: 190, 1: 130, 2: 240 },
      styles: summaryStyles(),
    },
  ];
}
