import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import type { ParsedSheetData } from '../../types/grid';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, buildXlsxBytes, parseWorkbookBuffer } from './index';
import { readZipEntry, toBuffer } from './testFixtures';

const tablesOf = (xml: string) =>
  [...xml.matchAll(/<table:table\b[^>]*>([\s\S]*?)<\/table:table>/g)].map((match) => match[1]);

const near = (actual: number, expected: number) => Math.abs(actual - expected) <= 6;

describe('ODS export structure (K9/K10)', () => {
  it('declares every column exactly once with a resolvable style', () => {
    const engine = new WorkbookEngine();
    const names = engine.loadSampleLedger().map((sheet) => sheet.name);
    const xml = readZipEntry(buildOdsBytes(engine, names), 'content.xml');
    engine.destroy();

    const tables = tablesOf(xml);
    expect(tables.map((body) => (body.match(/<table:table-column\b/g) ?? []).length)).toEqual([6, 3]);
    expect(xml).not.toMatch(/coundefined/);

    const defined = new Set([...xml.matchAll(/style:name="([^"]+)"/g)].map((match) => match[1]));
    const referenced = [...xml.matchAll(/table:style-name="([^"]+)"/g)].map((match) => match[1]);
    for (const name of referenced) {
      expect(defined.has(name), `unresolved table style "${name}"`).toBe(true);
    }
    expect(xml).not.toMatch(/style:name="co\d+"/);
  });

  it('round-trips column widths one to one in ODS and XLSX', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 2, 'wide');
    engine.setColumnWidth(0, 0, 240);
    engine.setColumnWidth(0, 2, 180);
    const files: Array<[Uint8Array, string]> = [
      [buildOdsBytes(engine, ['Sheet1']), 'widths.ods'],
      [buildXlsxBytes(engine, ['Sheet1']), 'widths.xlsx'],
    ];
    engine.destroy();

    for (const [bytes, filename] of files) {
      const [sheet] = parseWorkbookBuffer(toBuffer(bytes), filename);
      // The parser fills them in; the type also allows a hand-written sheet without them.
      const widths = sheet.colWidths ?? {};
      expect(Object.keys(widths).sort(), filename).toEqual(['0', '2']);
      expect(near(widths[0], 240), filename).toBe(true);
      expect(near(widths[2], 180), filename).toBe(true);
    }
  });

  it('keeps the sample ledger widths after an ODS round trip', () => {
    const engine = new WorkbookEngine();
    const names = engine.loadSampleLedger().map((sheet) => sheet.name);
    const sheets = parseWorkbookBuffer(toBuffer(buildOdsBytes(engine, names)), 'ledger.ods');
    engine.destroy();

    const widths = sheets[0].colWidths ?? {};
    expect(Object.keys(widths).sort()).toEqual(['0', '1', '2', '3', '4', '5']);
    expect(widths[0]).toBe(210);
  });

  it('round-trips the height of a row one to one in ODS and XLSX', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, 'Tall');
    engine.setRowHeight(0, 0, 72);
    const files: Array<[Uint8Array, string]> = [
      [buildOdsBytes(engine, ['Sheet1']), 'heights.ods'],
      [buildXlsxBytes(engine, ['Sheet1']), 'heights.xlsx'],
    ];
    engine.destroy();

    for (const [bytes, filename] of files) {
      const [sheet] = parseWorkbookBuffer(toBuffer(bytes), filename);
      const heights = sheet.rowHeights ?? {};
      expect(Object.keys(heights), filename).toEqual(['0']);
      expect(near(heights[0], 72), filename).toBe(true);
    }
  });

  it('leaves a row that was never sized out of the file', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, 'Plain');
    const bytes = buildXlsxBytes(engine, ['Sheet1']);
    engine.destroy();

    const [sheet] = parseWorkbookBuffer(toBuffer(bytes), 'plain.xlsx');
    expect(sheet.rowHeights ?? {}).toEqual({});
  });

  it('keeps the height of a row that holds no cell, in both formats', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, 'Only cell');
    // A row below the data, dragged taller: it has no cell of its own to be written with.
    engine.setRowHeight(0, 6, 64);
    const files: Array<[Uint8Array, string]> = [
      [buildOdsBytes(engine, ['Sheet1']), 'empty-row.ods'],
      [buildXlsxBytes(engine, ['Sheet1']), 'empty-row.xlsx'],
    ];
    engine.destroy();

    for (const [bytes, filename] of files) {
      const [sheet] = parseWorkbookBuffer(toBuffer(bytes), filename);
      const heights = sheet.rowHeights ?? {};
      expect(heights[6], filename).toBeDefined();
      expect(near(heights[6], 64), filename).toBe(true);
    }
  });
});

