import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { WorkbookEngine } from './workbookEngine';
import { buildXlsxBytes } from './io';
import { toBuffer } from './io/testFixtures';

// The German language pack of HyperFormula is registered beside the English
// one; these tests hold it to that: a German workbook computes German formulas
// and still writes an OpenXML file that every reader understands.

describe('a German engine', () => {
  it('computes the German function names', () => {
    const engine = new WorkbookEngine('de');
    engine.initEmpty('Sheet1');
    try {
      engine.setCellInput(0, 0, 0, '10');
      engine.setCellInput(0, 1, 0, '20');
      engine.setCellInput(0, 2, 0, '=SUMME(A1;A2)');
      engine.setCellInput(0, 3, 0, '=WENN(A1>5;"gross";"klein")');
      engine.setCellInput(0, 4, 0, '=MITTELWERT(A1;A2)');
      engine.setCellInput(0, 5, 0, '=SVERWEIS(10;A1:A2;1;FALSCH)');

      expect(engine.getEvaluatedValue(0, 2, 0)).toBe(30);
      expect(engine.getEvaluatedValue(0, 3, 0)).toBe('gross');
      expect(engine.getEvaluatedValue(0, 4, 0)).toBe(15);
      expect(engine.getEvaluatedValue(0, 5, 0)).toBe(10);    } finally {
      engine.destroy();
    }
  });

  it('evaluates bare TRUE and FALSE literals in English formulas (#18)', () => {
    const engine = new WorkbookEngine('en');
    engine.initEmpty('Sheet1');
    try {
      [
        [10, 'alpha'],
        [20, 'beta'],
        [30, 'gamma'],
      ].forEach(([k, v], r) => {
        engine.setCellInput(0, r, 0, String(k));
        engine.setCellInput(0, r, 1, String(v));
      });
      engine.setCellInput(0, 0, 2, '=VLOOKUP(20,A1:B3,2,FALSE)');
      engine.setCellInput(0, 1, 2, '=IF(TRUE,"yes","no")');
      engine.setCellInput(0, 2, 2, '=TRUE');
      engine.setCellInput(0, 3, 2, '=FALSE');

      expect(engine.getEvaluatedValue(0, 0, 2)).toBe('beta');
      expect(engine.getEvaluatedValue(0, 1, 2)).toBe('yes');
      expect(engine.getEvaluatedValue(0, 2, 2)).toBe(true);
      expect(engine.getEvaluatedValue(0, 3, 2)).toBe(false);
    } finally {
      engine.destroy();
    }
  });

  it('shows the formulas in German, with the German separator', () => {
    const engine = new WorkbookEngine('de');
    engine.initEmpty('Sheet1');
    try {
      engine.setCellInput(0, 2, 0, '=SUMME(A1;A2)');
      expect(engine.getDisplayInput(0, 2, 0, 'de')).toBe('=SUMME(A1;A2)');
      // The workbook itself keeps the canonical spelling.
      expect(engine.getRawInput(0, 2, 0)).toBe('=SUM(A1,A2)');
    } finally {
      engine.destroy();
    }
  });

  it('writes canonical English names into the exported file', () => {
    const engine = new WorkbookEngine('de');
    engine.initEmpty('Sheet1');
    try {
      for (let row = 2; row < 7; row++) {
        engine.setCellInput(0, row, 1, String(row * 10));
      }
      engine.setCellInput(0, 2, 2, '=SUMME(B3:B7)');
      const sheet = XLSX.read(toBuffer(buildXlsxBytes(engine, ['Sheet1']))).Sheets.Sheet1;

      const cell = sheet[XLSX.utils.encode_cell({ r: 2, c: 2 })];
      expect(cell?.f).toBe('SUM(B3:B7)');

      const formulas = Object.keys(sheet)
        .filter((key) => !key.startsWith('!'))
        .map((key) => (sheet[key] as XLSX.CellObject).f ?? '')
        .join('|');
      expect(formulas).not.toContain('SUMME');
    } finally {
      engine.destroy();
    }
  });

  it('keeps the saved workbook free of the German spelling', () => {
    const engine = new WorkbookEngine('de');
    engine.initEmpty('Sheet1');
    try {
      engine.setCellInput(0, 2, 0, '=SUMME(A1;A2)');
      const matrix = engine.extractSheetMatrix(0, true);
      expect(matrix[2][0]).toBe('=SUM(A1,A2)');
    } finally {
      engine.destroy();
    }
  });
});

