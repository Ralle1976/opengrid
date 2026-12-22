import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { buildXlsxBytes } from './export';
import { normalizeImportedFormula } from './formats';
import { odfFormulaToA1 } from './odsFormula';
import { parseWorkbookFile } from './workbookImport';
import { patchZipEntry, toBuffer, workbookBytes, xlsxWithNames, type WorkbookSheet } from './testFixtures';

const LEDGER: WorkbookSheet[] = [
  ['Sheet1', [[1], [2], [3]]],
  ['Sheet2', [[10]]],
];

const namesIn = (bytes: Uint8Array, filename: string) => parseWorkbookFile(toBuffer(bytes), filename);

describe('the names an Excel file defines', () => {
  // AT-62: a formula that reads a name of the file works out, instead of showing #NAME?.
  it('lets a formula of the file read its name, instead of showing #NAME?', () => {
    const bytes = xlsxWithNames(
      [['Sheet1', [[1], [2], [3], ['=SUM(Values)'], ['=SUM(Values)*2']]]],
      [{ name: 'Values', ref: 'Sheet1!$A$1:$A$3' }]
    );
    const parsed = namesIn(bytes, 'names.xlsx');
    const engine = new WorkbookEngine();
    engine.loadWorkbook(parsed.sheets, parsed.definedNames);

    expect(engine.getEvaluatedValue(0, 3, 0)).toBe(6);
    expect(engine.getEvaluatedValue(0, 4, 0)).toBe(12);
    expect(engine.names.list()).toMatchObject([{ name: 'Values', expression: '=Sheet1!$A$1:$A$3' }]);
    engine.destroy();
  });

  it('keeps the sheet of a local name by its place, and a comment', () => {
    const parsed = namesIn(
      xlsxWithNames(LEDGER, [
        { name: 'Rate', ref: 'Sheet2!$A$1', sheet: 1, comment: 'The rate of the second sheet' },
        { name: 'Doubled', ref: 'SUM(Sheet1!$A$1:$A$3)*2' },
      ]),
      'local.xlsx'
    );

    expect(parsed.definedNames).toEqual([
      { name: 'Rate', expression: '=Sheet2!$A$1', sheetIndex: 1, comment: 'The rate of the second sheet' },
      { name: 'Doubled', expression: '=SUM(Sheet1!$A$1:$A$3)*2' },
    ]);
  });

  it('hands a name over apart that leads into a column of a table', () => {
    const parsed = namesIn(
      xlsxWithNames(LEDGER, [
        { name: 'Column', ref: 'Table1[Amount]', sheet: 0 },
        { name: 'Inside', ref: 'Sheet1!$A$1' },
      ]),
      'table.xlsx'
    );

    expect(parsed.foreignNames).toEqual([{ name: 'Column', definition: 'Table1[Amount]', sheetIndex: 0 }]);
    expect(parsed.definedNames).toEqual([{ name: 'Inside', expression: '=Sheet1!$A$1' }]);
    expect(parsed.unsafeNames).toBeUndefined();
  });

  // G2-12: it is told apart from a name nobody answered for, for it gets a sentence of its own.
  it('keeps a name that leads into another file out, and names its reason', () => {
    const parsed = namesIn(xlsxWithNames(LEDGER, [{ name: 'Outside', ref: '[1]Sheet1!$A$1' }]), 'links.xlsx');

    expect(parsed.unsafeNames).toEqual([{ name: 'Outside', risk: 'external' }]);
    expect(parsed.foreignNames).toBeUndefined();
    expect(parsed.definedNames).toBeUndefined();
  });

  it('leaves the names Excel keeps for its own features out of the names of the user', () => {
    const parsed = namesIn(
      xlsxWithNames(LEDGER, [
        { name: '_xlnm._FilterDatabase', ref: 'Sheet1!$A$1:$A$3', sheet: 0 },
        { name: '_xlnm.Print_Area', ref: 'Sheet1!$A$1:$A$3', sheet: 0 },
        { name: 'Values', ref: 'Sheet1!$A$1:$A$3' },
      ]),
      'features.xlsx'
    );

    expect(parsed.definedNames).toEqual([{ name: 'Values', expression: '=Sheet1!$A$1:$A$3' }]);
  });

  it('reads a comment with its characters the way they were written', () => {
    const parsed = namesIn(xlsxWithNames(LEDGER, [{ name: 'Rate', ref: 'Sheet2!$A$1', comment: 'VAT <19%> & "more"' }]), 'comment.xlsx');

    expect(parsed.definedNames?.[0].comment).toBe('VAT <19%> & "more"');
  });

  it('names nothing for a file without names, and for a text table', () => {
    expect(namesIn(workbookBytes('xlsx', [['Sheet1', [[1]]]]), 'plain.xlsx')).toEqual({
      sheets: [expect.objectContaining({ name: 'Sheet1' })],
    });
    expect(namesIn(new TextEncoder().encode('a,b\n'), 'table.csv')).toEqual({
      sheets: [expect.objectContaining({ name: 'table' })],
    });
  });
});

