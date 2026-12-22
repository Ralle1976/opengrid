import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';
import { buildOdsBytes, buildXlsxBytes } from './io';

const namesOf = (engine: WorkbookEngine) => engine.getSheets().map((sheet) => sheet.name);

describe('sheet names (K7/K8)', () => {
  it('rejects empty names, forbidden characters, reserved History, and names longer than 31 characters', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    const invalid = ['', '   ', 'a/b', 'a\\b', 'a?b', 'a*b', 'a[b]', 'a:b', "'quoted", 'History', 'history', 'x'.repeat(32)];

    for (const name of invalid) {
      expect(() => engine.renameSheet(0, name), JSON.stringify(name)).toThrow(/sheetName\./);
    }
    expect(() => engine.renameSheet(0, 'History')).toThrow(/sheetName\.reserved/);
    expect(namesOf(engine)).toEqual(['Sheet1']);
    engine.destroy();
  });

  it('renames imported History sheets and exports both xlsx and ods cleanly (#35)', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'History', data: [[42]] },
      { name: 'Total', data: [['=History!A1*2']] },
    ]);

    expect(namesOf(engine)).toEqual(['History (2)', 'Total']);
    expect(engine.getEvaluatedValue(1, 0, 0)).toBe(84);
    expect(() => buildXlsxBytes(engine, namesOf(engine))).not.toThrow();
    expect(() => buildOdsBytes(engine, namesOf(engine))).not.toThrow();
    // Even if a caller passes 'History' directly to export, fileSheets disambiguates it.
    expect(() => buildXlsxBytes(engine, ['History', 'Total'])).not.toThrow();
    expect(() => buildOdsBytes(engine, ['History', 'Total'])).not.toThrow();
    engine.destroy();
  });

  it('rejects a name that only differs in case from another sheet', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.renameSheet(0, 'REPORT');
    engine.addSheet();

    expect(() => engine.renameSheet(1, 'report')).toThrow(/sheetName\.taken/);
    expect(namesOf(engine)).toEqual(['REPORT', 'Sheet2']);
    engine.destroy();
  });

  it('allows a sheet to keep its own name in a different case', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');

    expect(engine.renameSheet(0, 'SHEET1').map((sheet) => sheet.name)).toEqual(['SHEET1']);
    expect(namesOf(engine)).toEqual(['SHEET1']);
    engine.destroy();
  });

  it('adds sheets without colliding with names that only differ in case', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('sheet2');
    engine.addSheet();
    engine.addSheet();

    // Numbered like in Excel: one more than the sheet count, skipping names that are taken.
    expect(namesOf(engine)).toEqual(['sheet2', 'Sheet3', 'Sheet4']);
    engine.destroy();
  });

  it('refuses to add a sheet beyond the sheet limit', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets(Array.from({ length: 100 }, (_, i) => ({ name: `S${i}`, data: [] })));

    expect(() => engine.addSheet()).toThrow(/sheets/i);
    expect(namesOf(engine)).toHaveLength(100);
    engine.destroy();
  });

  it('sanitizes imported names so that every export format accepts them', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: `${'A'.repeat(31)}1`, data: [[1]] },
      { name: `${'A'.repeat(31)}2`, data: [[2]] },
    ]);

    expect(namesOf(engine)).toEqual(['A'.repeat(31), `${'A'.repeat(27)} (2)`]);
    expect(() => buildXlsxBytes(engine, namesOf(engine))).not.toThrow();
    expect(() => buildOdsBytes(engine, namesOf(engine))).not.toThrow();
    engine.destroy();
  });

  it('keeps cross-sheet references working when an imported name has to be cleaned up', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'Sales/EU', data: [[10]] },
      { name: 'Total', data: [["='Sales/EU'!A1 * 2"]] },
    ]);

    expect(namesOf(engine)).toEqual(['Sales_EU', 'Total']);
    expect(engine.getRawInput(1, 0, 0)).toMatch(/^='?Sales_EU'?!A1 \* 2$/);
    expect(engine.getEvaluatedValue(1, 0, 0)).toBe(20);
    engine.destroy();
  });

  it('keeps references intact when a sheet is renamed to a name that needs quoting', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'Data', data: [[7]] },
      { name: 'Total', data: [['=Data!A1 * 2']] },
    ]);

    engine.renameSheet(0, "Bob's Data");
    expect(namesOf(engine)).toEqual(["Bob's Data", 'Total']);
    expect(engine.getRawInput(1, 0, 0)).toBe("='Bob''s Data'!A1 * 2");
    expect(engine.getEvaluatedValue(1, 0, 0)).toBe(14);
    engine.destroy();
  });

  it('reads a sheet named with a dot when a formula names it the way a spreadsheet writes it', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Budget.2025');
    engine.setCellInput(0, 0, 0, '5');
    engine.addSheet();
    engine.setCellInput(1, 0, 0, '=Budget.2025!A1 * 2');

    expect(engine.getRawInput(1, 0, 0)).toBe("='Budget.2025'!A1 * 2");
    expect(engine.getEvaluatedValue(1, 0, 0)).toBe(10);
    engine.destroy();
  });

  it('keeps the reference intact when a sheet is renamed to a name with a dot', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'Data', data: [[7]] },
      { name: 'Total', data: [['=Data!A1 * 2']] },
    ]);

    engine.renameSheet(0, 'Budget.2025');
    expect(engine.getRawInput(1, 0, 0)).toBe("='Budget.2025'!A1 * 2");
    expect(engine.getEvaluatedValue(1, 0, 0)).toBe(14);
    engine.undo();
    expect(namesOf(engine)).toEqual(['Data', 'Total']);
    expect(engine.getRawInput(1, 0, 0)).toBe('=Data!A1 * 2');
    engine.destroy();
  });

  it('keeps a reference to a sheet named with digits alone readable once the workbook is stored', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'Data', data: [[7]] },
      { name: 'Total', data: [['=Data!A1 * 2']] },
    ]);
    engine.renameSheet(0, '2025');
    engine.setCellInput(1, 1, 0, "='2025'!A1 + 1");

    // The way the workbook stores the two formulas is what a file carries.
    const stored = [engine.getRawInput(1, 0, 0), engine.getRawInput(1, 1, 0)];
    expect(stored).toEqual(["='2025'!A1 * 2", "='2025'!A1 + 1"]);
    const reopened = new WorkbookEngine();
    reopened.loadSheets([{ name: '2025', data: [[7]] }, { name: 'Total', data: [[stored[0]], [stored[1]]] }]);
    expect(reopened.getEvaluatedValue(1, 0, 0)).toBe(14);
    expect(reopened.getEvaluatedValue(1, 1, 0)).toBe(8);
    engine.destroy();
    reopened.destroy();
  });

  it('keeps a quoted sheet name as it was typed, whatever it holds', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('A;B');
    engine.setCellInput(0, 0, 0, '7');
    engine.addSheet();
    engine.setCellInput(1, 0, 0, "='A;B'!A1 * 2");
    engine.setCellInput(1, 1, 0, "=SUMME('A;B'!A1;1)");

    expect(engine.getRawInput(1, 0, 0)).toBe("='A;B'!A1 * 2");
    expect(engine.getRawInput(1, 1, 0)).toBe("=SUM('A;B'!A1,1)");
    expect(engine.getEvaluatedValue(1, 0, 0)).toBe(14);
    expect(engine.getEvaluatedValue(1, 1, 0)).toBe(8);
    engine.destroy();
  });
});
