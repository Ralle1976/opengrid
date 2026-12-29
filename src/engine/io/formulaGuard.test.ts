// The cells a file brings whose formula would make another program act: the guard
// keeps them as texts, in either format, wherever the file spells the formula.

import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import type { RawCellValue } from '../../types/grid';
import type { FormulaRisk } from './formulaSafety';
import { buildWorkbookFile, parseWorkbookFile } from './index';
import { escapeXmlText } from './xml';
import { patchZipEntry, textBytes, toBuffer, workbookBytes, type WorkbookSheet } from './testFixtures';
import { DDE, NET, parsedOf, sheetPart } from './formulaGuardFixture';

// The same, spelled the way the audit of the wave found it: a DDE call as a function, a link to a sheet
// whose name is not spelled in ASCII, a pipe behind a run a file reads back as a character, a feed.
const AUDIT: Array<[string, FormulaRisk]> = [
  ['=DDE("cmd","/C calc","A0")', 'dde'],
  ['=[1]Übersicht!A1', 'external'],
  ["=cmd_x007c_' /C calc'!A0", 'dde'],
  ['=IMPORTFEED("https://example.invalid/feed")', 'network'],
];
// A number, two cells that begin like a formula, an ordinary formula, and a word.
const ROWS: RawCellValue[][] = [[1], [`=${NET}`], [`=${DDE}`], ['=A1+1'], ['word']];
const ledgerOf = (name = 'Data'): WorkbookSheet[] => [[name, ROWS]];

/** Every formula a sheet of either format holds: Excel keeps it in `<f>`, the text document in an attribute. */
const formulasIn = (part: string): string[] => part.match(/<f[ >]|table:formula="/g) ?? [];

/** The fixture with a real formula in a cell, the way Excel keeps it. */
function xlsxWithFormulas(rows: RawCellValue[][], cells: Array<[row: number, formula: string]>): Uint8Array {
  const bytes = patchZipEntry(workbookBytes('xlsx', [['Data', rows]]), 'xl/worksheets/sheet1.xml', (xml) =>
    cells.reduce(
      (next, [row, formula]) =>
        next.replace(
          new RegExp(`<c r="A${row + 1}"[^>]*>[\\s\\S]*?</c>`),
          () => `<c r="A${row + 1}"><f>${escapeXmlText(formula)}</f><v>0</v></c>`
        ),
      xml
    )
  );
  // A fixture that did not take would try the text cells a second time.
  for (const [row] of cells) expect(sheetPart(bytes, 'xlsx')).toContain(`<c r="A${row + 1}"><f>`);
  return bytes;
}

/** The fixture with a real formula in a cell, the way the text document keeps it. */
function odsWithFormulas(rows: RawCellValue[][], cells: Array<[row: number, formula: string]>): Uint8Array {
  const bytes = patchZipEntry(workbookBytes('ods', [['Data', rows]]), 'content.xml', (content) =>
    cells.reduce((next, [, formula]) => {
      // What the library wrote for the row is a string whose text is the formula with its sign.
      const text = `<table:table-cell office:value-type="string"><text:p>${escapeXmlText(`=${formula}`)}</text:p></table:table-cell>`;
      return next.replace(
        text,
        () =>
          `<table:table-cell table:formula="of:=${escapeXmlText(formula)}" office:value-type="float" office:value="0"><text:p>0</text:p></table:table-cell>`
      );
    }, content)
  );
  for (const [, formula] of cells) expect(sheetPart(bytes, 'ods')).toContain(`table:formula="of:=${escapeXmlText(formula)}"`);
  return bytes;
}

/** What the reader hands over for the sheet of the fixture, the two cells kept as text. */
const KEPT = {
  data: [[1], [`'=${NET}`], [`'=${DDE}`], ['=A1+1'], ['word']],
  unsafeCells: [
    { row: 1, col: 0, risk: 'network' },
    { row: 2, col: 0, risk: 'dde' },
  ],
};
const KEPT_CELLS = [{ sheet: 'Data', cells: KEPT.unsafeCells }];

/** A workbook that holds the two cells as text and row 4 as a formula, the way the import of the fixture leaves it. */
function keptEngine(): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.loadWorkbook(parsedOf(xlsxWithFormulas(ROWS, [[3, 'A1+1']]), 'kept.xlsx').sheets);
  return engine;
}

