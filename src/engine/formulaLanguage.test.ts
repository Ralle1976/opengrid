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
