import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { nameLedger } from '../testFixtures';
import { buildOdsBytes, buildXlsxBytes } from './export';
import { fileNames } from './fileNames';
import { parseWorkbookFile } from './workbookImport';
import { readZipEntry, toBuffer } from './testFixtures';

/** Two sheets: a rate, a range and a sum over both on the first, and a name that belongs to the second alone. */
function namedLedger(): WorkbookEngine {
  const engine = nameLedger();
  const [first, second] = engine.getSheets();
  engine.names.define({ name: 'Rate', expression: '0.19', comment: 'VAT', contextSheetId: first.id });
  engine.names.define({ name: 'Values', expression: 'A1:A3', contextSheetId: first.id });
  engine.names.define({ name: 'Gross', expression: 'SUM(Values)*(1+Rate)', contextSheetId: first.id });
  engine.names.define({ name: 'Local', expression: 'A1', sheetId: second.id, contextSheetId: second.id });
  engine.setCellInput(0, 3, 0, '=Gross');
  return engine;
}

// The names of the workbook come first, by their letters; then the ones of a sheet.
const KEPT = [
  { name: 'Gross', expression: '=SUM(Values)*(1+Rate)' },
  { name: 'Rate', expression: '=0.19', comment: 'VAT' },
  { name: 'Values', expression: '=Sheet1!$A$1:$A$3' },
  { name: 'Local', expression: '=Sheet2!$A$1', sheetIndex: 1 },
];

describe('the names written into a file', () => {
  it('write the names of the workbook into an .xlsx, a local one with the place of its sheet', () => {
    const engine = namedLedger();
    const bytes = buildXlsxBytes(engine, ['Sheet1', 'Sheet2']);
    engine.destroy();

    const read = XLSX.read(bytes, { type: 'array' }) as XLSX.WorkBook;
    expect(read.Workbook?.Names).toEqual([
      { Name: 'Gross', Ref: 'SUM(Values)*(1+Rate)' },
      { Name: 'Rate', Ref: '0.19', Comment: 'VAT' },
      { Name: 'Values', Ref: 'Sheet1!$A$1:$A$3' },
      { Name: 'Local', Ref: 'Sheet2!$A$1', Sheet: 1 },
    ]);
    expect(readZipEntry(bytes, 'xl/workbook.xml')).toContain('<definedNames>');
  });

  it('escape a comment on its way into an .xlsx, so that a quote in it does not tear the part open', () => {
    const engine = nameLedger();
    engine.names.define({ name: 'Note', expression: '42', comment: 'VAT <19%> & "more"', contextSheetId: engine.getSheets()[0].id });
    const bytes = buildXlsxBytes(engine, ['Sheet1', 'Sheet2']);
    engine.destroy();

    expect(readZipEntry(bytes, 'xl/workbook.xml')).toContain(
      '<definedName name="Note" comment="VAT &lt;19%&gt; &amp; &quot;more&quot;">42</definedName>'
    );
    expect(parseWorkbookFile(toBuffer(bytes), 'note.xlsx').definedNames).toEqual([
      { name: 'Note', expression: '=42', comment: 'VAT <19%> & "more"' },
    ]);
  });

  it('step into the block the library wrote for a filter, for the schema allows one', () => {
    const engine = namedLedger();
    engine.setAutoFilter(0, { minRow: 0, maxRow: 2, minCol: 0, maxCol: 0 });
    const bytes = buildXlsxBytes(engine, ['Sheet1', 'Sheet2']);
    engine.destroy();
    const xml = readZipEntry(bytes, 'xl/workbook.xml');

    expect(xml.match(/<definedNames>/g)).toHaveLength(1);
    expect(xml).toContain('_xlnm._FilterDatabase');
    expect(xml).toContain('<definedName name="Gross">SUM(Values)*(1+Rate)</definedName>');
    // The name the library keeps for the filter is none of the user's, and stays out on the way back.
    expect(parseWorkbookFile(toBuffer(bytes), 'filter.xlsx').definedNames).toMatchObject(KEPT);
  });

  it('write the names into an .ods, each where the format keeps its scope', () => {
    const engine = namedLedger();
    const content = readZipEntry(buildOdsBytes(engine, ['Sheet1', 'Sheet2']), 'content.xml');
    engine.destroy();
    const tables = content.match(/<table:table table:name[\s\S]*?<\/table:table>/g) ?? [];

    expect(content).toContain(
      '<table:named-expressions xmlns:og="https://opengrid.app/ns/1.0">' +
        '<table:named-expression table:name="Gross" table:base-cell-address="$Sheet1.$A$1" table:expression="of:=SUM(Values)*(1+Rate)"/>' +
        '<table:named-expression table:name="Rate" og:comment="VAT" table:base-cell-address="$Sheet1.$A$1" table:expression="of:=0.19"/>' +
        '<table:named-range table:name="Values" table:base-cell-address="$Sheet1.$A$1" table:cell-range-address="$Sheet1.$A$1:.$A$3"/>' +
        '</table:named-expressions>'
    );
    expect(content).toContain(
      '<table:named-expressions xmlns:og="https://opengrid.app/ns/1.0">' +
        '<table:named-range table:name="Local" table:base-cell-address="$Sheet2.$A$1" table:cell-range-address="$Sheet2.$A$1"/>' +
        '</table:named-expressions>'
    );
    // The names of a sheet stand inside the table of that sheet, and nowhere else.
    expect(tables).toHaveLength(2);
    expect(tables[0]).not.toContain('table:name="Local"');
    expect(tables[1]).toContain('table:name="Local"');
    // The names of the workbook stand behind every table.
    expect(content.lastIndexOf('</table:table>')).toBeLessThan(content.indexOf('table:name="Gross"'));
    expect(content.match(/<\/table:named-expressions>/g)).toHaveLength(2);
  });

  it('write nothing into a file when the workbook defines no name', () => {
    const engine = nameLedger();
    const ods = buildOdsBytes(engine, ['Sheet1', 'Sheet2']);
    const xlsx = buildXlsxBytes(engine, ['Sheet1', 'Sheet2']);
    engine.destroy();

    expect(readZipEntry(ods, 'content.xml')).not.toContain('named-');
    expect(readZipEntry(xlsx, 'xl/workbook.xml')).not.toContain('definedName');
  });

  it('spell a name anew when the file gives its sheet another name', () => {
    const engine = nameLedger();
    engine.names.define({ name: 'Span', expression: 'Sheet2!A1:A2', contextSheetId: engine.getSheets()[0].id });

    const [span] = fileNames(engine, new Map([['Sheet2', 'Renamed']])).filter((entry) => entry.name === 'Span');
    expect(span.expression).toBe('=Renamed!$A$1:$A$2');
    engine.destroy();
  });
});