describe('a cell whose formula would make another program act (G2-12)', () => {
  it.each(['xlsx', 'ods'] as const)('keeps a text cell that begins like a formula as text, from an .%s', (kind) => {
    expect(parsedOf(workbookBytes(kind, ledgerOf()), `text.${kind}`).sheets[0]).toMatchObject(KEPT);
  });

  it('keeps a formula cell of an .xlsx as the text it spells', () => {
    expect(parsedOf(xlsxWithFormulas(ROWS, [[1, NET], [2, DDE]]), 'formula.xlsx').sheets[0]).toMatchObject(KEPT);
  });

  it('keeps a formula cell of an .ods as the text it spells', () => {
    expect(parsedOf(odsWithFormulas(ROWS, [[1, NET], [2, DDE]]), 'formula.ods').sheets[0]).toMatchObject({
      // The library reads the pipe of that format as a semicolon; the guard reads the semicolon as the pipe.
      data: [[1], [`'=${NET}`], ["'=CMD;' /C calc'!A0"], ['=A1+1'], ['word']],
      unsafeCells: KEPT.unsafeCells,
    });
  });

  it('leaves the rows of an inline array of an .ods apart, and the formula a formula', () => {
    const bytes = odsWithFormulas([[1], ['=SUM([.A1];{1;2|3,4})']], [[1, 'SUM([.A1];{1;2|3,4})']]);

    const sheet = parsedOf(bytes, 'array.ods').sheets[0];

    expect(sheet.data).toEqual([[1], ['=SUM(A1,{1,2;3,4})']]);
    expect(sheet.unsafeCells).toBeUndefined();
  });

  it('leaves an ordinary formula a formula, and tells of no cell', () => {
    const parsed = parsedOf(workbookBytes('xlsx', [['Data', [[1], ['=A1+1']]]], { formulas: true }), 'plain.xlsx');
    const engine = new WorkbookEngine();
    engine.loadWorkbook(parsed.sheets);

    expect(parsed.sheets[0].unsafeCells).toBeUndefined();
    expect(parsed.unsafeNames).toBeUndefined();
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe(2);
    engine.destroy();
  });

  it.each(['xlsx', 'ods'] as const)('writes the kept cells into an .%s as text, and no formula', (kind) => {
    const engine = keptEngine();
    const file = buildWorkbookFile(engine, ['Data'], kind);
    engine.destroy();
    const part = sheetPart(file.bytes, kind);

    expect(file.unsafe).toEqual(KEPT_CELLS);
    // The ordinary formula is the only one the file holds.
    expect(formulasIn(part)).toHaveLength(1);
    expect(part).toContain(escapeXmlText(`=${NET}`));
    expect(part).toContain(escapeXmlText(`=${DDE}`));
  });

  it.each(['xlsx', 'ods'] as const)('reads its own .%s back to the same text', (kind) => {
    const engine = keptEngine();
    const file = buildWorkbookFile(engine, ['Data'], kind);
    engine.destroy();

    expect(parsedOf(file.bytes, `again.${kind}`).sheets[0]).toMatchObject(KEPT);
  });

  it('keeps a formula typed into the grid as text as well', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Data', data: [[1]] }]);
    engine.setCellInput(0, 0, 0, `=${DDE}`);
    const file = buildWorkbookFile(engine, ['Data'], 'xlsx');
    engine.destroy();

    expect(file.unsafe).toEqual([{ sheet: 'Data', cells: [{ row: 0, col: 0, risk: 'dde' }] }]);
    expect(formulasIn(sheetPart(file.bytes, 'xlsx'))).toHaveLength(0);
  });

  it.each(['xlsx', 'ods'] as const)('keeps what the audit found as text as well, in an .%s', (kind) => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Data', data: AUDIT.map(() => [1]) }]);
    AUDIT.forEach(([formula], row) => engine.setCellInput(0, row, 0, formula));
    const file = buildWorkbookFile(engine, ['Data'], kind);
    engine.destroy();

    expect(file.unsafe).toEqual([
      { sheet: 'Data', cells: AUDIT.map(([, risk], row) => ({ row, col: 0, risk })) },
    ]);
    expect(formulasIn(sheetPart(file.bytes, kind))).toHaveLength(0);
  });

  // A link the guard did not see: a quote written twice in the name of the sheet, a blank in front of the
  // `!` or the `#` (#95).
  const SLIPS = ["[Book.xlsx]'Sheet''1'!A1", "'[Book.xlsx]Sheet1' !A1", "'http://evil/x.ods' #$Sheet1.A1"];

  it.each(['xlsx', 'ods'] as const)('keeps a link behind a doubled quote or a blank as text, from a formula cell of an .%s (#95)', (kind) => {
    // The fixture of the text document finds the cell by the text the library wrote for the formula.
    const rows = [[1], ...SLIPS.map((formula) => [`=${formula}`])];
    const cells: Array<[number, string]> = [[1, SLIPS[0]], [2, SLIPS[1]], [3, SLIPS[2]]];
    const bytes = kind === 'xlsx' ? xlsxWithFormulas(rows, cells) : odsWithFormulas(rows, cells);
    // The library reads the address of the text document without its dollar.
    const read = kind === 'ods' ? SLIPS.map((formula) => formula.replace('#$', '#')) : SLIPS;

    expect(parsedOf(bytes, `slips.${kind}`).sheets[0]).toMatchObject({
      data: [[1], ...read.map((formula) => [`'=${formula}`])],
      unsafeCells: [1, 2, 3].map((row) => ({ row, col: 0, risk: 'external' })),
    });
  });

  it.each(['xlsx', 'ods'] as const)('keeps a link behind a doubled quote or a blank as text, typed into the grid, in an .%s (#95)', (kind) => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Data', data: SLIPS.map(() => [1]) }]);
    SLIPS.forEach((formula, row) => engine.setCellInput(0, row, 0, `=${formula}`));
    const file = buildWorkbookFile(engine, ['Data'], kind);
    engine.destroy();

    expect(file.unsafe).toEqual([
      { sheet: 'Data', cells: SLIPS.map((_, row) => ({ row, col: 0, risk: 'external' })) },
    ]);
    expect(formulasIn(sheetPart(file.bytes, kind))).toHaveLength(0);
  });

  it('keeps a DDE function, a link of another alphabet and a feed as text, from a formula cell of an .xlsx', () => {
    const rows = [[1], ['x'], ['x'], ['x']];
    const bytes = xlsxWithFormulas(rows, [
      [1, 'DDE("cmd","/C calc","A0")'],
      [2, '[1]Übersicht!A1'],
      [3, 'IMPORTFEED("https://example.invalid/feed")'],
    ]);

    expect(parsedOf(bytes, 'audit.xlsx').sheets[0]).toMatchObject({
      data: [[1], [`'=DDE("cmd","/C calc","A0")`], ["'=[1]Übersicht!A1"], [`'=IMPORTFEED("https://example.invalid/feed")`]],
      unsafeCells: [
        { row: 1, col: 0, risk: 'dde' },
        { row: 2, col: 0, risk: 'external' },
        { row: 3, col: 0, risk: 'network' },
      ],
    });
  });

  it('keeps a DDE function and a link of another alphabet as text, from a formula cell of an .ods', () => {
    // The separators of that file are its own; the guard reads the call, not the signs between its arguments.
    const rows = [[1], ['=DDE("cmd";"/C calc";"A0")'], ['=[1]Übersicht!A1']];
    const bytes = odsWithFormulas(rows, [
      [1, 'DDE("cmd";"/C calc";"A0")'],
      [2, '[1]Übersicht!A1'],
    ]);

    expect(parsedOf(bytes, 'audit.ods').sheets[0]).toMatchObject({
      data: [[1], [`'=DDE("cmd","/C calc","A0")`], ["'=[1]Übersicht!A1"]],
      unsafeCells: [
        { row: 1, col: 0, risk: 'dde' },
        { row: 2, col: 0, risk: 'external' },
      ],
    });
  });

  it('reads the run a file writes for a character, and keeps the formula it spells as text', () => {
    const rows = [[1], ['x']];
    const bytes = xlsxWithFormulas(rows, [[1, "cmd_x007c_' /C calc'!A0"]]);

    expect(parsedOf(bytes, 'run.xlsx').sheets[0]).toMatchObject({
      data: [[1], ["'=cmd|' /C calc'!A0"]],
      unsafeCells: [{ row: 1, col: 0, risk: 'dde' }],
    });
  });

  it('closes the file again after the workbook came back from its saved copy', () => {
    // A saved copy holds the sheet as a matrix, and what began like a formula comes back as one.
    const before = keptEngine();
    const saved = before.extractSheetMatrix(0, true);
    before.destroy();
    const engine = new WorkbookEngine();
    engine.loadWorkbook([{ name: 'Data', data: saved }]);
    const file = buildWorkbookFile(engine, ['Data'], 'xlsx');
    engine.destroy();

    expect(file.unsafe).toEqual(KEPT_CELLS);
    expect(formulasIn(sheetPart(file.bytes, 'xlsx'))).toHaveLength(1);
  });

  it('keeps a formula with a stray semicolon from an .ods, whatever made the engine hold it', () => {
    // The engine reads a semicolon as a comma itself; the gate at the last door does not rely on that.
    const held = [[1], ['=A1;A1'], ['=SUM({1,2;3,4})']];
    const engine = {
      extractSheetMatrix: () => held,
      getEvaluatedValue: () => '#ERROR!',
      getLocale: () => 'en-US',
      getSheets: () => [],
      names: { list: () => [] },
    } as unknown as WorkbookEngine;
    const ods = buildWorkbookFile(engine, ['Data'], 'ods');
    const xlsx = buildWorkbookFile(engine, ['Data'], 'xlsx');
    const part = sheetPart(ods.bytes, 'ods');

    // Into an .xlsx a semicolon is no pipe; the rows of an inline array keep their mark in either file.
    expect(ods.unsafe).toEqual([{ sheet: 'Data', cells: [{ row: 1, col: 0, risk: 'dde' }] }]);
    expect(xlsx.unsafe).toEqual([]);
    expect(formulasIn(part)).toHaveLength(1);
    expect(formulasIn(sheetPart(xlsx.bytes, 'xlsx'))).toHaveLength(2);
    expect(part).toContain('{1;2|3;4}');
  });

  it('tells a kept cell under the name the file gives its sheet', () => {
    // The library gives a sheet of Excel at most 31 letters; the workbook may hold more.
    const long = 'North'.repeat(8);
    const engine = new WorkbookEngine();
    engine.loadWorkbook([{ ...parsedOf(workbookBytes('xlsx', ledgerOf()), 'kept.xlsx').sheets[0], name: long }]);
    const file = buildWorkbookFile(engine, [long], 'xlsx');
    engine.destroy();

    expect(file.unsafe[0].sheet).toBe(long.slice(0, 31));
  });

  it('retains the neutralizing apostrophe for unsafe formulas imported from CSV/TSV (#82)', () => {
    const csv = [
      'Kind,Formula',
      `net,=${NET}`,
      `dde_fn,=DDE("cmd","/C calc","A0")`,
      `dde_pipe,=${DDE}`,
      'ext,=[1]Sheet1!A1',
      'macro,=EXEC("calc")',
      'safe,=1+2',
    ].join('\n');
    const parsed = parseWorkbookFile(toBuffer(textBytes(csv)), 'unsafe.csv');
    const sheet = parsed.sheets[0];

    expect(sheet.unsafeCells).toEqual([
      { row: 1, col: 1, risk: 'network' },
      { row: 2, col: 1, risk: 'dde' },
      { row: 3, col: 1, risk: 'dde' },
      { row: 4, col: 1, risk: 'external' },
      { row: 5, col: 1, risk: 'macro4' },
    ]);
    for (let r = 1; r <= 5; r++) {
      expect(String(sheet.data[r][1]).startsWith("'=")).toBe(true);
    }

    const engine = new WorkbookEngine();
    engine.loadWorkbook(parsed.sheets);
    for (let r = 1; r <= 5; r++) {
      expect(engine.isFormulaCell(0, r, 1)).toBe(false);
      expect(engine.cellDisplay(0, r, 1).startsWith('=')).toBe(true);
    }
    expect(engine.isFormulaCell(0, 6, 1)).toBe(true);
    expect(engine.getEvaluatedValue(0, 6, 1)).toBe(3);

    // Defense-in-depth: even if a caller passes unsafeCells without a leading apostrophe, loadWorkbook neutralizes it.
    engine.loadWorkbook([
      {
        name: 'Direct',
        data: [[`=${NET}`]],
        unsafeCells: [{ row: 0, col: 0, risk: 'network' }],
      },
    ]);
    expect(engine.isFormulaCell(0, 0, 0)).toBe(false);
    expect(engine.cellDisplay(0, 0, 0)).toBe(`=${NET}`);
    engine.destroy();
  });

  it('drops unsafe validation formulas on ODS import, session load, and XLSX/ODS export (#85)', () => {
    const unsafeConditions = [
      `of:cell-content-is-in-list(${NET})`,
      'of:cell-content-is-in-list(DDE("cmd";"/C calc";"A0"))',
      "of:cell-content-is-in-list(['file:///c:/other.ods'#$Sheet1.A1])",
      'of:cell-content-is-whole-number() and of:cell-content-is-greater-than(EXEC("calc"))',
    ];
    const defs = unsafeConditions
      .map(
        (cond, i) =>
          `<table:content-validation table:name="v${i}" table:condition="${escapeXmlText(cond)}" table:base-cell-address="$Data.$A$1"/>`
      )
      .join('');
    const ods = patchZipEntry(workbookBytes('ods', [['Data', [['a']]]]), 'content.xml', (xml) =>
      xml
        .replace('<table:table ', `<table:content-validations>${defs}</table:content-validations><table:table `)
        .replace('<table:table-cell ', '<table:table-cell table:content-validation-name="v0" ')
    );
    expect(parsedOf(ods, 'unsafe-val.ods').sheets[0].validations).toBeUndefined();

    // Tampered session load and export gates also refuse unsafe validation formulas.
    const engine = new WorkbookEngine();
    engine.loadWorkbook([
      {
        name: 'Data',
        data: [[1]],
        validations: [
          { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0, type: 'list', formula1: `=${NET}` },
          { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0, type: 'whole', operator: 'between', formula1: '1', formula2: '=[1]Sheet1!A1' },
        ],
      },
    ]);
    expect(engine.getSheets()[0].validations).toBeUndefined();
    // Even if attached directly onto engine state, neither XLSX nor ODS exports write them.
    engine.setValidations(0, [
      { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0, type: 'whole', operator: 'greaterThan', formula1: `=${DDE}` },
    ]);
    expect(sheetPart(buildWorkbookFile(engine, ['Data'], 'xlsx').bytes, 'xlsx')).not.toContain('dataValidations');
    expect(sheetPart(buildWorkbookFile(engine, ['Data'], 'ods').bytes, 'ods')).not.toContain('content-validations');
    engine.destroy();
  });
});