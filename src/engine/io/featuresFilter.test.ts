import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, buildXlsxBytes, parseWorkbookBuffer } from './index';
import { engineWithFeatures } from './featuresFixture';
import { readZipEntry, toBuffer } from './testFixtures';

/**
 * The filter of a sheet as the files hold it: the criteria and the values a column
 * keeps, the blank among them, the conditions a format cannot spell, the hidden rows
 * the screen shows, and the escaping that keeps a hostile value or sheet name from
 * breaking the package.
 */
describe('the filter of a sheet in a file', () => {
  it('writes the criteria and the hidden rows into the .xlsx', () => {
    const engine = engineWithFeatures();
    const bytes = buildXlsxBytes(engine, ['Data']);
    const sheet = readZipEntry(bytes, 'xl/worksheets/sheet1.xml');
    expect(sheet).toContain('<autoFilter ref="A1:C4"');
    expect(sheet).toContain('<filterColumn colId="2"><filters><filter val="open"/></filters></filterColumn>');
    // The row the filter hides travels with the file, so it looks like the screen.
    expect(sheet).toContain('<row r="3" hidden="1"');
    expect(sheet).toContain('<conditionalFormatting sqref="B2:B4">');
    expect(sheet).toContain('<cfRule type="cellIs"');
    engine.destroy();
  });

  it('writes the range and the rules into the .ods', () => {
    const engine = engineWithFeatures();
    const bytes = buildOdsBytes(engine, ['Data']);
    const content = readZipEntry(bytes, 'content.xml');
    expect(content).toContain('<table:database-range');
    expect(content).toContain('table:target-range-address="Data.A1:Data.C4"');
    expect(content).toContain('<table:filter-condition table:value="open" table:operator="=" table:field-number="2"/>');
    expect(content).toContain('<calcext:conditional-formats>');
    expect(content).toContain('calcext:value="&gt;100"');
    engine.destroy();
  });

  it('escapes a value that would break the package', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      {
        name: 'Data',
        data: [['Name'], ['A & B <c> "d"']],
      },
    ]);
    engine.setAutoFilter(0, { minRow: 0, maxRow: 1, minCol: 0, maxCol: 0 });
    engine.setColumnFilterValues(0, 0, ['A & B <c> "d"']);
    const bytes = buildXlsxBytes(engine, ['Data']);
    const sheet = readZipEntry(bytes, 'xl/worksheets/sheet1.xml');
    expect(sheet).toContain('val="A &amp; B &lt;c&gt; &quot;d&quot;"');
    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'workbook.xlsx');
    expect(parsed[0].filter?.columns[0].values).toEqual(['A & B <c> "d"']);
    engine.destroy();
  });

  it('writes a hidden row the library leaves out, in its place', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'Data', data: [['State'], ['open'], ['', ''], ['closed'], ['open']] },
    ]);
    engine.setAutoFilter(0, { minRow: 0, maxRow: 4, minCol: 0, maxCol: 0 });
    engine.setColumnFilterValues(0, 0, ['open']);
    const sheet = readZipEntry(buildXlsxBytes(engine, ['Data']), 'xl/worksheets/sheet1.xml') ?? '';
    // The empty row is the third one; it stands between the second and the fourth.
    expect(sheet).toMatch(/<row r="2">[\s\S]*<\/row><row r="3" hidden="1"\/><row r="4" hidden="1">/);
    const content = readZipEntry(buildOdsBytes(engine, ['Data']), 'content.xml') ?? '';
    expect(content).toContain('<table:table-row table:visibility="filter">');
    engine.destroy();
  });

  it('keeps the blank of a column through both round trips', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Data', data: [['State'], ['open'], [''], ['closed']] }]);
    engine.setAutoFilter(0, { minRow: 0, maxRow: 3, minCol: 0, maxCol: 0 });
    engine.setColumnFilterValues(0, 0, ['open', '']);
    const bytes = buildXlsxBytes(engine, ['Data']);
    expect(readZipEntry(bytes, 'xl/worksheets/sheet1.xml')).toContain(
      '<filters blank="1"><filter val="open"/></filters>'
    );
    expect(parseWorkbookBuffer(toBuffer(bytes), 'workbook.xlsx')[0].filter?.columns).toEqual([
      { col: 0, values: ['open', ''] },
    ]);
    const ods = buildOdsBytes(engine, ['Data']);
    expect(readZipEntry(ods, 'content.xml')).toContain('<table:filter-set-item table:value=""/>');
    expect(parseWorkbookBuffer(toBuffer(ods), 'workbook.ods')[0].filter?.columns).toEqual([
      { col: 0, values: ['open', ''] },
    ]);
    engine.destroy();
  });

  it('keeps the conditions of a column through both round trips', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Data', data: [['Amount'], [5], [12], [3]] }]);
    engine.setAutoFilter(0, { minRow: 0, maxRow: 3, minCol: 0, maxCol: 0 });
    engine.setColumnFilterCriteria(0, 0, {
      join: 'or',
      conditions: [
        { op: 'greaterOrEqual', value: '5' },
        { op: 'lessOrEqual', value: '9' },
      ],
    });
    const bytes = buildXlsxBytes(engine, ['Data']);
    expect(readZipEntry(bytes, 'xl/worksheets/sheet1.xml')).toContain(
      '<customFilters and="0"><customFilter operator="greaterThanOrEqual" val="5"/>' +
        '<customFilter operator="lessThanOrEqual" val="9"/></customFilters>'
    );
    const through = {
      col: 0,
      values: [],
      criteria: {
        join: 'or',
        conditions: [
          { op: 'greaterOrEqual', value: '5' },
          { op: 'lessOrEqual', value: '9' },
        ],
      },
    };
    expect(parseWorkbookBuffer(toBuffer(bytes), 'workbook.xlsx')[0].filter?.columns).toEqual([through]);
    const ods = buildOdsBytes(engine, ['Data']);
    // The two comparisons joined by "or" travel in a group of their own.
    expect(readZipEntry(ods, 'content.xml')).toContain('<table:filter-or>');
    expect(parseWorkbookBuffer(toBuffer(ods), 'workbook.ods')[0].filter?.columns).toEqual([through]);
    engine.destroy();
  });

  it('lets a column whose conditions the .ods cannot spell travel open', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Data', data: [['State'], ['open'], ['closed']] }]);
    engine.setAutoFilter(0, { minRow: 0, maxRow: 2, minCol: 0, maxCol: 0 });
    engine.setColumnFilterCriteria(0, 0, {
      join: 'and',
      conditions: [{ op: 'beginsWith', value: 'o' }],
    });
    const ods = buildOdsBytes(engine, ['Data']);
    expect(readZipEntry(ods, 'content.xml')).not.toContain('table:filter-condition');
    expect(parseWorkbookBuffer(toBuffer(ods), 'workbook.ods')[0].filter?.columns).toEqual([]);
    engine.destroy();
  });

  it('keeps a value that a replacement would read as a pattern of its own', () => {
    // "$&", "$`" and "$'" are patterns of a replacement string; the criteria of a filter
    // are written into the sheet part with one.
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'Data', data: [['Name'], ['Price $&'], ["Cost $`"], ['Tax $\''], ['plain']] },
    ]);
    engine.setAutoFilter(0, { minRow: 0, maxRow: 4, minCol: 0, maxCol: 0 });
    engine.setColumnFilterValues(0, 0, ['Price $&', "Cost $`", 'Tax $\'']);
    const bytes = buildXlsxBytes(engine, ['Data']);
    const sheet = readZipEntry(bytes, 'xl/worksheets/sheet1.xml') ?? '';
    expect(sheet).toContain('val="Price $&amp;"');
    expect(sheet).not.toContain('<autoFilter ref="A1:A5"/>&amp;');
    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'workbook.xlsx');
    expect(parsed[0].filter?.columns[0].values).toEqual(['Price $&', "Cost $`", 'Tax $\'']);
    engine.destroy();
  });

  it('keeps a sheet name that would break an attribute of the .ods', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'R&D "x"', data: [['State'], ['open'], ['closed']] },
    ]);
    engine.setAutoFilter(0, { minRow: 0, maxRow: 2, minCol: 0, maxCol: 0 });
    engine.setColumnFilterValues(0, 0, ['open']);
    const content = readZipEntry(buildOdsBytes(engine, ['R&D "x"']), 'content.xml') ?? '';
    // The name is quoted the way the format quotes it, then escaped the way an attribute
    // value is - a raw "&" or quote would leave the package not well formed.
    expect(content).toContain('&amp;');
    expect(content).not.toMatch(/table:target-range-address="[^"]*"[^ >]/);
    const parsed = parseWorkbookBuffer(toBuffer(buildOdsBytes(engine, ['R&D "x"'])), 'workbook.ods');
    expect(parsed[0].filter?.columns[0].values).toEqual(['open']);
    engine.destroy();
  });

  it('gives every sheet a database range of its own', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'One', data: [['State'], ['open']] },
      { name: 'Two', data: [['State'], ['open']] },
    ]);
    engine.setAutoFilter(0, { minRow: 0, maxRow: 1, minCol: 0, maxCol: 0 });
    engine.setAutoFilter(1, { minRow: 0, maxRow: 1, minCol: 0, maxCol: 0 });
    const content = readZipEntry(buildOdsBytes(engine, ['One', 'Two']), 'content.xml') ?? '';
    const names = [...content.matchAll(/table:database-range table:name="([^"]+)"/g)].map(
      (match) => match[1]
    );
    expect(names).toHaveLength(2);
    expect(new Set(names).size).toBe(2);
    engine.destroy();
  });
});
