// The XML a pivot travels in: the element it is written as, where it stands in the
// part of the sheet, and the value format that rides along.

import { describe, expect, it } from 'vitest';
import type { PivotDefinition } from '../../types/pivot';
import { buildOdsBytes, buildXlsxBytes } from './export';
import { insertPivotsOds, insertPivotsXlsx, parsePivotXml, pivotsXml } from './pivotXml';
import { parseWorkbookBuffer } from './workbookImport';
import { toBuffer } from './testFixtures';
import { CHART_EXT, PIVOT_EXT, STORED, definition, withPivot } from './pivotRoundtripFixture';

describe('the XML of a pivot', () => {
  it('carries the definition and gives it back', () => {
    expect(parsePivotXml(pivotsXml(STORED))).toEqual(STORED);
    // A definition that kept no names keeps none.
    expect(parsePivotXml(pivotsXml(definition()))).toEqual(definition());
    expect(parsePivotXml('<worksheet><sheetData/></worksheet>')).toBeUndefined();
  });

  it('spells the name of the source and of the fields the way XML spells them', () => {
    const named: PivotDefinition = {
      ...STORED,
      source: { ...STORED.source, sheetName: 'Sales & "Co" <EU>' },
      fieldNames: ['Region & Co', 'Product <1>', `"Amount"`],
    };
    const xml = pivotsXml(named);
    expect(xml).toContain('source="Sales &amp; &quot;Co&quot; &lt;EU&gt;"');
    expect(xml).toContain('name="&quot;Amount&quot;"/>');
    expect(parsePivotXml(xml)).toEqual(named);
  });

  it('joins the list of extensions of its worksheet, or makes the list where the part ends', () => {
    const plain = '<worksheet><sheetData/></worksheet>';
    expect(insertPivotsXlsx(plain, STORED)).toMatch(/^<worksheet><sheetData\/><extLst><ext uri="\{8E4F/);
    expect(insertPivotsXlsx(plain, STORED).endsWith('</og:pivots></ext></extLst></worksheet>')).toBe(true);

    const withCharts = `<worksheet><sheetData/><extLst>${CHART_EXT}</ext></extLst></worksheet>`;
    expect(insertPivotsXlsx(withCharts, STORED)).toBe(
      `<worksheet><sheetData/><extLst>${CHART_EXT}</ext>${PIVOT_EXT}${pivotsXml(STORED)}</ext></extLst></worksheet>`
    );
    // The list of an element inside the worksheet is not the worksheet's own.
    const inner = `<worksheet><sheetData><c r="A1"><extLst><ext uri="{other}"/></extLst></c></sheetData></worksheet>`;
    const patched = insertPivotsXlsx(inner, STORED);
    expect(patched).toBe(
      '<worksheet><sheetData><c r="A1"><extLst><ext uri="{other}"/></extLst></c></sheetData>' +
        `<extLst>${PIVOT_EXT}${pivotsXml(STORED)}</ext></extLst></worksheet>`
    );
    expect(insertPivotsXlsx('<x><extLst></extLst></x>', STORED)).toBe('<x><extLst></extLst></x>');
  });

  it('stands at the end of the table of its sheet in the content of an .ods', () => {
    const content =
      '<office:spreadsheet><table:table table:name="Data"><table:table-row/></table:table>' +
      '<table:table table:name="Pivot"><table:table-row/><og:charts/></table:table>' +
      '<table:named-expressions/></office:spreadsheet>';
    const patched = insertPivotsOds(content, 1, STORED);
    // Behind the rows and the charts of that table, and before the expressions of the workbook.
    expect(patched.indexOf(pivotsXml(STORED))).toBe(patched.indexOf('<og:charts/>') + '<og:charts/>'.length);
    expect(patched.endsWith('<table:named-expressions/></office:spreadsheet>')).toBe(true);
    expect(insertPivotsOds(content, 5, STORED)).toBe(content);
  });

  it('round-trips valueFormat through og:pivot XML, XLSX, and ODS', () => {
    const formatted: PivotDefinition = {
      ...STORED,
      values: [
        { col: 2, agg: 'sum' },
        { col: 2, agg: 'average' },
        { col: 2, agg: 'count' },
        { col: 2, agg: 'min' },
        { col: 2, agg: 'max' },
      ],
      valueFormat: 'currencyUsd',
      fieldNames: ['Region', 'Product', 'Amount', 'Amount', 'Amount', 'Amount', 'Amount'],
    };
    const xml = pivotsXml(formatted);
    expect(xml).toContain('valueFormat="currencyUsd"');
    expect(parsePivotXml(xml)).toEqual(formatted);

    const engine = withPivot();
    engine.pivots.insert('Formatted Pivot', formatted);
    const xlsxBytes = buildXlsxBytes(engine, ['Data', 'Pivot', 'Formatted Pivot']);
    const parsedXlsx = parseWorkbookBuffer(toBuffer(xlsxBytes), 'pivot-fmt.xlsx');
    expect(parsedXlsx[2].pivot).toEqual(formatted);
    expect(parsedXlsx[2].styles?.['2:1']).toMatchObject({ numFmt: 'currency', currencyCode: 'USD' });

    const odsBytes = buildOdsBytes(engine, ['Data', 'Pivot', 'Formatted Pivot']);
    const parsedOds = parseWorkbookBuffer(toBuffer(odsBytes), 'pivot-fmt.ods');
    expect(parsedOds[2].pivot).toEqual(formatted);
  });
});