describe('export sheet names (K8)', () => {
  const roundTrip = (engine: WorkbookEngine, names: string[]): Array<[ParsedSheetData[], string]> => [
    [parseWorkbookBuffer(toBuffer(buildXlsxBytes(engine, names)), 'names.xlsx'), 'names.xlsx'],
    [parseWorkbookBuffer(toBuffer(buildOdsBytes(engine, names)), 'names.ods'), 'names.ods'],
  ];

  it('replaces names a format cannot store instead of failing the export', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'first', data: [[1]] },
      { name: 'second', data: [[2]] },
    ]);
    // Passed directly: the export must not depend on the caller having cleaned the names.
    const files = roundTrip(engine, ['a\\b', 'x'.repeat(40)]);
    engine.destroy();

    for (const [sheets, filename] of files) {
      expect(sheets.map((sheet) => sheet.name), filename).toEqual(['a_b', 'x'.repeat(31)]);
    }
  });

  it('tells sheets apart whose names only differ beyond 31 characters', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'first', data: [[1]] },
      { name: 'second', data: [[2]] },
    ]);
    const files = roundTrip(engine, [`${'A'.repeat(31)}1`, `${'A'.repeat(31)}2`]);
    engine.destroy();

    for (const [sheets, filename] of files) {
      expect(sheets.map((sheet) => sheet.name), filename).toEqual([
        'A'.repeat(31),
        `${'A'.repeat(27)} (2)`,
      ]);
    }
  });

  it('keeps a cross-sheet reference on the sheet it points at', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'Total', data: [["='Sales/EU'!A1 * 2"]] },
      { name: 'Sales/EU', data: [[10]] },
    ]);
    const files = roundTrip(engine, engine.getSheets().map((sheet) => sheet.name));
    engine.destroy();

    for (const [sheets, filename] of files) {
      expect(sheets.map((sheet) => sheet.name), filename).toEqual(['Total', 'Sales_EU']);
      expect(sheets[0].data[0][0], filename).toMatch(/^='?Sales_EU'?!A1 \* 2$/);
    }
  });
});

describe('export bytes', () => {
  it.each<[string, (engine: WorkbookEngine, names: string[]) => Uint8Array]>([
    ['xlsx', buildXlsxBytes],
    ['ods', buildOdsBytes],
  ])('%s exports a byte array that the download handler copies whole', (_format, build) => {
    const engine = new WorkbookEngine();
    const names = engine.loadSampleLedger().map((sheet) => sheet.name);
    const bytes = build(engine, names);
    engine.destroy();

    expect(ArrayBuffer.isView(bytes)).toBe(true);
    // What the download handler does with the result; an ArrayBuffer here would copy nothing.
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    expect([...copy]).toEqual([...bytes]);
    expect(parseWorkbookBuffer(toBuffer(copy), 'copy.bin')[0].data[0][0]).not.toBeNull();
  });
});

describe('export keeps a formula together with its result', () => {
  // A text, an error and a boolean: without a stored result a reader drops the cell, and a
  // spreadsheet that does not recalculate on load shows it empty.
  const FORMULAS = ['=IF(1<2,"On Budget","Over")', '=1/0', '=1=1'];
  const SHOWN = ['On Budget', '#DIV/0!', 'TRUE'];
  const bare = (formula: string | undefined) => formula?.replace(/\s+/g, '').replace(/;/g, ',');

  it.each<[string, (engine: WorkbookEngine, names: string[]) => Uint8Array]>([
    ['xlsx', buildXlsxBytes],
    ['ods', buildOdsBytes],
  ])('%s stores what each formula works out to', (format, build) => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Sheet1', data: [FORMULAS] }]);
    const bytes = build(engine, ['Sheet1']);
    engine.destroy();

    const sheet = XLSX.read(toBuffer(bytes)).Sheets.Sheet1;
    FORMULAS.forEach((formula, index) => {
      const cell = sheet[XLSX.utils.encode_cell({ r: 0, c: index })];
      expect(bare(cell?.f), `${format} keeps ${formula}`).toBe(bare(formula.slice(1)));
      expect(XLSX.utils.format_cell(cell), `${format} shows ${formula}`).toBe(SHOWN[index]);
    });
    // What went out comes back in.
    const [parsed] = parseWorkbookBuffer(toBuffer(bytes), `results.${format}`);
    expect(parsed.data[0]).toEqual(FORMULAS);
  });
});

describe('ODS sheet names and styles (M1)', () => {
  it('matches styles by sheet names that contain entity-like text', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'A&lt;B', data: [['x']] }]);
    engine.updateRangeStyle(
      0,
      { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
      { bold: true }
    );
    const [sheet] = parseWorkbookBuffer(toBuffer(buildOdsBytes(engine, ['A&lt;B'])), 'entities.ods');
    engine.destroy();

    expect(sheet.name).toBe('A&lt;B');
    expect((sheet.styles ?? {})['0:0']).toMatchObject({ bold: true });
  });
});

describe('merged cells round trip', () => {
  it('carries merged blocks through ODS and XLSX', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Sheet1', data: [['Head', 'x'], ['y', 'z']] }]);
    engine.mergeRange(0, { start: { row: 0, col: 0 }, end: { row: 1, col: 1 } });
    const files: Array<[Uint8Array, string]> = [
      [buildOdsBytes(engine, ['Sheet1']), 'merged.ods'],
      [buildXlsxBytes(engine, ['Sheet1']), 'merged.xlsx'],
    ];
    // The content.xml holds the anchor's span counts and the covered placeholders of the band.
    const odsXml = readZipEntry(files[0][0], 'content.xml');
    expect(odsXml).toContain('table:number-columns-spanned="2"');
    expect(odsXml).toContain('table:number-rows-spanned="2"');
    expect(odsXml).toContain('<table:covered-table-cell');
    engine.destroy();

    for (const [bytes, filename] of files) {
      const [sheet] = parseWorkbookBuffer(toBuffer(bytes), filename);
      expect(sheet.merges, filename).toEqual([{ minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 }]);
      // The anchor's value travels; the covered cells carry nothing, so the read matrix shrinks.
      expect(sheet.data, filename).toEqual([['Head']]);
    }
  });

  it('keeps a block below untouched rows when it reaches past the last written row', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Sheet1', data: [['Head']] }]);
    engine.mergeRange(0, { start: { row: 0, col: 0 }, end: { row: 2, col: 1 } });
    const [sheet] = parseWorkbookBuffer(toBuffer(buildOdsBytes(engine, ['Sheet1'])), 'deep.ods');
    engine.destroy();

    expect(sheet.merges).toEqual([{ minRow: 0, maxRow: 2, minCol: 0, maxCol: 1 }]);
  });
});