describe('a language switch', () => {
  it('keeps the values and reads the formulas in the new language', () => {
    const engine = new WorkbookEngine('de');
    engine.initEmpty('Sheet1');
    try {
      engine.setCellInput(0, 0, 0, '10');
      engine.setCellInput(0, 1, 0, '20');
      engine.setCellInput(0, 2, 0, '=SUMME(A1;A2)');

      expect(engine.setLocale('en')).toBe(true);
      expect(engine.getEvaluatedValue(0, 2, 0)).toBe(30);
      expect(engine.getDisplayInput(0, 2, 0, 'en')).toBe('=SUM(A1,A2)');
      expect(engine.getRawInput(0, 2, 0)).toBe('=SUM(A1,A2)');
    } finally {
      engine.destroy();
    }
  });

  it('reads the formulas in German again after a second switch', () => {
    const engine = new WorkbookEngine('en');
    engine.initEmpty('Sheet1');
    try {
      engine.setCellInput(0, 2, 0, '=SUM(A1,A2)');
      engine.setLocale('de');
      expect(engine.getDisplayInput(0, 2, 0, 'de')).toBe('=SUMME(A1;A2)');
      engine.setLocale('en');
      expect(engine.getDisplayInput(0, 2, 0, 'en')).toBe('=SUM(A1,A2)');
    } finally {
      engine.destroy();
    }
  });

  it('does nothing when the language stays the same', () => {
    const engine = new WorkbookEngine('de');
    engine.initEmpty('Sheet1');
    try {
      expect(engine.setLocale('de')).toBe(false);
    } finally {
      engine.destroy();
    }
  });
});

