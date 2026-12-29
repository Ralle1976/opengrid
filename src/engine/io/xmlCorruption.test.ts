
// The readers and writers of the two spreadsheet formats on the edges of XML: a name that holds
// a character a replacement pattern reads, an element that closed with its opening tag, and a
// name that travels as an entity.

import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, buildXlsxBytes, parseWorkbookBuffer } from './index';
import { editOdsTables } from './odsContent';
import { parseOdsHidden } from './odsFeaturesRead';
import { injectOdsSettings, parseOdsSettingsFreeze, parseOdsSettingsFromBuffer, tableEntryXml } from './odsSettings';
import { expandSheetData, hideXlsxRows } from './xlsxFeatureXml';
import { injectXlsxPageSetup } from './xlsxPageSetup';
import { parseXlsxCellStyles } from './xlsxStylesRead';
import { parseOdsAutoFilter } from './odsFilterRead';
import { readZipEntry, toBuffer, zipWith } from './testFixtures';

const at = (row: number, col: number) => ({ start: { row, col }, end: { row, col } });
const PAGE = { orientation: 'portrait' as const, size: 'a4' as const, top: 12, bottom: 12, left: 10, right: 10 };
const OPEN_OFFICE =
  '<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" ' +
  'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" ' +
  'xmlns:officeooo="http://openoffice.org/2009/office"><office:body><office:spreadsheet>';

describe('the page of a sheet written into an .xlsx that already carries one', () => {
  it('keeps a sheet name that holds a dollar sign whole', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Profit$', data: [['a']] }]);
    engine.setPageSetup(0, { ...PAGE, area: { minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 } });
    const once = buildXlsxBytes(engine, ['Profit$']);
    const twice = readZipEntry(injectXlsxPageSetup(once, engine, ['Profit$']), 'xl/workbook.xml');
    const entry = '<definedName name="_xlnm.Print_Area" localSheetId="0">\'Profit$\'!$A$1:$B$2</definedName>';
    expect(twice).toContain(entry);
    expect(twice.match(/_xlnm\.Print_Area/g)).toHaveLength(1);
    engine.destroy();
  });

  it('replaces the fit flag of the sheet instead of putting a second one in front of it', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'S', data: [['a']] }]);
    engine.setPageSetup(0, { ...PAGE, fit: 'width' });
    const once = buildXlsxBytes(engine, ['S']);
    const twice = readZipEntry(injectXlsxPageSetup(once, engine, ['S']), 'xl/worksheets/sheet1.xml');
    expect(twice.match(/pageSetUpPr/g)).toHaveLength(1);
    expect(twice.match(/<pageMargins/g)).toHaveLength(1);
    expect(twice.match(/<pageSetup\b/g)).toHaveLength(1);
    engine.destroy();
  });

  it('stands behind the rules and in front of what the schema names after the page', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'S', data: [['a'], ['b']] }]);
    engine.setPageSetup(0, PAGE);
    engine.addConditionalRule(0, {
      id: 'cf-1',
      minRow: 0,
      maxRow: 1,
      minCol: 0,
      maxCol: 0,
      kind: 'cellValue',
      operator: 'greaterThan',
      value: '0',
      fillColor: 'FF0000',
    });
    engine.setAutoFilter(0, { minRow: 0, maxRow: 1, minCol: 0, maxCol: 0 });
    const xml = readZipEntry(buildXlsxBytes(engine, ['S']), 'xl/worksheets/sheet1.xml');
    const order = ['<sheetData', '</sheetData>', '<autoFilter', '<conditionalFormatting', '<pageMargins', '<pageSetup', '</worksheet>'].map(
      (marker) => xml.indexOf(marker)
    );
    expect(order.every((at) => at !== -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    engine.destroy();
  });
});

