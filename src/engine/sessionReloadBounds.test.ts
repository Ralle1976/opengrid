import { describe, expect, it } from 'vitest';
import { restoreSnapshot, snapshotOfWorkbook } from '../hooks/sessionRestore';
import type { CellStyle } from '../types/grid';
import { buildOdsBytes, buildWorkbookFile, parseWorkbookBuffer, parseWorkbookFile } from './io';
import { textBytes, toBuffer } from './io/testFixtures';
import { MAX_ROWS } from './limits';
import { WorkbookEngine } from './workbookEngine';

describe('session reload text literals and template bounds (#90, #93)', () => {
  it('keeps C2-neutralized formulas and literal "=" text as text across repeated session reloads (#90)', () => {
    const csv = [
      'Item,Value',
      'Bad,=WEBSERVICE("https://example.invalid/x")',
      "Literal,'=10+5",
      'Safe,=10+5',
    ].join('\n');
    const imported = parseWorkbookFile(toBuffer(textBytes(csv)), 'unsafe.csv');
    const engine = new WorkbookEngine('en');
    engine.loadWorkbook(imported.sheets);
    engine.setCellInput(0, 4, 1, "'00123");
    engine.setCellInput(0, 5, 1, "''quoted");

    expect(engine.isFormulaCell(0, 1, 1)).toBe(false);
    expect(engine.isFormulaCell(0, 2, 1)).toBe(false);
    expect(engine.isFormulaCell(0, 3, 1)).toBe(true);
    expect(engine.getEvaluatedValue(0, 3, 1)).toBe(15);

    const cursor = {
      activeSheetIndex: 0,
      activeCell: { row: 0, col: 0 },
      selection: { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
    };

    // Reload twice to confirm text-literal markers are idempotent and never double-quoted.
    const snap1 = snapshotOfWorkbook(engine, cursor);
    engine.destroy();

    const reloaded1 = new WorkbookEngine('en');
    restoreSnapshot(reloaded1, snap1);
    const snap2 = snapshotOfWorkbook(reloaded1, cursor);
    reloaded1.destroy();

    const reloaded2 = new WorkbookEngine('en');
    restoreSnapshot(reloaded2, snap2);

    expect(reloaded2.isFormulaCell(0, 1, 1)).toBe(false);
    expect(reloaded2.isTextLiteralCell(0, 1, 1)).toBe(true);
    expect(reloaded2.getEvaluatedValue(0, 1, 1)).toBe('=WEBSERVICE("https://example.invalid/x")');

    expect(reloaded2.isFormulaCell(0, 2, 1)).toBe(false);
    expect(reloaded2.isTextLiteralCell(0, 2, 1)).toBe(true);
    expect(reloaded2.getEvaluatedValue(0, 2, 1)).toBe('=10+5');

    expect(reloaded2.isFormulaCell(0, 3, 1)).toBe(true);
    expect(reloaded2.getEvaluatedValue(0, 3, 1)).toBe(15);

    expect(reloaded2.getEvaluatedValue(0, 4, 1)).toBe('00123');
    expect(reloaded2.getEvaluatedValue(0, 5, 1)).toBe("'quoted");

    // Exporting after reload keeps neutralized unsafe formulas and '=10+5 as text, not live formulas.
    const xlsx = buildWorkbookFile(reloaded2, ['unsafe'], 'xlsx');
    const ods = buildWorkbookFile(reloaded2, ['unsafe'], 'ods');
    reloaded2.destroy();

    expect(xlsx.unsafe).toEqual([{ sheet: 'unsafe', cells: [{ row: 1, col: 1, risk: 'network' }] }]);
    expect(ods.unsafe).toEqual([{ sheet: 'unsafe', cells: [{ row: 1, col: 1, risk: 'network' }] }]);

    const reXlsx = parseWorkbookBuffer(toBuffer(xlsx.bytes), 're.xlsx')[0];
    const reOds = parseWorkbookBuffer(toBuffer(ods.bytes), 're.ods')[0];
    expect(reXlsx.textCells).toContain('2:1');
    expect(reOds.textCells).toContain('2:1');

    // Defense-in-depth: legacy/tampered snapshots missing textCells still neutralize unsafe formulas on load.
    const legacyEngine = new WorkbookEngine('en');
    restoreSnapshot(legacyEngine, {
      sheets: [
        {
          name: 'Legacy',
          data: [['=WEBSERVICE("https://example.invalid/legacy")', '=EXEC("calc")', '=10+5']],
          colWidths: {},
          styles: {},
        },
      ],
      activeSheetIndex: 0,
      activeCell: { row: 0, col: 0 },
      selection: { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
    });
    expect(legacyEngine.isFormulaCell(0, 0, 0)).toBe(false);
    expect(legacyEngine.isFormulaCell(0, 0, 1)).toBe(false);
    expect(legacyEngine.isFormulaCell(0, 0, 2)).toBe(true);
    expect(legacyEngine.getEvaluatedValue(0, 0, 2)).toBe(15);
    legacyEngine.destroy();
  });

  it('preserves template bounds, rowHeights, merges, sibling metadata, and whole-column validations across reload (#93)', () => {
    const styles: Record<string, CellStyle> = {};
    for (let row = 0; row <= 200; row++) styles[`${row}:0`] = { fillColor: 'FFEEAA' };

    const engine = new WorkbookEngine('en');
    const loaded = engine.loadWorkbook([
      {
        name: 'Template',
        data: [['Header']],
        styles,
        colWidths: { 30: 222 },
        rowHeights: { 200: 48 },
        merges: [
          { minRow: 199, maxRow: 200, minCol: 0, maxCol: 1 },
          // Completely out-of-bounds tampered merge must be dropped rather than teleported.
          { minRow: 50000, maxRow: 50001, minCol: 0, maxCol: 1 },
        ],
        comments: { '200:30': { text: 'Far note' } },
        hyperlinks: { '198:30': { target: 'https://example.org/far' } },
        hiddenRows: [195],
        hiddenCols: [29],
        conditionalFormats: [
          {
            id: 'cf-far',
            minRow: 190,
            maxRow: 200,
            minCol: 0,
            maxCol: 0,
            kind: 'cellValue',
            operator: 'greaterThan',
            value: '0',
            fillColor: 'FFEEAA',
          },
        ],
        filter: { minRow: 0, maxRow: 180, minCol: 0, maxCol: 20, columns: [] },
        charts: [{ id: 'ch-far', kind: 'bar', title: 'Far', minRow: 0, maxRow: 180, minCol: 0, maxCol: 2 }],
        validations: [{ minRow: 1, maxRow: MAX_ROWS - 1, minCol: 0, maxCol: 0, type: 'list', formula1: 'Yes,No' }],
      },
    ]);

    expect(loaded.sheets[0].rows).toBe(211);
    expect(loaded.sheets[0].cols).toBe(35);
    expect(loaded.sheets[0].rowHeights).toEqual({ 200: 48 });
    expect(loaded.sheets[0].merges).toEqual([{ minRow: 199, maxRow: 200, minCol: 0, maxCol: 1 }]);
    expect(loaded.sheets[0].validations?.[0].maxRow).toBe(MAX_ROWS - 1);

    const snapshot = snapshotOfWorkbook(engine, {
      activeSheetIndex: 0,
      activeCell: { row: 0, col: 0 },
      selection: { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
    });
    engine.destroy();

    const reloaded = new WorkbookEngine('en');
    const view = restoreSnapshot(reloaded, snapshot);
    const meta = view.sheets[0];

    expect(meta.rows).toBe(211);
    expect(meta.cols).toBe(35);
    expect(meta.rowHeights).toEqual({ 200: 48 });
    expect(meta.merges).toEqual([{ minRow: 199, maxRow: 200, minCol: 0, maxCol: 1 }]);
    expect(meta.comments?.['200:30']).toEqual({ text: 'Far note' });
    expect(meta.hyperlinks?.['198:30']).toEqual({ target: 'https://example.org/far' });
    expect(meta.hiddenRows).toEqual([195]);
    expect(meta.hiddenCols).toEqual([29]);
    expect(meta.conditionalFormats?.[0]).toMatchObject({ minRow: 190, maxRow: 200 });
    expect(meta.filter).toMatchObject({ minRow: 0, maxRow: 180, minCol: 0, maxCol: 20 });
    expect(meta.charts?.[0]).toMatchObject({ minRow: 0, maxRow: 180 });
    expect(meta.validations?.[0]).toMatchObject({ minRow: 1, maxRow: MAX_ROWS - 1 });

    // ODS export also keeps late merges and rowHeights intact after reload.
    const odsBytes = buildOdsBytes(reloaded, ['Template']);
    reloaded.destroy();
    const reOds = parseWorkbookBuffer(toBuffer(odsBytes), 'template-reloaded.ods')[0];
    expect(reOds.rowHeights?.[200]).toBe(48);
    expect(reOds.merges).toContainEqual({ minRow: 199, maxRow: 200, minCol: 0, maxCol: 1 });
  });

  it('tells of a formula typed into the grid that the reload keeps as text, and not of a cell a copy holds as text already (#94)', () => {
    const engine = new WorkbookEngine('en');
    engine.loadSheets([{ name: 'Links', data: [] }]);
    engine.setCellInput(0, 0, 0, '=HYPERLINK("https://example.invalid", "x")');
    engine.setCellInput(0, 1, 0, '=A1&"!"');
    expect(engine.isFormulaCell(0, 0, 0)).toBe(true);
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe('x!');

    const cursor = {
      activeSheetIndex: 0,
      activeCell: { row: 0, col: 0 },
      selection: { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
    };
    const snap = snapshotOfWorkbook(engine, cursor);
    engine.destroy();

    const reloaded = new WorkbookEngine('en');
    const view = restoreSnapshot(reloaded, snap);
    expect(reloaded.isFormulaCell(0, 0, 0)).toBe(false);
    expect(reloaded.getEvaluatedValue(0, 1, 0)).toBe('=HYPERLINK("https://example.invalid", "x")!');
    expect(view.keptCells).toBe(1);

    // The cell is text in the copy that is saved from now on, so the next start has nothing more to say.
    const again = restoreSnapshot(new WorkbookEngine('en'), snapshotOfWorkbook(reloaded, cursor));
    expect(again.keptCells).toBeUndefined();
    reloaded.destroy();
  });

  it('drops a rule that lies past the last row of the grid, and keeps one on that row (#94)', () => {
    const engine = new WorkbookEngine('en');
    const loaded = engine.loadWorkbook([
      {
        name: 'One',
        data: [['only']],
        validations: [
          { minRow: MAX_ROWS, maxRow: MAX_ROWS + 4, minCol: 0, maxCol: 0, type: 'list', formula1: 'Yes,No' },
          { minRow: MAX_ROWS - 1, maxRow: MAX_ROWS - 1, minCol: 1, maxCol: 1, type: 'list', formula1: 'Yes,No' },
        ],
      },
    ]);
    expect(loaded.sheets[0].validations).toEqual([
      { minRow: MAX_ROWS - 1, maxRow: MAX_ROWS - 1, minCol: 1, maxCol: 1, type: 'list', formula1: 'Yes,No' },
    ]);
    // The sheet reaches the row of the rule it keeps.
    expect(loaded.sheets[0].rows).toBe(MAX_ROWS);
    engine.destroy();

    const past = new WorkbookEngine('en').loadWorkbook([
      {
        name: 'One',
        data: [['only']],
        validations: [{ minRow: MAX_ROWS + 2, maxRow: MAX_ROWS + 2, minCol: 0, maxCol: 0, type: 'list', formula1: 'Yes,No' }],
      },
    ]);
    expect(past.sheets[0].validations).toBeUndefined();
    expect(past.sheets[0].rows).toBe(50);
  });
});
