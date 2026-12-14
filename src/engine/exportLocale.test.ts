import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { toLocalizedFormula } from './formulaLocale';
import { WorkbookEngine } from './workbookEngine';
import { buildXlsxBytes } from './io';
import { toBuffer } from './io/testFixtures';

// Umlauts enter the tests as escapes: the source file stays ASCII, so no
// editor or pipeline along the way can silently mangle the literal.
const HOUSES = 'H\u00e4user';

describe('engine stores canonical formulas', () => {
  it('rewrites German input to the canonical English spelling', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    try {
      engine.setCellInput(0, 2, 0, '=SUMME(A1;A2)');
      expect(engine.getRawInput(0, 2, 0)).toBe('=SUM(A1,A2)');

      engine.setCellInput(0, 3, 0, '=WENN(B4>100;"high";"low")');
      expect(engine.getRawInput(0, 3, 0)).toBe('=IF(B4>100,"high","low")');
    } finally {
      engine.destroy();
    }
  });

  it('round-trips plain text with umlauts unchanged', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    try {
      engine.setCellInput(0, 0, 0, HOUSES);
      expect(engine.getRawInput(0, 0, 0)).toBe(HOUSES);
    } finally {
      engine.destroy();
    }
  });

  it('prints the stored canonical formula in the locale of the user', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    try {
      engine.setCellInput(0, 2, 0, '=SUMME(A1;A2)');
      const raw = engine.getRawInput(0, 2, 0);
      expect(raw).toBe('=SUM(A1,A2)');
      // What a German user typed comes back for the formula bar, character for character.
      expect(toLocalizedFormula(raw, 'de')).toBe('=SUMME(A1;A2)');
    } finally {
      engine.destroy();
    }
  });
});

describe('xlsx export carries canonical function names', () => {
  it('writes SUM, never SUMME, into the OpenXML formulas', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    try {
      for (let row = 2; row < 7; row++) {
        engine.setCellInput(0, row, 1, String(row * 10));
      }
      engine.setCellInput(0, 2, 2, '=SUMME(B3:B7)');
      const bytes = buildXlsxBytes(engine, ['Sheet1']);
      const sheet = XLSX.read(toBuffer(bytes)).Sheets.Sheet1;

      // C3 (row 2, col 2) holds the formula; OpenXML stores canonical EN names.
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
});