describe('the names an OpenDocument file defines', () => {
  // The spelling is the one LibreOffice writes: a name of the workbook behind the tables,
  // a name of one sheet inside the table of its sheet.
  const SHARED_NAMES =
    '<table:named-expressions>' +
    '<table:named-range table:name="Values" table:base-cell-address="$Sheet1.$A$1" table:cell-range-address="$Sheet1.$A$1:.$A$3"/>' +
    '<table:named-expression table:name="Doubled" table:base-cell-address="$Sheet1.$A$1" table:expression="of:=SUM([.$A$1:.$A$3])*2"/>' +
    // A name that reads another one spells it by its letters: the grammar of the format knows a name in no other way.
    '<table:named-expression table:name="Tripled" table:base-cell-address="$Sheet1.$A$1" table:expression="of:=SUM(Values)*3"/>' +
    '</table:named-expressions>';
  const LOCAL_NAME =
    '<table:named-expressions>' +
    '<table:named-range table:name="Local" table:base-cell-address="$Sheet2.$A$1" table:cell-range-address="$Sheet2.$A$1"/>' +
    '</table:named-expressions>';

  // A sheet whose letters are not an identifier of the format stands in quotes behind the dollar that leads it.
  const QUOTED: WorkbookSheet[] = [
    ['Data 2', [[1], [2], [3]]],
    ["It's", [[10]]],
  ];
  const QUOTED_NAMES =
    '<table:named-expressions>' +
    `<table:named-range table:name="Values" table:base-cell-address="$'Data 2'.$A$1" table:cell-range-address="$'Data 2'.$A$1:.$A$3"/>` +
    `<table:named-expression table:name="Doubled" table:base-cell-address="$'Data 2'.$A$1" table:expression="of:=SUM([.$A$1:.$A$3])*2"/>` +
    '</table:named-expressions>';
  const QUOTED_LOCAL =
    '<table:named-expressions>' +
    `<table:named-range table:name="Local" table:base-cell-address="$'It''s'.$A$1" table:cell-range-address="$'It''s'.$A$1"/>` +
    '</table:named-expressions>';

  /** A file the way LibreOffice writes it: a name of the workbook behind the tables, a name of one sheet inside the table of its sheet. */
  function libreOfficeFile(
    sheets: WorkbookSheet[] = LEDGER,
    shared: string = SHARED_NAMES,
    local: string = LOCAL_NAME
  ): Uint8Array {
    return patchZipEntry(workbookBytes('ods', sheets, { formulas: true }), 'content.xml', (content) => {
      const lastTable = content.lastIndexOf('</table:table>');
      // A function replaces: in a text, `$'` — the sheet in quotes of an address — means the rest of the file.
      return (
        content.slice(0, lastTable) +
        local +
        content
          .slice(lastTable)
          .replace('</office:spreadsheet>', () => `${shared}</office:spreadsheet>`)
      );
    });
  }

  const READ = [
    { name: 'Values', expression: '=Sheet1!$A$1:$A$3' },
    { name: 'Doubled', expression: '=SUM(Sheet1!$A$1:$A$3)*2' },
    { name: 'Tripled', expression: '=SUM(Values)*3' },
    { name: 'Local', expression: '=Sheet2!$A$1', sheetIndex: 1 },
  ];

  it('reads a name of the workbook and a name of a sheet, each where the format keeps it', () => {
    const parsed = namesIn(libreOfficeFile(), 'names.ods');

    expect(parsed.foreignNames).toBeUndefined();
    expect(parsed.definedNames).toEqual(READ);
  });

  // AT-62, for the other format: the name of the file is read, and a formula that reads it works out.
  it('lets a formula read a name LibreOffice spelled, instead of showing #NAME?', () => {
    const parsed = namesIn(libreOfficeFile(), 'names.ods');
    const engine = new WorkbookEngine();
    const refused = engine.loadWorkbook(parsed.sheets, parsed.definedNames).refusedNames;
    engine.setCellInput(0, 3, 0, '=SUM(Values)');
    engine.setCellInput(1, 1, 0, '=Local*2');

    expect(refused).toEqual([]);
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe(6);
    expect(engine.getEvaluatedValue(1, 1, 0)).toBe(20);
    engine.destroy();
  });

  it('lets a formula of the file read its name, both spelled the way the format has them', () => {
    const parsed = namesIn(
      libreOfficeFile([['Sheet1', [[1], [2], [3], ['=SUM(Values)'], ['=SUM(Values)*2']]]], SHARED_NAMES, ''),
      'formula.ods'
    );
    const engine = new WorkbookEngine();
    const refused = engine.loadWorkbook(parsed.sheets, parsed.definedNames).refusedNames;

    expect(refused).toEqual([]);
    expect(parsed.sheets[0].data[3][0]).toBe('=SUM(Values)');
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe(6);
    expect(engine.getEvaluatedValue(0, 4, 0)).toBe(12);
    engine.destroy();
  });

  // AT-62: the sample ledger's sheet is one of these, so the grid's own file is read again by this.
  it('finds the sheet of a name where the format keeps it in quotes behind the dollar', () => {
    const parsed = namesIn(libreOfficeFile(QUOTED, QUOTED_NAMES, QUOTED_LOCAL), 'quoted.ods');
    const engine = new WorkbookEngine();
    engine.loadWorkbook(parsed.sheets, parsed.definedNames);
    engine.setCellInput(0, 3, 0, '=SUM(Values)+Doubled');

    expect(parsed.foreignNames).toBeUndefined();
    expect(parsed.definedNames).toEqual([
      { name: 'Values', expression: "='Data 2'!$A$1:$A$3" },
      { name: 'Doubled', expression: "=SUM('Data 2'!$A$1:$A$3)*2" },
      { name: 'Local', expression: "='It''s'!$A$1", sheetIndex: 1 },
    ]);
    // A name that lost its sheet is not refused on the way in; it shows #REF! where it is read.
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe(18);
    engine.destroy();
  });

  it('hands a name over apart that reads another file, and one whose reference is not one', () => {
    const parsed = namesIn(
      patchZipEntry(workbookBytes('ods', LEDGER), 'content.xml', (content) =>
        content.replace(
          '</office:spreadsheet>',
          '<table:named-expressions>' +
            '<table:named-expression table:name="Outside" table:base-cell-address="$Sheet1.$A$1" table:expression="of:=[&apos;file:///c:/other.ods&apos;#$Sheet1.A1]"/>' +
            '<table:named-range table:name="Broken" table:base-cell-address="$Sheet1.$A$1" table:cell-range-address=":::"/>' +
            '<table:named-range table:name="Fine" table:base-cell-address="$Sheet1.$A$1" table:cell-range-address="$Sheet1.$A$1"/>' +
            '</table:named-expressions></office:spreadsheet>'
        )
      ),
      'broken.ods'
    );

    expect(parsed.foreignNames).toEqual([
      // The definition comes back the way the file spells it, sign included, for the names' seam to answer for.
      { name: 'Outside', definition: "of:=['file:///c:/other.ods'#$Sheet1.A1]" },
      { name: 'Broken', definition: ':::' },
    ]);
    expect(parsed.definedNames).toEqual([{ name: 'Fine', expression: '=Sheet1!$A$1' }]);
    // A name that could not be read takes nothing from the sheets beside it.
    expect(parsed.sheets.map((sheet) => sheet.name)).toEqual(['Sheet1', 'Sheet2']);
    expect(parsed.sheets[0].data).toEqual([[1], [2], [3]]);
  });

  it('spells the names of a cell formula the way the engine reads them, by their letters', () => {
    expect(normalizeImportedFormula('of:=SUM(Values)*Rate')).toBe('=SUM(Values)*Rate');
    // A name whose letters are no identifier of the format comes quoted behind two dollars.
    expect(normalizeImportedFormula("of:=$$'Tax.Rate'*Values")).toBe('=Tax.Rate*Values');
    // A cell of its own keeps the dollar signs the file gives it.
    expect(normalizeImportedFormula('of:=SUM([.$A$1:.$A$3])+[.Values]')).toBe('=SUM($A$1:$A$3)+Values');
    // A reference Excel spells in brackets is none of the format's names, and stays as it is.
    expect(normalizeImportedFormula('=SUM(Table1[Amount])')).toBe('=SUM(Table1[Amount])');
  });

  it('leaves a name that belongs to one sheet and is read from another as the file spells it, for the engine has no way to read it', () => {
    // The cell keeps the text of the file and shows that it cannot work it out, in place of a number nobody can vouch for.
    expect(normalizeImportedFormula("of:=$'Sheet2'.Local*2")).toBe("=$'Sheet2'.Local*2");
    expect(odfFormulaToA1("of:=SUM([$'Sheet2'.Local])")).toBeNull();
  });
});