describe('a worksheet part without cells', () => {
  it('gets its hidden rows between an opened and a closed sheetData, never outside the part', () => {
    expect(hideXlsxRows('<worksheet><sheetData/></worksheet>', new Set([0]))).toBe(
      '<worksheet><sheetData><row r="1" hidden="1"/></sheetData></worksheet>'
    );
    expect(expandSheetData('<worksheet><sheetData/></worksheet>')).toBe('<worksheet><sheetData></sheetData></worksheet>');
    expect(expandSheetData('<worksheet><sheetData><row r="1"/></sheetData></worksheet>')).toBe(
      '<worksheet><sheetData><row r="1"/></sheetData></worksheet>'
    );
  });

  it('keeps an auto-filter when rows hidden by hand are written in', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('S');
    engine.setRowsHidden(0, [0], true);
    engine.setAutoFilter(0, { minRow: 0, maxRow: 3, minCol: 0, maxCol: 0 });
    const xml = readZipEntry(buildXlsxBytes(engine, ['S']), 'xl/worksheets/sheet1.xml');
    expect(xml).toContain('<autoFilter');
    expect(xml).toContain('<row r="1" hidden="1"/>');
    expect(xml).not.toContain('</worksheet<');
    engine.destroy();
  });
});

describe('a name that travels as an entity', () => {
  it('keeps its entities once: a sheet named A<B finds its styles, its band and its rules again', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'A<B', data: [['a']] }]);
    engine.updateRangeStyle(0, at(0, 0), { bold: true, italic: true });
    engine.setFreezePanes(0, 1, 0);
    engine.addConditionalRule(0, {
      id: 'cf-1',
      minRow: 0,
      maxRow: 1,
      minCol: 0,
      maxCol: 0,
      kind: 'cellValue',
      operator: 'greaterThan',
      value: '1',
      fillColor: 'FF0000',
    });
    const bytes = buildXlsxBytes(engine, ['A<B']);
    expect([...parseXlsxCellStyles(bytes).keys()]).toEqual(['A<B']);
    const parsed = parseWorkbookBuffer(new Uint8Array(bytes).buffer, 'a.xlsx');
    expect(parsed[0].name).toBe('A<B');
    expect(parsed[0].frozenRows).toBe(1);
    expect(parsed[0].styles?.['0:0']).toMatchObject({ bold: true, italic: true });
    expect(parsed[0].conditionalFormats).toHaveLength(1);
    engine.destroy();
  });

  it('is read as it was written when the name itself spells an entity', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'A&lt;B', data: [['a']] }]);
    engine.updateRangeStyle(0, at(0, 0), { bold: true });
    const parsed = parseWorkbookBuffer(toBuffer(buildXlsxBytes(engine, ['A&lt;B'])), 'a.xlsx');
    expect(parsed[0].name).toBe('A&lt;B');
    expect(parsed[0].styles?.['0:0']?.bold).toBe(true);
    engine.destroy();
  });

  it('keeps an ODS filter value that spells an entity', () => {
    const content =
      OPEN_OFFICE +
      '<table:database-range table:target-range-address="Sheet1.A1:B2" table:display-filter-buttons="true">' +
      '<table:filter><table:filter-condition table:field-number="0" table:value="A&amp;lt;B" table:operator="="/>' +
      '</table:filter></table:database-range></office:spreadsheet></office:body></office:document-content>';
    const filters = parseOdsAutoFilter(content);
    expect(filters.get('Sheet1')?.columns[0]?.values).toEqual(['A&lt;B']);
  });
});

