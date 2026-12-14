// The loan amortization workbook of the Examples & Demo Lab.

import type { CellStyle, ParsedSheetData, RawCellValue } from '../types/grid';
import { styleKey } from './address';
import type { FormulaLocale } from './formulaLocale';
import { headerRowStyle, serialYmd } from './exampleWorkbookShared';

export function buildLoanAmortization(locale: FormulaLocale): ParsedSheetData[] {
  const de = locale === 'de';
  const mainName = de ? 'Tilgungsplan' : 'Amortization';
  const invName = de ? 'Investition' : 'Investment';

  const rows: RawCellValue[][] = [
    [de ? 'Finanz- & Tilgungsplan — Annuitätendarlehen' : 'Loan & Amortization Schedule', null, null, null, null, null],
    [
      de ? 'Kreditparameter' : 'Loan Parameters',
      de ? 'Eingabe' : 'Value',
      null,
      de ? 'Finanz-Kennzahl' : 'Financial KPI',
      de ? 'Ergebnis' : 'Result',
      de ? 'Formel' : 'Function',
    ],
    [de ? 'Darlehensbetrag' : 'Loan Principal', 250000, null, de ? 'Monatliche Rate' : 'Monthly Payment', '=PMT(B7,B8,-B3)', 'PMT'],
    [de ? 'Nominalzins p.a.' : 'Annual Rate (APR)', 0.042, null, de ? 'Effektivzins p.a.' : 'Effective Annual Rate', '=EFFECT(B4,B6)', 'EFFECT'],
    [de ? 'Laufzeit (Jahre)' : 'Term (Years)', 10, null, de ? 'Gesamtzahlung' : 'Total Payments', '=E3*B8', 'SUM / *'],
    [de ? 'Raten pro Jahr' : 'Payments / Year', 12, null, de ? 'Zinsaufwand gesamt' : 'Total Interest', '=E5-B3', 'Diff'],
    [de ? 'Monatszins' : 'Monthly Rate', '=B4/B6', null, de ? 'Sparplan 10J (500/M @ 5%)' : '10-Yr Savings (500/mo @ 5%)', '=FV(0.05/12,120,-500)', 'FV'],
    [de ? 'Gesamtperioden' : 'Total Periods', '=B5*B6', null, de ? 'Zins-Gegenprobe p.a.' : 'Implied APR Check', '=RATE(B8,E3,-B3)*12', 'RATE'],
    [null, null, null, null, null, null],
    [
      de ? 'Monat' : 'Month',
      de ? 'Restschuld Anfang' : 'Beginning Balance',
      de ? 'Rate' : 'Payment',
      de ? 'Zinsanteil' : 'Interest (IPMT)',
      de ? 'Tilgung' : 'Principal (PPMT)',
      de ? 'Restschuld Ende' : 'Ending Balance',
    ],
  ];

  for (let m = 1; m <= 12; m++) {
    const r = rows.length + 1; // 1-based Excel row
    rows.push([
      m,
      m === 1 ? '=B3' : `=F${r - 1}`,
      '=$E$3',
      `=IPMT($B$7,A${r},$B$8,-$B$3)`,
      `=PPMT($B$7,A${r},$B$8,-$B$3)`,
      `=B${r}-E${r}`,
    ]);
  }
  rows.push([
    de ? 'Summe Jahr 1' : 'Year 1 Total',
    null,
    '=SUM(C11:C22)',
    '=SUM(D11:D22)',
    '=SUM(E11:E22)',
    '=F22',
  ]);

  const styles: Record<string, CellStyle> = {
    [styleKey(0, 0)]: { bold: true },
    [styleKey(2, 1)]: { numFmt: 'currency', fillColor: 'FFF2CC' },
    [styleKey(3, 1)]: { numFmt: 'percent', fillColor: 'FFF2CC' },
    [styleKey(4, 1)]: { numFmt: 'number', fillColor: 'FFF2CC' },
    [styleKey(5, 1)]: { numFmt: 'number', fillColor: 'FFF2CC' },
    [styleKey(6, 1)]: { numFmt: 'percent' },
    [styleKey(7, 1)]: { numFmt: 'number' },
    [styleKey(2, 4)]: { numFmt: 'currency', bold: true },
    [styleKey(3, 4)]: { numFmt: 'percent' },
    [styleKey(4, 4)]: { numFmt: 'currency' },
    [styleKey(5, 4)]: { numFmt: 'currency' },
    [styleKey(6, 4)]: { numFmt: 'currency', bold: true },
    [styleKey(7, 4)]: { numFmt: 'percent' },
  };
  headerRowStyle(styles, 1, 6, 1);
  styles[styleKey(1, 3)] = { bold: true, fillColor: 'E3EFE8', align: 'left', borders: { bottom: '1B5E3F' } };
  styles[styleKey(1, 5)] = { bold: true, fillColor: 'E3EFE8', align: 'left', borders: { bottom: '1B5E3F' } };
  headerRowStyle(styles, 9, 6, 1);
  for (let r = 10; r <= 21; r++) {
    styles[styleKey(r, 0)] = { numFmt: 'number', align: 'right' };
    for (let c = 1; c <= 5; c++) styles[styleKey(r, c)] = { numFmt: 'currency' };
  }
  for (let c = 0; c <= 5; c++) {
    styles[styleKey(22, c)] = {
      bold: true,
      fillColor: 'F3F2EE',
      ...(c >= 2 ? { numFmt: 'currency' } : {}),
    };
  }

  const invRows: RawCellValue[][] = [
    [de ? 'Investitions- & Cashflow-Analyse (NPV, IRR, XNPV, XIRR)' : 'Investment Cashflow Analysis (NPV, IRR, XNPV, XIRR)', null, null, null, null],
    [de ? 'Diskontsatz p.a.' : 'Discount Rate', 0.08, null, de ? 'Kennzahl' : 'Metric', de ? 'Ergebnis' : 'Value'],
    [de ? 'Datum' : 'Date', de ? 'Cashflow' : 'Cashflow', null, de ? 'Kapitalwert (NPV)' : 'Net Present Value (NPV)', '=NPV(B2,B6:B10)+B5'],
    [null, null, null, de ? 'Interner Zinsfuß (IRR)' : 'Internal Rate of Return (IRR)', '=IRR(B5:B10)'],
    [serialYmd(2026, 1, 1), -120000, null, de ? 'Zeitgenauer XNPV' : 'Scheduled NPV (XNPV)', '=XNPV(B2,B5:B10,A5:A10)'],
    [serialYmd(2027, 1, 1), 28000, null, de ? 'Zeitgenauer XIRR' : 'Scheduled IRR (XIRR)', '=XIRR(B5:B10,A5:A10)'],
    [serialYmd(2028, 1, 1), 34000, null, de ? 'Barwert 5J Rente (PV)' : '5-Yr Annuity PV', '=PV(B2,5,-38000)'],
    [serialYmd(2029, 1, 1), 39000, null, de ? 'Laufzeit 80k @ 6% (NPER)' : 'Payoff Months 80k @ 6% (NPER)', '=NPER(0.06/12,-1500,80000)'],
    [serialYmd(2030, 1, 1), 44000, null, null, null],
    [serialYmd(2031, 1, 1), 48000, null, null, null],
  ];
  const invStyles: Record<string, CellStyle> = {
    [styleKey(0, 0)]: { bold: true },
    [styleKey(1, 0)]: { bold: true },
    [styleKey(1, 1)]: { numFmt: 'percent', fillColor: 'FFF2CC' },
    [styleKey(1, 3)]: { bold: true, fillColor: 'E3EFE8' },
    [styleKey(1, 4)]: { bold: true, fillColor: 'E3EFE8', align: 'right' },
    [styleKey(2, 0)]: { bold: true, fillColor: 'F3F2EE' },
    [styleKey(2, 1)]: { bold: true, fillColor: 'F3F2EE', align: 'right' },
    [styleKey(2, 4)]: { numFmt: 'currency', bold: true },
    [styleKey(3, 4)]: { numFmt: 'percent', bold: true },
    [styleKey(4, 4)]: { numFmt: 'currency' },
    [styleKey(5, 4)]: { numFmt: 'percent' },
    [styleKey(6, 4)]: { numFmt: 'currency' },
    [styleKey(7, 4)]: { numFmt: 'number' },
  };
  for (let r = 4; r <= 9; r++) {
    invStyles[styleKey(r, 0)] = { numFmt: 'date' };
    invStyles[styleKey(r, 1)] = { numFmt: 'currency' };
  }

  return [
    {
      name: mainName,
      data: rows,
      colWidths: { 0: 175, 1: 145, 2: 120, 3: 195, 4: 135, 5: 145 },
      styles,
      frozenRows: 2,
    },
    {
      name: invName,
      data: invRows,
      colWidths: { 0: 145, 1: 125, 2: 40, 3: 225, 4: 135 },
      styles: invStyles,
    },
  ];
}