describe('defined names when import renames sheets (#29)', () => {
  it('rewrites defined names when .xlsx import trims, truncates, or deduplicates sheet names', () => {
    const longName = 'VeryLongSheetNameThatExceedsThirtyOneChars';
    const raw = xlsxWithNames(
      [
        [' leading space', [[5]]],
        ['PlaceholderLong', [[7]]],
        ['PlaceholderHist', [[11]]],
        ['Main', [["=' leading space'!A1", '=Total', '=LongRef', '=HistRef', '=LocalName']]],
      ],
      [
        { name: 'Total', ref: "' leading space'!$A$1" },
        { name: 'LongRef', ref: `${longName}!$A$1` },
        { name: 'HistRef', ref: 'History!$A$1' },
        { name: 'LocalName', ref: "' leading space'!$A$1", sheet: 3 },
      ]
    );
    const bytes = patchZipEntry(raw, 'xl/workbook.xml', (xml) =>
      xml
        .replace('name="PlaceholderLong"', `name="${longName}"`)
        .replace('name="PlaceholderHist"', 'name="History"')
    );
    const parsed = namesIn(bytes, 'renamed-sheets.xlsx');
    const engine = new WorkbookEngine();
    const { refusedNames, sheets } = engine.loadWorkbook(parsed.sheets, parsed.definedNames);

    expect(refusedNames).toEqual([]);
    expect(sheets.map((s) => s.name)).toEqual([
      'leading space',
      'VeryLongSheetNameThatExceedsThi',
      'History (2)',
      'Main',
    ]);
    expect(engine.getEvaluatedValue(3, 0, 0)).toBe(5);
    expect(engine.getEvaluatedValue(3, 0, 1)).toBe(5);
    expect(engine.getEvaluatedValue(3, 0, 2)).toBe(7);
    expect(engine.getEvaluatedValue(3, 0, 3)).toBe(11);
    expect(engine.getEvaluatedValue(3, 0, 4)).toBe(5);
    engine.destroy();
  });

  it('rewrites defined names pointing at forbidden-character sheet names on import', () => {
    const engine = new WorkbookEngine();
    const { refusedNames, sheets } = engine.loadWorkbook(
      [
        { name: 'Sales:Q1/24', data: [[42]] },
        { name: 'Summary', data: [['=Total']] },
      ],
      [{ name: 'Total', expression: "='Sales:Q1/24'!$A$1" }]
    );
    expect(refusedNames).toEqual([]);
    expect(sheets[0].name).toBe('Sales_Q1_24');
    expect(engine.getEvaluatedValue(1, 0, 0)).toBe(42);
    engine.destroy();
  });
});