describe('the frozen band in settings.xml', () => {
  it('reads the name of a sheet that holds a quote, written the way the file spells it', () => {
    const entry = tableEntryXml('A"B', 1, 0);
    expect(entry).toContain('config:name="A&quot;B"');
    expect(parseOdsSettingsFreeze(entry).get('A"B')).toEqual({ rows: 1, cols: 0 });

    const settings =
      '<?xml version="1.0" encoding="UTF-8"?><office:document-settings xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0">' +
      '<office:settings><config:config-item-set config:name="ooo:view-settings">' +
      '<config:config-item-map-named config:name="Tables">' +
      entry +
      tableEntryXml('Plain', 0, 2) +
      '</config:config-item-map-named></config:config-item-set></office:settings></office:document-settings>';
    const bands = parseOdsSettingsFromBuffer(toBuffer(zipWith([['settings.xml', settings]])));
    expect(bands.get('A"B')).toEqual({ rows: 1, cols: 0 });
    expect(bands.get('Plain')).toEqual({ rows: 0, cols: 2 });
  });

  it('is written under the name of a sheet that holds a quote', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'A"B', data: [['a']] }, { name: 'Plain', data: [['b']] }]);
    engine.setFreezePanes(0, 2, 0);
    const names = engine.getSheets().map((sheet) => sheet.name);
    const ods = buildOdsBytes(engine, names);
    const settings = readZipEntry(injectOdsSettings(ods, engine), 'settings.xml');
    expect(settings).toContain('config:name="A&quot;B"');
    expect(settings).toMatch(/config:name="A&quot;B"><config:config-item config:name="CursorPositionX"[^]*?VerticalSplitMode" config:type="short">2</);
    engine.destroy();
  });
});

describe('a table that closed with its opening tag', () => {
  const content =
    OPEN_OFFICE +
    '<table:table table:name="Empty" table:style-name="ta1"/>' +
    '<table:table table:name="Full"><table:table-row table:visibility="collapse"><table:table-cell office:value="1"/></table:table-row>' +
    '<table:table-row table:number-rows-repeated="2"/>' +
    '</table:table><table:table table:name="Last"><table:table-row><table:table-cell office:value="2"/></table:table-row></table:table>' +
    '</office:spreadsheet></office:body></office:document-content>';

  it('is one table with no body, and the tables behind it keep theirs', () => {
    const visited: Array<[string, string]> = [];
    editOdsTables(content, (_index, attrs, body) => {
      visited.push([attrs.trim(), body.includes('office:value="1"') ? 'full' : body.includes('office:value="2"') ? 'last' : 'empty']);
      return null;
    });
    expect(visited).toEqual([
      ['table:name="Empty" table:style-name="ta1"', 'empty'],
      ['table:name="Full"', 'full'],
      ['table:name="Last"', 'last'],
    ]);
    const hidden = parseOdsHidden(content);
    expect(hidden.get('Full')).toEqual({ rows: [0], cols: [] });
    expect(hidden.has('Empty')).toBe(false);
  });

  it('is found by the writers in the place of its sheet', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Empty', data: [] }, { name: 'Full', data: [['1', '2'], ['3', '4']] }, { name: 'Last', data: [['5']] }]);
    engine.mergeRange(1, { start: { row: 0, col: 0 }, end: { row: 0, col: 1 } });
    const bytes = toBuffer(buildOdsBytes(engine, ['Empty', 'Full', 'Last']));
    const parsed = parseWorkbookBuffer(bytes, 'tables.ods');
    expect(parsed.map((sheet) => sheet.name)).toEqual(['Empty', 'Full', 'Last']);
    expect(parsed[1].merges).toEqual([{ minRow: 0, maxRow: 0, minCol: 0, maxCol: 1 }]);
    expect(parsed[1].data).toEqual([[1, null], [3, 4]]);
    expect(parsed[2].data).toEqual([[5]]);
    engine.destroy();
  });
});

describe('links that spell a refused address', () => {
  it('never reach the relationships of an .xlsx, and a jump travels with its hash', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      {
        name: 'S',
        data: [['a', 'b']],
        hyperlinks: { '0:0': { target: 'javascript:alert(1)!A1' }, '0:1': { target: 'S!A1' } } as never,
      },
    ]);
    const bytes = buildXlsxBytes(engine, ['S']);
    const sheet = readZipEntry(bytes, 'xl/worksheets/sheet1.xml');
    // The jump is a place in the workbook, not a relationship to an address outside of it.
    expect(sheet).toMatch(/<hyperlink ref="B1"[^>]*location="S!A1"/);
    expect(sheet).not.toContain('javascript:');
    expect(readZipEntry(bytes, '[Content_Types].xml')).not.toContain('javascript:');
    engine.destroy();
  });
});
