// The quarterly budget workbook of the Examples & Demo Lab.

import type { CellStyle, ParsedSheetData, RawCellValue } from '../types/grid';
import { styleKey } from './address';
import type { FormulaLocale } from './formulaLocale';
import { headerRowStyle } from './exampleWorkbookShared';

export function buildQuarterlyBudget(locale: FormulaLocale): ParsedSheetData[] {
  const de = locale === 'de';
  const sheetName = de ? 'Soll-Ist' : 'Budget vs Actual';
  const summaryName = de ? 'Überblick' : 'Summary';
  const okLabel = de ? 'Im Plan' : 'On Budget';
  const overLabel = de ? 'Überschritten' : 'Over';

  const items: [string, string, string, number, number][] = [
    ['IT & Cloud', 'Q1', de ? 'Server & Hosting' : 'Cloud Hosting', 14000, 13200],
    ['IT & Cloud', 'Q2', de ? 'Lizenzen & Security' : 'Licenses & Security', 12500, 13450],
    ['IT & Cloud', 'Q3', de ? 'Infrastruktur' : 'Infrastructure', 15000, 14600],
    ['Marketing', 'Q1', de ? 'Kampagnen' : 'Campaigns', 18000, 19800],
    ['Marketing', 'Q2', de ? 'Messen & Events' : 'Events & Sponsorship', 16000, 15200],
    ['Marketing', 'Q3', de ? 'Content & SEO' : 'Content & SEO', 11000, 10850],
    ['Operations', 'Q1', de ? 'Logistik' : 'Logistics', 22000, 21400],
    ['Operations', 'Q2', de ? 'Support-Team' : 'Support Operations', 24000, 25600],
    ['Operations', 'Q3', de ? 'Wartung' : 'Facility & Ops', 19500, 19100],
    ['R&D', 'Q1', de ? 'Prototyping' : 'Prototyping', 28000, 27500],
    ['R&D', 'Q2', de ? 'QA-Labor' : 'QA & Testing', 21000, 22400],
    ['R&D', 'Q3', de ? 'Forschung' : 'Core Research', 30000, 28900],
  ];

  const rows: RawCellValue[][] = [
    [de ? 'Quartalsbudget & Soll-Ist-Analyse (SUMIFS, IFERROR, Regeln)' : 'Quarterly Budget & Variance Analysis (SUMIFS, IFERROR, Rules)', null, null, null, null, null, null, null],
    [
      de ? 'Abteilung' : 'Department',
      de ? 'Quartal' : 'Quarter',
      de ? 'Kostenstelle' : 'Category',
      de ? 'Soll' : 'Planned',
      de ? 'Ist' : 'Actual',
      de ? 'Abweichung' : 'Variance',
      de ? 'Abw. %' : 'Var %',
      'Status',
    ],
  ];

  items.forEach(([dept, q, cat, plan, act], idx) => {
    const r = idx + 3;
    rows.push([
      dept,
      q,
      cat,
      plan,
      act,
      `=D${r}-E${r}`,
      `=IFERROR((E${r}-D${r})/D${r},0)`,
      `=IF(E${r}<=D${r},"${okLabel}","${overLabel}")`,
    ]);
  });

  rows.push([
    de ? 'Gesamt' : 'Total',
    null,
    null,
    '=SUM(D3:D14)',
    '=SUM(E3:E14)',
    '=D15-E15',
    `=IFERROR((E15-D15)/D15,0)`,
    `=IF(E15<=D15,"${okLabel}","${overLabel}")`,
  ]);
  rows.push([null, null, null, null, null, null, null, null]);
  rows.push([de ? 'SUMIFS-Matrix (Ist nach Abteilung)' : 'SUMIFS Breakdown (Actual)', 'Q1', 'Q2', 'Q3', de ? 'Gesamt' : 'Total', null, null, null]);

  ['IT & Cloud', 'Marketing', 'Operations', 'R&D'].forEach((dept, idx) => {
    const r = 18 + idx;
    rows.push([
      dept,
      `=SUMIFS($E$3:$E$14,$A$3:$A$14,A${r},$B$3:$B$14,"Q1")`,
      `=SUMIFS($E$3:$E$14,$A$3:$A$14,A${r},$B$3:$B$14,"Q2")`,
      `=SUMIFS($E$3:$E$14,$A$3:$A$14,A${r},$B$3:$B$14,"Q3")`,
      `=SUM(B${r}:D${r})`,
      null,
      null,
      null,
    ]);
  });

  const styles: Record<string, CellStyle> = { [styleKey(0, 0)]: { bold: true } };
  headerRowStyle(styles, 1, 8, 3);
  for (let r = 2; r <= 14; r++) {
    for (let c = 3; c <= 5; c++) styles[styleKey(r, c)] = { numFmt: 'currency', ...(r === 14 ? { bold: true } : {}) };
    styles[styleKey(r, 6)] = { numFmt: 'percent', ...(r === 14 ? { bold: true } : {}) };
    if (r === 14) {
      styles[styleKey(r, 0)] = { bold: true, fillColor: 'F3F2EE' };
      styles[styleKey(r, 7)] = { bold: true, fillColor: 'F3F2EE' };
    }
  }
  headerRowStyle(styles, 16, 5, 1);
  for (let r = 17; r <= 20; r++) {
    for (let c = 1; c <= 4; c++) styles[styleKey(r, c)] = { numFmt: 'currency', ...(c === 4 ? { bold: true } : {}) };
  }

  const summaryRows: RawCellValue[][] = [
    [de ? 'Quartals-Überblick (Blattverknüpfung)' : 'Executive Overview (Cross-Sheet)', null],
    [de ? 'Kennzahl' : 'Metric', de ? 'Wert' : 'Value'],
    [de ? 'Gesamtbudget (Soll)' : 'Total Planned', `='${sheetName}'!D15`],
    [de ? 'Gesamtausgaben (Ist)' : 'Total Actual', `='${sheetName}'!E15`],
    [de ? 'Restbudget' : 'Net Remaining', `='${sheetName}'!F15`],
    [de ? 'Ausschöpfung' : 'Utilization', `=IFERROR('${sheetName}'!E15/'${sheetName}'!D15,0)`],
  ];
  const summaryStyles: Record<string, CellStyle> = {
    [styleKey(0, 0)]: { bold: true },
    [styleKey(2, 1)]: { numFmt: 'currency' },
    [styleKey(3, 1)]: { numFmt: 'currency' },
    [styleKey(4, 1)]: { numFmt: 'currency', bold: true },
    [styleKey(5, 1)]: { numFmt: 'percent' },
  };
  headerRowStyle(summaryStyles, 1, 2, 1);

  return [
    {
      name: sheetName,
      data: rows,
      colWidths: { 0: 195, 1: 85, 2: 165, 3: 115, 4: 115, 5: 115, 6: 90, 7: 120 },
      styles,
      frozenRows: 2,
      conditionalFormats: [
        {
          id: 'cf-budget-over',
          minRow: 2,
          maxRow: 13,
          minCol: 6,
          maxCol: 6,
          kind: 'cellValue',
          operator: 'greaterThan',
          value: '0.03',
          fillColor: 'FCE4D6',
          fontColor: 'B91C1C',
          bold: true,
        },
        {
          id: 'cf-budget-ok',
          minRow: 2,
          maxRow: 13,
          minCol: 6,
          maxCol: 6,
          kind: 'cellValue',
          operator: 'lessOrEqual',
          value: '0',
          fillColor: 'E2EFDA',
          fontColor: '15803D',
        },
        {
          id: 'cf-budget-bar',
          minRow: 2,
          maxRow: 13,
          minCol: 4,
          maxCol: 4,
          kind: 'dataBar',
          operator: 'greaterThan',
          value: '0',
          barColor: '1B5E3F',
        },
      ],
    },
    {
      name: summaryName,
      data: summaryRows,
      colWidths: { 0: 210, 1: 140 },
      styles: summaryStyles,
    },
  ];
}