describe('German decimal commas in formulas and values (#24, #25)', () => {
  it('evaluates German formulas with decimal commas and displays them localized (#24)', () => {
    const engine = new WorkbookEngine('de');
    engine.initEmpty('Sheet1');
    try {
      engine.setCellInput(0, 0, 0, '10');
      engine.setCellInput(0, 1, 0, '20');
      engine.setCellInput(0, 2, 0, '30');

      engine.setCellInput(0, 0, 1, '=RUNDEN(1,005;2)');
      engine.setCellInput(0, 1, 1, '=TEXT(0,5;"0%")');
      engine.setCellInput(0, 2, 1, '=INT(-2,5)');
      engine.setCellInput(0, 3, 1, '=A1*1,19');
      engine.setCellInput(0, 4, 1, '=SUMME(A1:A3)+0,5');
      engine.setCellInput(0, 5, 1, '=RUNDEN(2.5;0)');

      expect(engine.getEvaluatedValue(0, 0, 1)).toBe(1.01);
      expect(engine.getEvaluatedValue(0, 1, 1)).toBe('50%');
      expect(engine.getEvaluatedValue(0, 2, 1)).toBe(-3);
      expect(engine.getEvaluatedValue(0, 3, 1)).toBe(11.9);
      expect(engine.getEvaluatedValue(0, 4, 1)).toBe(60.5);
      expect(engine.getEvaluatedValue(0, 5, 1)).toBe(3);

      expect(engine.getDisplayInput(0, 0, 1, 'de')).toBe('=RUNDEN(1,005;2)');
      expect(engine.getDisplayInput(0, 1, 1, 'de')).toBe('=TEXT(0,5;"0%")');
      expect(engine.getDisplayInput(0, 2, 1, 'de')).toBe('=GANZZAHL(-2,5)');
      expect(engine.getDisplayInput(0, 3, 1, 'de')).toBe('=A1*1,19');
      expect(engine.getDisplayInput(0, 4, 1, 'de')).toBe('=SUMME(A1:A3)+0,5');

      // Canonical storage and XLSX export keep dot decimals and English function names.
      expect(engine.getRawInput(0, 0, 1)).toBe('=ROUND(1.005,2)');
      const sheet = XLSX.read(toBuffer(buildXlsxBytes(engine, ['Sheet1']))).Sheets.Sheet1;
      expect(sheet.B1?.f).toBe('ROUND(1.005,2)');

      // Switching to English shows canonical English formulas.
      engine.setLocale('en');
      expect(engine.getDisplayInput(0, 0, 1, 'en')).toBe('=ROUND(1.005,2)');
      expect(engine.getDisplayInput(0, 2, 1, 'en')).toBe('=INT(-2.5)');
    } finally {
      engine.destroy();
    }
  });

  it('parses German decimal commas, grouping, and percents into numbers and formats them in German (#25)', () => {
    const engine = new WorkbookEngine('de');
    engine.initEmpty('Sheet1');
    try {
      const inputs = ['2,50', '2.5', '1.234,50', '1234.50', '10%', '3,5%'];
      inputs.forEach((raw, row) => engine.setCellInput(0, row, 0, raw));

      engine.setCellInput(0, 0, 1, '=A1*2');
      engine.setCellInput(0, 1, 1, '=SUMME(A1:A6)');
      engine.setCellInput(0, 2, 1, '=ANZAHL(A1:A6)');

      expect(engine.getEvaluatedValue(0, 0, 0)).toBe(2.5);
      expect(engine.getEvaluatedValue(0, 2, 0)).toBe(1234.5);
      expect(engine.getEvaluatedValue(0, 5, 0)).toBe(0.035);
      expect(engine.getEvaluatedValue(0, 0, 1)).toBe(5);
      expect(engine.getEvaluatedValue(0, 1, 1)).toBeCloseTo(2474.135, 10);
      expect(engine.getEvaluatedValue(0, 2, 1)).toBe(6);

      expect(engine.cellDisplay(0, 0, 0)).toBe('2,5');
      expect(engine.cellDisplay(0, 2, 0)).toBe('1234,5');
      expect(engine.cellDisplay(0, 5, 0)).toBe('3,5\u00a0%');
      expect(engine.getDisplayInput(0, 0, 0, 'de')).toBe('2,5');

      // Formatted numbers and percents use German grouping and decimal comma.
      engine.setCellInput(0, 6, 0, '1234,5');
      engine.setCellInput(0, 7, 0, '-2500');
      engine.setCellInput(0, 8, 0, '0,157');
      engine.updateRangeStyle(0, { start: { row: 6, col: 0 }, end: { row: 6, col: 0 } }, { numFmt: 'number' });
      engine.updateRangeStyle(0, { start: { row: 7, col: 0 }, end: { row: 7, col: 0 } }, { numFmt: 'number', decimals: 0 });
      engine.updateRangeStyle(0, { start: { row: 8, col: 0 }, end: { row: 8, col: 0 } }, { numFmt: 'percent' });

      expect(engine.cellDisplay(0, 6, 0)).toBe('1.234,5');
      expect(engine.cellDisplay(0, 7, 0)).toBe('-2.500');
      expect(engine.cellDisplay(0, 8, 0)).toBe('15,7\u00a0%');

      // Switching back to English formats with English grouping and decimal point.
      engine.setLocale('en');
      expect(engine.cellDisplay(0, 0, 0)).toBe('2.5');
      expect(engine.cellDisplay(0, 6, 0)).toBe('1,234.5');
      expect(engine.cellDisplay(0, 7, 0)).toBe('-2,500');
      expect(engine.cellDisplay(0, 8, 0)).toBe('15.7%');

      // German pasteBlock also parses German decimal numbers and formulas.
      engine.setLocale('de');
      engine.pasteBlock(0, 10, 0, '4,25\t=A11*1,2');
      expect(engine.getEvaluatedValue(0, 10, 0)).toBe(4.25);
      expect(engine.getEvaluatedValue(0, 10, 1)).toBeCloseTo(5.1, 10);
    } finally {
      engine.destroy();
    }
  });
});