describe('a name on its way out and in again', () => {
  function roundTripped(kind: 'xlsx' | 'ods'): ReturnType<typeof parseWorkbookFile> {
    const engine = namedLedger();
    const bytes = kind === 'xlsx' ? buildXlsxBytes(engine, ['Sheet1', 'Sheet2']) : buildOdsBytes(engine, ['Sheet1', 'Sheet2']);
    engine.destroy();
    return parseWorkbookFile(toBuffer(bytes), `book.${kind}`);
  }

  for (const kind of ['xlsx', 'ods'] as const) {
    it(`bring every name of an .${kind} back: its cells, its sheet, its comment`, () => {
      const parsed = roundTripped(kind);
      const engine = new WorkbookEngine();
      const refused = engine.loadWorkbook(parsed.sheets, parsed.definedNames).refusedNames;

      expect(refused).toEqual([]);
      expect(parsed.foreignNames).toBeUndefined();
      expect(engine.names.list()).toMatchObject(KEPT);
      // The formula of the file reads the names it read before, and works out to the same.
      expect(engine.getEvaluatedValue(0, 3, 0)).toBeCloseTo(7.14);
      engine.destroy();
    });
  }

  it('find the sheet again behind the quotes the format puts around its letters', () => {
    // Sheets as the sample ledger has them: a blank in one name, as the user writes it.
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'Operating Ledger', data: [[1], [2], [3]] },
      { name: 'Data 2', data: [[10], [20]] },
    ]);
    const [first, second] = engine.getSheets();
    engine.names.define({ name: 'Values', expression: 'A1:A3', contextSheetId: first.id });
    engine.names.define({ name: 'Gross', expression: 'SUM(Values)*2', contextSheetId: first.id });
    engine.names.define({ name: 'Local', expression: 'A1', sheetId: second.id, contextSheetId: second.id });
    engine.setCellInput(0, 3, 0, '=Gross');
    engine.setCellInput(1, 1, 0, "='Operating Ledger'!A1*2");
    const parsed = parseWorkbookFile(
      toBuffer(buildOdsBytes(engine, ['Operating Ledger', 'Data 2'])),
      'quoted.ods'
    );
    engine.destroy();

    expect(parsed.definedNames).toEqual([
      { name: 'Gross', expression: '=SUM(Values)*2' },
      { name: 'Values', expression: "='Operating Ledger'!$A$1:$A$3" },
      { name: 'Local', expression: "='Data 2'!$A$1", sheetIndex: 1 },
    ]);
    const loaded = new WorkbookEngine();
    expect(loaded.loadWorkbook(parsed.sheets, parsed.definedNames).refusedNames).toEqual([]);
    // The name lost its sheet before: it was defined, and read #REF! wherever a formula used it.
    expect(loaded.getEvaluatedValue(0, 3, 0)).toBe(12);
    expect(loaded.getEvaluatedValue(1, 1, 0)).toBe(2);
    loaded.destroy();
  });

  it('write a name whose letters are no identifier of the format the way its grammar has it, and read it back', () => {
    const engine = namedLedger();
    const contextSheetId = engine.getSheets()[0].id;
    engine.names.define({ name: 'Tax.Rate', expression: '0.07', contextSheetId });
    engine.names.define({ name: 'Net', expression: 'SUM(Values)*(1+Tax.Rate)', contextSheetId });
    const bytes = buildOdsBytes(engine, ['Sheet1', 'Sheet2']);
    engine.destroy();

    // A reader that goes by the grammar of the format finds a name behind the two dollars, not in brackets.
    expect(readZipEntry(bytes, 'content.xml')).toContain(
      `table:expression="of:=SUM(Values)*(1+$$&apos;Tax.Rate&apos;)"/>`
    );
    const parsed = parseWorkbookFile(toBuffer(bytes), 'dotted.ods');
    const written = parsed.definedNames?.filter((entry) => ['Net', 'Tax.Rate'].includes(entry.name));
    expect(written).toMatchObject([
      { name: 'Net', expression: '=SUM(Values)*(1+Tax.Rate)' },
      { name: 'Tax.Rate', expression: '=0.07' },
    ]);

    const loaded = new WorkbookEngine();
    expect(loaded.loadWorkbook(parsed.sheets, parsed.definedNames).refusedNames).toEqual([]);
    // Six in the values, and seven per cent on top of them.
    expect(loaded.names.list().find((entry) => entry.name === 'Net')?.value).toBeCloseTo(6.42);
    loaded.destroy();
  });

  it('escapes XML-significant sheet names in ODS named-range and named-expression addresses (#89)', () => {
    const special = 'Q1 & "Sales" <2026>';
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: special, data: [[10], [20], [30]] }]);
    const [sheet] = engine.getSheets();
    engine.names.define({ name: 'SalesSpan', expression: 'A1:A3', contextSheetId: sheet.id });
    engine.names.define({ name: 'SalesTotal', expression: 'SUM(SalesSpan)*2', contextSheetId: sheet.id });
    engine.setCellInput(0, 3, 0, '=SalesTotal');

    const bytes = buildOdsBytes(engine, [special]);
    engine.destroy();

    const content = readZipEntry(bytes, 'content.xml');
    const doc = new DOMParser().parseFromString(content, 'text/xml');
    expect(doc.querySelector('parsererror')?.textContent ?? null).toBeNull();

    const parsed = parseWorkbookFile(toBuffer(bytes), 'special-sheet.ods');
    expect(parsed.foreignNames).toBeUndefined();
    expect(parsed.definedNames).toEqual([
      { name: 'SalesSpan', expression: `='${special}'!$A$1:$A$3` },
      { name: 'SalesTotal', expression: '=SUM(SalesSpan)*2' },
    ]);

    const reloaded = new WorkbookEngine();
    expect(reloaded.loadWorkbook(parsed.sheets, parsed.definedNames).refusedNames).toEqual([]);
    expect(reloaded.getEvaluatedValue(0, 3, 0)).toBe(120);
    reloaded.destroy();
  });
});
