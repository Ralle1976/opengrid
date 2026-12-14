// The revenue KPI workbook of the Examples & Demo Lab.

import type { CellStyle, ParsedSheetData, RawCellValue } from '../types/grid';
import { styleKey } from './address';
import type { FormulaLocale } from './formulaLocale';
import { headerRowStyle } from './exampleWorkbookShared';

export function buildRevenueKpis(locale: FormulaLocale): ParsedSheetData[] {
  const de = locale === 'de';
  const sheetName = de ? 'Umsatz-KPIs' : 'Revenue KPIs';
  const months = de
    ? ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
    : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const dataPoints: [number, number, string, number, number][] = [
    [42000, 40000, 'DACH', 142, 0.34],
    [45500, 42000, 'EU', 151, 0.35],
    [51200, 46000, 'DACH', 169, 0.37],
    [48900, 48000, 'Nordics', 158, 0.36],
    [54800, 50000, 'DACH', 181, 0.38],
    [58400, 53000, 'EU', 194, 0.39],
    [53100, 54000, 'Nordics', 174, 0.35],
    [56700, 55000, 'DACH', 188, 0.37],
    [62300, 58000, 'EU', 206, 0.40],
    [67500, 62000, 'DACH', 221, 0.41],
    [71800, 65000, 'DACH', 238, 0.42],
    [78400, 70000, 'EU', 256, 0.43],
  ];

  const rows: RawCellValue[][] = [
    [de ? 'Umsatz-Statistik & KPI-Auswertung (MEDIAN, STDEV, VAR, PERCENTILE)' : 'Revenue Statistics & KPI Analysis (MEDIAN, STDEV, VAR, PERCENTILE)', null, null, null, null, null],
    [
      de ? 'Monat' : 'Month',
      de ? 'Umsatz' : 'Revenue',
      de ? 'Ziel' : 'Target',
      'Region',
      de ? 'Aufträge' : 'Orders',
      de ? 'Marge %' : 'Margin %',
    ],
  ];

  months.forEach((m, i) => {
    const [rev, tgt, reg, ord, mar] = dataPoints[i];
    rows.push([m, rev, tgt, reg, ord, mar]);
  });
  rows.push([
    de ? 'Gesamt / Schnitt' : 'Total / Average',
    '=SUM(B3:B14)',
    '=SUM(C3:C14)',
    null,
    '=SUM(E3:E14)',
    '=AVERAGE(F3:F14)',
  ]);
  rows.push([null, null, null, null, null, null]);
  rows.push([de ? 'Statistische Kennzahl' : 'Statistical KPI', de ? 'Wert' : 'Value', de ? 'Funktion' : 'Function', null, null, null]);
  rows.push([de ? 'Durchschnittsumsatz' : 'Average Revenue', '=AVERAGE(B3:B14)', 'AVERAGE', null, null, null]);
  rows.push([de ? 'Ø Umsatz Region DACH' : 'DACH Avg Revenue', '=AVERAGEIF(D3:D14,"DACH",B3:B14)', 'AVERAGEIF', null, null, null]);
  rows.push([de ? 'Median-Umsatz' : 'Median Revenue', '=MEDIAN(B3:B14)', 'MEDIAN', null, null, null]);
  rows.push([de ? 'Standardabweichung' : 'Sample StdDev', '=STDEV(B3:B14)', 'STDEV', null, null, null]);
  rows.push([de ? 'Stichprobenvarianz' : 'Sample Variance', '=VAR(B3:B14)', 'VAR', null, null, null]);
  rows.push([de ? '90%-Perzentil' : '90th Percentile', '=PERCENTILE(B3:B14,0.9)', 'PERCENTILE', null, null, null]);
  rows.push([de ? 'Korrelation Umsatz/Aufträge' : 'Revenue/Orders Correlation', '=CORREL(B3:B14,E3:E14)', 'CORREL', null, null, null]);

  const styles: Record<string, CellStyle> = { [styleKey(0, 0)]: { bold: true } };
  headerRowStyle(styles, 1, 6, 1);
  styles[styleKey(1, 3)] = { bold: true, fillColor: 'E3EFE8', align: 'left', borders: { bottom: '1B5E3F' } };
  for (let r = 2; r <= 14; r++) {
    styles[styleKey(r, 1)] = { numFmt: 'currency', ...(r === 14 ? { bold: true } : {}) };
    styles[styleKey(r, 2)] = { numFmt: 'currency', ...(r === 14 ? { bold: true } : {}) };
    styles[styleKey(r, 4)] = { numFmt: 'number', ...(r === 14 ? { bold: true } : {}) };
    styles[styleKey(r, 5)] = { numFmt: 'percent', ...(r === 14 ? { bold: true } : {}) };
  }
  headerRowStyle(styles, 16, 3, 1);
  styles[styleKey(16, 2)] = { bold: true, fillColor: 'E3EFE8', align: 'left', borders: { bottom: '1B5E3F' } };
  for (let r = 17; r <= 22; r++) {
    styles[styleKey(r, 1)] = { numFmt: r === 21 ? 'number' : 'currency', bold: r === 19 || r === 22 };
  }
  styles[styleKey(23, 1)] = { numFmt: 'number' };

  return [
    {
      name: sheetName,
      data: rows,
      colWidths: { 0: 195, 1: 130, 2: 120, 3: 95, 4: 100, 5: 100 },
      styles,
      frozenRows: 2,
      charts: [
        {
          id: 'rev-monthly-chart',
          kind: 'combo',
          title: de ? 'Monatsumsatz vs. Ziel' : 'Monthly Revenue vs Target',
          minRow: 1,
          maxRow: 13,
          minCol: 0,
          maxCol: 2,
          format: { legend: true, gridlines: true },
        },
      ],
    },
  ];
}
