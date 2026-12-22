import { describe, expect, it } from 'vitest';
import { startOfWorkbook } from '../../hooks/sessionRestore';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, buildXlsxBytes, parseWorkbookBuffer } from './index';
import { patchZipEntry, readZipEntry, toBuffer, workbookBytes } from './testFixtures';

/**
 * The rows and columns hidden by hand have to survive a round trip through both
 * formats: the .xlsx spells them with the hidden flag of the row and the col, the
 * .ods with the visibility "collapse" - unlike the "filter" the filter's own rows get.
 */
function engineWithHiding(): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.loadSheets([
    {
      name: 'Data',
      data: [['Region', 'Amount'], ['North', '120'], ['South', '80'], ['East', '200']],
    },
  ]);
  engine.setRowsHidden(0, [1], true);
  engine.setColsHidden(0, [1], true);
  return engine;
}

describe('manual hiding in a file', () => {
  it('writes the hidden rows and columns into the .xlsx', () => {
    const engine = engineWithHiding();
    const bytes = buildXlsxBytes(engine, ['Data']);
    const sheet = readZipEntry(bytes, 'xl/worksheets/sheet1.xml') ?? '';
    expect(sheet).toContain('<row r="2" hidden="1"');
    expect(sheet).toContain('<col min="2" max="2" hidden="true"/>');
    engine.destroy();
  });

  it('keeps the hidden rows and columns through an .xlsx round trip', () => {
    const engine = engineWithHiding();
    const parsed = parseWorkbookBuffer(toBuffer(buildXlsxBytes(engine, ['Data'])), 'workbook.xlsx');
    expect(parsed[0].filter).toBeUndefined();
    expect(parsed[0].hiddenRows).toEqual([1]);
    expect(parsed[0].hiddenCols).toEqual([1]);

    const reopened = new WorkbookEngine();
    reopened.loadSheets(parsed);
    expect(reopened.hiddenRows(0)).toEqual([1]);
    expect(reopened.hiddenCols(0)).toEqual([1]);
    engine.destroy();
    reopened.destroy();
  });

  it('writes the hidden rows and columns into the .ods', () => {
    const engine = engineWithHiding();
    const bytes = buildOdsBytes(engine, ['Data']);
    const content = readZipEntry(bytes, 'content.xml') ?? '';
    expect(content).toContain('<table:table-row table:visibility="collapse">');
    expect(content).toContain('table:table-column table:visibility="collapse"');
    engine.destroy();
  });

  it('keeps the hidden rows and columns through an .ods round trip', () => {
    const engine = engineWithHiding();
    const parsed = parseWorkbookBuffer(toBuffer(buildOdsBytes(engine, ['Data'])), 'workbook.ods');
    expect(parsed[0].hiddenRows).toEqual([1]);
    expect(parsed[0].hiddenCols).toEqual([1]);
    engine.destroy();
  });

  it('splits a band of equal columns the .ods repeats, so only some of them hide', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'Data', data: [['A', 'B', 'C', 'D'], [1, 2, 3, 4]] },
    ]);
    engine.setColsHidden(0, [1, 3], true);
    const bytes = buildOdsBytes(engine, ['Data']);
    const content = readZipEntry(bytes, 'content.xml') ?? '';
    // The band the library repeats fell apart; the hidden ones stand alone.
    expect(content).toContain('table:visibility="collapse"');
    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'workbook.ods');
    expect(parsed[0].hiddenCols).toEqual([1, 3]);
    expect(parsed[0].hiddenRows ?? []).toEqual([]);
    engine.destroy();
  });

  it('keeps the filter rows and the manual rows apart in the .ods', () => {
    const engine = engineWithHiding();
    engine.setAutoFilter(0, { minRow: 0, maxRow: 3, minCol: 0, maxCol: 1 });
    engine.setColumnFilterValues(0, 0, ['North', 'East']);
    const content = readZipEntry(buildOdsBytes(engine, ['Data']), 'content.xml') ?? '';
    // The filter hid "South" (row 3), the hand hid "North" (row 2).
    expect(content).toContain('table:visibility="filter"');
    expect(content).toContain('table:visibility="collapse"');
    const parsed = parseWorkbookBuffer(toBuffer(buildOdsBytes(engine, ['Data'])), 'workbook.ods');
    expect(parsed[0].filter).toBeDefined();
    expect(parsed[0].hiddenRows).toEqual([1, 2]);
    engine.destroy();
  });

  it('travels with a filter through the .xlsx as one hidden set', () => {
    const engine = engineWithHiding();
    engine.setAutoFilter(0, { minRow: 0, maxRow: 3, minCol: 0, maxCol: 1 });
    engine.setColumnFilterValues(0, 0, ['North', 'East']);
    const sheet = readZipEntry(buildXlsxBytes(engine, ['Data']), 'xl/worksheets/sheet1.xml') ?? '';
    expect(sheet).toContain('<row r="2" hidden="1"');
    expect(sheet).toContain('<row r="3" hidden="1"');
    expect(sheet).toContain('<col min="2" max="2" hidden="true"/>');
    const parsed = parseWorkbookBuffer(
      toBuffer(buildXlsxBytes(engine, ['Data'])),
      'workbook.xlsx'
    );
    expect(parsed[0].filter?.columns).toEqual([{ col: 0, values: ['North', 'East'] }]);
    expect(parsed[0].hiddenRows).toEqual([1, 2]);
    expect(parsed[0].hiddenCols).toEqual([1]);
    engine.destroy();
  });

  it('leaves a file of a sheet without hiding as it was', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Data', data: [['a'], ['b']] }]);
    const parsed = parseWorkbookBuffer(toBuffer(buildXlsxBytes(engine, ['Data'])), 'workbook.xlsx');
    expect(parsed[0].hiddenRows).toBeUndefined();
    expect(parsed[0].hiddenCols).toBeUndefined();
    const ods = parseWorkbookBuffer(toBuffer(buildOdsBytes(engine, ['Data'])), 'workbook.ods');
    expect(ods[0].hiddenRows).toBeUndefined();
    expect(ods[0].hiddenCols).toBeUndefined();
    engine.destroy();
  });

  it('preserves hidden and veryHidden sheets across .xlsx and .ods round trips (#32)', () => {
    const raw = workbookBytes(
      'xlsx',
      [
        ['Secret Calc', [[21]]],
        ['Public', [["='Secret Calc'!A1 + 'Very Hidden'!A1"]]],
        ['Very Hidden', [[21]]],
      ],
      { formulas: true }
    );
    const hiddenXlsx = patchZipEntry(raw, 'xl/workbook.xml', (xml) =>
      xml
        .replace('<sheet name="Secret Calc"', '<sheet name="Secret Calc" state="hidden"')
        .replace('<sheet name="Very Hidden"', '<sheet name="Very Hidden" state="veryHidden"')
    );

    const parsed = parseWorkbookBuffer(toBuffer(hiddenXlsx), 'hidden_sheets.xlsx');
    expect(parsed.map((s) => s.hidden)).toEqual(['hidden', undefined, 'veryHidden']);

    const engine = new WorkbookEngine();
    const loaded = engine.loadSheets(parsed);
    // Initial view selects the first visible sheet rather than a hidden one.
    expect(startOfWorkbook(loaded).activeSheetIndex).toBe(1);
    expect(engine.getEvaluatedValue(1, 0, 0)).toBe(42);

    const outXlsx = buildXlsxBytes(engine, loaded.map((s) => s.name));
    const outWorkbookXml = readZipEntry(outXlsx, 'xl/workbook.xml');
    expect(outWorkbookXml).toContain('name="Secret Calc"');
    expect(outWorkbookXml).toContain('state="hidden"');
    expect(outWorkbookXml).toContain('state="veryHidden"');
    const reXlsx = parseWorkbookBuffer(toBuffer(outXlsx), 'roundtrip.xlsx');
    expect(reXlsx.map((s) => s.hidden)).toEqual(['hidden', undefined, 'veryHidden']);

    const outOds = buildOdsBytes(engine, loaded.map((s) => s.name));
    const outOdsContent = readZipEntry(outOds, 'content.xml');
    expect(outOdsContent).toContain('table:display="false"');
    const reOds = parseWorkbookBuffer(toBuffer(outOds), 'roundtrip.ods');
    expect(reOds.map((s) => s.hidden)).toEqual(['hidden', undefined, 'hidden']);

    engine.destroy();
  });
});