describe('defined names and formulas pointing at sheets with apostrophes (#22, #23)', () => {
  it('loads .xlsx defined names pointing at unquoted or quoted apostrophe sheets (#22)', () => {
    const raw = xlsxWithNames(
      [
        ["Bob's Sheet", [['Header'], [10], [20], [30], [40]]],
        ['Summary', [['=SUM(Items)', '=SUM(ItemsQuoted)']]],
      ],
      [
        { name: 'Items', ref: "Bob's Sheet!$A$2:$A$5" },
        { name: 'ItemsQuoted', ref: "'Bob''s Sheet'!$A$2:$A$5" },
      ]
    );
    const parsed = namesIn(raw, 'features.xlsx');
    expect(parsed.foreignNames).toBeUndefined();

    for (const locale of ['en', 'de'] as const) {
      const engine = new WorkbookEngine(locale);
      const { refusedNames } = engine.loadWorkbook(parsed.sheets, parsed.definedNames);
      expect(refusedNames).toEqual([]);
      expect(engine.getEvaluatedValue(1, 0, 0)).toBe(100);
      expect(engine.getEvaluatedValue(1, 0, 1)).toBe(100);

      const exported = buildXlsxBytes(engine, ["Bob's Sheet", 'Summary']);
      const reParsed = namesIn(exported, 'roundtrip.xlsx');
      const reopened = new WorkbookEngine(locale);
      expect(reopened.loadWorkbook(reParsed.sheets, reParsed.definedNames).refusedNames).toEqual([]);
      expect(reopened.getEvaluatedValue(1, 0, 0)).toBe(100);
      reopened.destroy();
      engine.destroy();
    }
  });

  it('loads .ods defined names pointing at apostrophe sheets in ODF or LibreOffice A1 spelling (#22)', () => {
    const ods = patchZipEntry(
      workbookBytes(
        'ods',
        [
          ["Bob's Sheet", [['Header'], [5], [15], [25], [35]]],
          ['Summary', [['=SUM(Items)', '=SUM(ItemsLo)', '=SUM(ItemsQuoted)']]],
        ],
        { formulas: true }
      ),
      'content.xml',
      (content) =>
        content.replace(
          '</office:spreadsheet>',
          () =>
            '<table:named-expressions>' +
            `<table:named-range table:name="Items" table:base-cell-address="$'Bob''s Sheet'.$A$1" table:cell-range-address="$'Bob''s Sheet'.$A$2:.$A$5"/>` +
            `<table:named-range table:name="ItemsLo" table:base-cell-address="$Summary.$A$1" table:cell-range-address="bob's sheet!$a$2:$a$5"/>` +
            `<table:named-range table:name="ItemsQuoted" table:base-cell-address="$'Bob''s Sheet'.$A$1" table:cell-range-address="$'Bob''s Sheet'.$A$2:$'Bob''s Sheet'.$A$5"/>` +
            '</table:named-expressions></office:spreadsheet>'
        )
    );
    const parsed = namesIn(ods, 'real_lo.ods');
    expect(parsed.foreignNames).toBeUndefined();

    for (const locale of ['en', 'de'] as const) {
      const engine = new WorkbookEngine(locale);
      const { refusedNames } = engine.loadWorkbook(parsed.sheets, parsed.definedNames);
      expect(refusedNames).toEqual([]);
      expect(engine.getEvaluatedValue(1, 0, 0)).toBe(80);
      expect(engine.getEvaluatedValue(1, 0, 1)).toBe(80);
      expect(engine.getEvaluatedValue(1, 0, 2)).toBe(80);
      engine.destroy();
    }
  });

  it('imports .ods formulas pointing at a sheet with an apostrophe (#23)', () => {
    const ods = patchZipEntry(
      workbookBytes('ods', [
        ["Q1'25", [[10, 10], [20, 20]]],
        ['Overview', [['sum1', 'sum2']]],
      ]),
      'content.xml',
      (content) =>
        content
          .replace(
            '<table:table-cell office:value-type="string"><text:p>sum1</text:p></table:table-cell>',
            () => `<table:table-cell table:formula="of:=['Q1''25'.A1]+['Q1''25'.A2]" office:value-type="float" office:value="30"><text:p>30</text:p></table:table-cell>`
          )
          .replace(
            '<table:table-cell office:value-type="string"><text:p>sum2</text:p></table:table-cell>',
            () => `<table:table-cell table:formula="of:=SUM([$'Q1''25'.B1:.B2])" office:value-type="float" office:value="30"><text:p>30</text:p></table:table-cell>`
          )
    );
    const parsed = namesIn(ods, 'apostrophe_sheet.ods');
    expect(parsed.sheets[1].data[0]).toEqual(["='Q1''25'!A1+'Q1''25'!A2", "=SUM('Q1''25'!B1:B2)"]);

    for (const locale of ['en', 'de'] as const) {
      const engine = new WorkbookEngine(locale);
      engine.loadWorkbook(parsed.sheets, parsed.definedNames);
      expect(engine.getEvaluatedValue(1, 0, 0)).toBe(30);
      expect(engine.getEvaluatedValue(1, 0, 1)).toBe(30);
      expect(engine.getRawInput(1, 0, 0)).toBe("='Q1''25'!A1+'Q1''25'!A2");
      engine.destroy();
    }
  });
});
