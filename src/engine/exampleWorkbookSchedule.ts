// The project schedule workbook of the Examples & Demo Lab.

import type { CellStyle, ParsedSheetData, RawCellValue } from '../types/grid';
import { styleKey } from './address';
import type { FormulaLocale } from './formulaLocale';
import { headerRowStyle, serialYmd } from './exampleWorkbookShared';

export function buildProjectSchedule(locale: FormulaLocale): ParsedSheetData[] {
  const de = locale === 'de';
  const sheetName = de ? 'Schichtplan' : 'Schedule';
  const longLabel = de ? 'Langläufer' : 'Extended';
  const shortLabel = 'Sprint';

  const tasks: [string, string, number, number, number][] = [
    [de ? 'Architektur-Review' : 'Architecture Review', 'Anna', serialYmd(2026, 12, 1), serialYmd(2026, 12, 4), 6],
    [de ? 'API-Gateway Rollout' : 'API Gateway Rollout', 'Ben', serialYmd(2026, 12, 2), serialYmd(2026, 12, 11), 8],
    [de ? 'Formel-Testmatrix' : 'Formula Test Matrix', 'Clara', serialYmd(2026, 12, 7), serialYmd(2026, 12, 11), 7],
    [de ? 'UI-Feinschliff' : 'UI Polish & QA', 'Anna', serialYmd(2026, 12, 8), serialYmd(2026, 12, 16), 6],
    [de ? 'Security-Audit' : 'Security Hardening', 'Ben', serialYmd(2026, 12, 14), serialYmd(2026, 12, 18), 8],
    [de ? 'Release-Doku & Wiki' : 'Release Docs & Wiki', 'Clara', serialYmd(2026, 12, 15), serialYmd(2026, 12, 22), 5],
    [de ? 'Bereitschaftsschicht A' : 'On-Call Shift A', 'Anna', serialYmd(2026, 12, 21), serialYmd(2026, 12, 24), 8],
    [de ? 'Bereitschaftsschicht B' : 'On-Call Shift B', 'Ben', serialYmd(2026, 12, 28), serialYmd(2026, 12, 31), 8],
  ];

  const rows: RawCellValue[][] = [
    [de ? 'Projekt- & Schichtkalender (DATE, DAYS, NETWORKDAYS, IF, SUMIF)' : 'Project & Shift Schedule (DATE, DAYS, NETWORKDAYS, IF, SUMIF)', null, null, null, null, null, null, null, null],
    [
      de ? 'Aufgabe / Schicht' : 'Task / Shift',
      de ? 'Person' : 'Owner',
      'Start',
      de ? 'Ende' : 'End',
      de ? 'Kalendertage' : 'Calendar Days',
      de ? 'Arbeitstage' : 'Workdays',
      de ? 'Std / Tag' : 'Hrs / Day',
      de ? 'Gesamt-Std' : 'Total Hours',
      de ? 'Typ' : 'Scope',
    ],
  ];

  tasks.forEach(([task, owner, start, end, hrs], idx) => {
    const r = idx + 3;
    rows.push([
      task,
      owner,
      start,
      end,
      `=DAYS(D${r},C${r})+1`,
      `=NETWORKDAYS(C${r},D${r})`,
      hrs,
      `=F${r}*G${r}`,
      `=IF(E${r}>=7,"${longLabel}","${shortLabel}")`,
    ]);
  });

  rows.push([
    de ? 'Gesamt' : 'Total',
    null,
    null,
    null,
    '=AVERAGE(E3:E10)',
    '=SUM(F3:F10)',
    null,
    '=SUM(H3:H10)',
    null,
  ]);
  rows.push([null, null, null, null, null, null, null, null, null]);
  rows.push([de ? 'Team-Auslastung (SUMIF)' : 'Team Allocation (SUMIF)', de ? 'Einsätze' : 'Tasks', de ? 'Stunden gesamt' : 'Total Hours', null, null, null, null, null, null]);
  ['Anna', 'Ben', 'Clara'].forEach((person, idx) => {
    const r = 14 + idx;
    rows.push([
      person,
      `=COUNTIF(B3:B10,A${r})`,
      `=SUMIF(B3:B10,A${r},H3:H10)`,
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  const styles: Record<string, CellStyle> = { [styleKey(0, 0)]: { bold: true } };
  headerRowStyle(styles, 1, 9, 2);
  styles[styleKey(1, 2)] = { bold: true, fillColor: 'E3EFE8', align: 'left', borders: { bottom: '1B5E3F' } };
  styles[styleKey(1, 3)] = { bold: true, fillColor: 'E3EFE8', align: 'left', borders: { bottom: '1B5E3F' } };
  styles[styleKey(1, 8)] = { bold: true, fillColor: 'E3EFE8', align: 'left', borders: { bottom: '1B5E3F' } };
  for (let r = 2; r <= 9; r++) {
    styles[styleKey(r, 2)] = { numFmt: 'date' };
    styles[styleKey(r, 3)] = { numFmt: 'date' };
    styles[styleKey(r, 4)] = { numFmt: 'number' };
    styles[styleKey(r, 5)] = { numFmt: 'number' };
    styles[styleKey(r, 6)] = { numFmt: 'number' };
    styles[styleKey(r, 7)] = { numFmt: 'number', bold: true };
  }
  styles[styleKey(10, 0)] = { bold: true, fillColor: 'F3F2EE' };
  styles[styleKey(10, 4)] = { numFmt: 'number', bold: true, fillColor: 'F3F2EE' };
  styles[styleKey(10, 5)] = { numFmt: 'number', bold: true, fillColor: 'F3F2EE' };
  styles[styleKey(10, 7)] = { numFmt: 'number', bold: true, fillColor: 'F3F2EE' };
  headerRowStyle(styles, 12, 3, 1);
  for (let r = 13; r <= 15; r++) {
    styles[styleKey(r, 1)] = { numFmt: 'number' };
    styles[styleKey(r, 2)] = { numFmt: 'number', bold: true };
  }

  return [
    {
      name: sheetName,
      data: rows,
      colWidths: { 0: 195, 1: 95, 2: 110, 3: 110, 4: 115, 5: 105, 6: 90, 7: 110, 8: 100 },
      styles,
      frozenRows: 2,
    },
  ];
}
