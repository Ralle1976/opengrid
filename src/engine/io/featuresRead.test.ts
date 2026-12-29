import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { hideFilteredRows } from './odsFeatureXml';
import { parseOdsAutoFilter, parseOdsConditionalFormats } from './odsFeaturesRead';
import { patchZipEntry, toBuffer, workbookBytes } from './testFixtures';
import { parseWorkbookBuffer } from './workbookImport';
import { parseDxfs, parseXlsxAutoFilter, parseXlsxConditionalFormats } from './xlsxFeaturesRead';

/**
 * The readers meet files other programs wrote. Their parts are put in front of them the
 * way the reference spreadsheets write them down.
 */
describe('the features in files other programs wrote', () => {
  it('reads the custom filter of a column and the blank of a list', () => {
    const custom = parseXlsxAutoFilter(
      '<autoFilter ref="A1:C9"><filterColumn colId="1"><customFilters>' +
        '<customFilter operator="greaterThan" val="10"/></customFilters></filterColumn></autoFilter>'
    );
    // The conditions travel into the grid as the custom filter of the column.
    expect(custom?.columns).toEqual([
      {
        col: 1,
        values: [],
        criteria: { join: 'and', conditions: [{ op: 'greaterThan', value: '10' }] },
      },
    ]);
    const blanks = parseXlsxAutoFilter(
      '<autoFilter ref="A1:C9"><filterColumn colId="2"><filters blank="1"/></filterColumn></autoFilter>'
    );
    expect(blanks?.columns).toEqual([{ col: 2, values: [''] }]);
  });

  it('reads a custom filter with two conditions and its or-group', () => {
    const joined = parseXlsxAutoFilter(
      '<autoFilter ref="A1:C9"><filterColumn colId="0"><customFilters and="0">' +
        '<customFilter operator="greaterThanOrEqual" val="5"/>' +
        '<customFilter operator="lessThanOrEqual" val="9"/></customFilters></filterColumn></autoFilter>'
    );
    expect(joined?.columns).toEqual([
      {
        col: 0,
        values: [],
        criteria: {
          join: 'or',
          conditions: [
            { op: 'greaterOrEqual', value: '5' },
            { op: 'lessOrEqual', value: '9' },
          ],
        },
      },
    ]);
    // A comparison the grid cannot hold leaves the column open, the way an unknown
    // rule leaves its cell alone.
    const unknown = parseXlsxAutoFilter(
      '<autoFilter ref="A1:C9"><filterColumn colId="0"><customFilters>' +
        '<customFilter operator="top10" val="3"/></customFilters></filterColumn></autoFilter>'
    );
    expect(unknown?.columns).toEqual([]);
  });

  it('leaves out a rule the grid cannot hold and reads between bounds', () => {
    const sheet =
      '<conditionalFormatting sqref="B2:B4"><cfRule type="cellIs" operator="greaterThan" dxfId="0">' +
      '<formula>B1</formula></cfRule><cfRule type="cellIs" operator="notBetween" dxfId="0">' +
      '<formula>1</formula><formula>5</formula></cfRule><cfRule type="cellIs" operator="between" dxfId="0">' +
      '<formula>1</formula><formula>5</formula></cfRule><cfRule type="cellIs" operator="notEqual" dxfId="0">' +
      '<formula>&quot;A &quot;&quot;B&quot;&quot;</formula></cfRule></conditionalFormatting>';
    const rules = parseXlsxConditionalFormats(sheet, [{ fillColor: 'FFC7CE' }]);
    expect(rules).toHaveLength(2);
    expect(rules[0]).toMatchObject({ operator: 'between', value: '1', value2: '5', fillColor: 'FFC7CE' });
    expect(rules[1]).toMatchObject({ operator: 'notEqual', value: 'A "B"', fillColor: 'FFC7CE' });
  });

  it('reads beginsWith, endsWith, duplicate, unique, colorScale, dataBar, and cross-sheet rules sorted by priority', () => {
    const sheet =
      '<conditionalFormatting sqref="A1:A10">' +
      '<cfRule type="dataBar" priority="4"><dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="FF1F6FB2"/></dataBar></cfRule>' +
      '<cfRule type="colorScale" priority="3"><colorScale><cfvo type="min"/><cfvo type="max"/><color rgb="FFFCE4D6"/><color rgb="FFC6E0B4"/></colorScale></cfRule>' +
      '<cfRule type="beginsWith" dxfId="0" priority="2" text="OK"><formula>LEFT(A1,2)=&quot;OK&quot;</formula></cfRule>' +
      '<cfRule type="duplicateValues" dxfId="0" priority="1"/>' +
      '<cfRule type="cellIs" operator="greaterOrEqual" dxfId="0" priority="5"><formula>Summary!$B$1</formula></cfRule>' +
      '</conditionalFormatting>';
    const rules = parseXlsxConditionalFormats(sheet, [{ fillColor: 'FFF2CC' }]);
    expect(rules.map((r) => r.kind)).toEqual([
      'duplicateValues',
      'textStartsWith',
      'colorScale',
      'dataBar',
      'cellValue',
    ]);
    expect(rules[1].value).toBe('OK');
    expect(rules[2]).toMatchObject({ minColor: 'FCE4D6', maxColor: 'C6E0B4' });
    expect(rules[3]).toMatchObject({ barColor: '1F6FB2' });
    expect(rules[4].value).toBe('=Summary!$B$1');
  });

  it('reads the looks the reference spreadsheet writes', () => {
    // LibreOffice names the pattern solid and puts the colour in its foreground.
    const looks = parseDxfs(
      '<dxfs count="2"><dxf><font><b val="1"/><color rgb="FF9C0006"/></font><fill>' +
        '<patternFill patternType="solid"><fgColor rgb="FFFFC7CE"/><bgColor rgb="FF000000"/>' +
        '</patternFill></fill></dxf><dxf><fill><patternFill><bgColor rgb="FFC6EFCE"/></patternFill>' +
        '</fill></dxf></dxfs>'
    );
    expect(looks).toEqual([
      { fontColor: '9C0006', fillColor: 'FFC7CE', bold: true },
      { fontColor: undefined, fillColor: 'C6EFCE', bold: undefined },
    ]);
  });

  it('takes a database range that shows its filter buttons, blanks included', () => {
    const content =
      '<table:database-ranges>' +
      '<table:database-range table:name="Range" table:target-range-address="Data.A1:Data.C9">' +
      '<table:filter><table:filter-and><table:filter-condition table:value="North" ' +
      'table:operator="=" table:field-number="0"/></table:filter-and></table:filter></table:database-range>' +
      '<table:database-range table:name="__Anonymous_Sheet_DB__0" table:target-range-address="Data.A1:Data.C9" ' +
      'table:display-filter-buttons="true"><table:filter><table:filter-or>' +
      '<table:filter-condition table:value="open" table:operator="=" table:field-number="2"/>' +
      '<table:filter-condition table:data-type="number" table:value="" table:operator="empty" ' +
      'table:field-number="2"/></table:filter-or></table:filter></table:database-range>' +
      '</table:database-ranges>';
    expect([...parseOdsAutoFilter(content)]).toEqual([
      ['Data', { minRow: 0, maxRow: 8, minCol: 0, maxCol: 2, columns: [{ col: 2, values: ['open', ''] }] }],
    ]);
  });

  it('reads a comparison whose operator carries a bare greater-than', () => {
    // A bare ">" inside an attribute value is legal XML and files in the wild write
    // it; the reader must not mistake it for the end of the tag.
    const content =
      '<table:database-ranges>' +
      '<table:database-range table:name="__Anonymous_Sheet_DB__0" table:target-range-address="Data.A1:Data.A4" ' +
      'table:display-filter-buttons="true"><table:filter><table:filter-and>' +
      '<table:filter-condition table:value="5" table:operator=">=" table:field-number="0"/>' +
      '</table:filter-and></table:filter></table:database-range></table:database-ranges>';
    expect([...parseOdsAutoFilter(content)]).toEqual([
      [
        'Data',
        {
          minRow: 0,
          maxRow: 3,
          minCol: 0,
          maxCol: 0,
          columns: [
            {
              col: 0,
              values: [],
              criteria: { join: 'and', conditions: [{ op: 'greaterOrEqual', value: '5' }] },
            },
          ],
        },
      ],
    ]);
  });

  it('finds the look of a rule under the name the reference spreadsheet shows', () => {
    const content =
      '<calcext:conditional-formats><calcext:conditional-format ' +
      'calcext:target-range-address="Data.C2:Data.C4"><calcext:condition ' +
      'calcext:apply-style-name="ConditionalStyle_1" calcext:value="=&quot;Open&quot;" ' +
      'calcext:base-cell-address="Data.C2"/></calcext:conditional-format></calcext:conditional-formats>';
    const styles =
      '<office:styles><style:style style:name="ConditionalStyle_5f_1" ' +
      'style:display-name="ConditionalStyle_1" style:family="table-cell">' +
      '<style:table-cell-properties fo:background-color="#c6efce"/></style:style></office:styles>';
    const rules = parseOdsConditionalFormats(content, styles).get('Data');
    expect(rules).toEqual([
      {
        id: expect.any(String),
        minRow: 1,
        maxRow: 3,
        minCol: 2,
        maxCol: 2,
        kind: 'cellValue',
        operator: 'equal',
        value: 'Open',
        fontColor: undefined,
        fillColor: 'C6EFCE',
        bold: undefined,
      },
    ]);
  });

  it('takes a band of equal rows apart around the rows it hides', () => {
    const body =
      '<table:table-row><table:table-cell/></table:table-row>' +
      '<table:table-row table:style-name="ro1" table:number-rows-repeated="4"><table:table-cell/></table:table-row>' +
      '<table:table-row table:number-rows-repeated="2" table:visibility="collapse"><table:table-cell/></table:table-row>';
    expect(hideFilteredRows(body, new Set([2, 3]))).toBe(
      '<table:table-row><table:table-cell/></table:table-row>' +
        '<table:table-row table:style-name="ro1"><table:table-cell/></table:table-row>' +
        '<table:table-row table:style-name="ro1" table:visibility="filter"><table:table-cell/></table:table-row>' +
        '<table:table-row table:style-name="ro1" table:visibility="filter"><table:table-cell/></table:table-row>' +
        '<table:table-row table:style-name="ro1"><table:table-cell/></table:table-row>' +
        '<table:table-row table:number-rows-repeated="2" table:visibility="collapse"><table:table-cell/></table:table-row>'
    );
  });

  it('takes a wide band apart without walking every row of it', () => {
    const body =
      '<table:table-row table:number-rows-repeated="1048570"><table:table-cell/></table:table-row>' +
      '<table:table-row><table:table-cell office:value="1"/></table:table-row>';
    const taken = hideFilteredRows(body, new Set([1048569]));
    expect(taken).toBe(
      '<table:table-row table:number-rows-repeated="1048569"><table:table-cell/></table:table-row>' +
        '<table:table-row table:visibility="filter"><table:table-cell/></table:table-row>' +
        '<table:table-row><table:table-cell office:value="1"/></table:table-row>'
    );
  });

  it('keeps the cells of a band that hides rows with content', () => {
    const body =
      '<table:table-row table:number-rows-repeated="3"><table:table-cell office:value="7" ' +
      'table:number-columns-repeated="2"/></table:table-row>';
    expect(hideFilteredRows(body, new Set([1]))).toBe(
      '<table:table-row><table:table-cell office:value="7" table:number-columns-repeated="2"/></table:table-row>' +
        '<table:table-row table:visibility="filter"><table:table-cell office:value="7" ' +
        'table:number-columns-repeated="2"/></table:table-row>' +
        '<table:table-row><table:table-cell office:value="7" table:number-columns-repeated="2"/></table:table-row>'
    );
  });

  it('imports XLSX formula cells that carry no cached value, even outside value cells (#17, #18)', () => {
    const base = workbookBytes('xlsx', [
      ['Mixed', [[7]]],
      ['FormulasOnly', [['placeholder']]],
    ]);
    const uncached = patchZipEntry(
      patchZipEntry(base, 'xl/worksheets/sheet1.xml', (xml) =>
        xml.replace(
          /<sheetData>[\s\S]*?<\/sheetData>/,
          '<sheetData>' +
            '<row r="1"><c r="A1"><v>7</v></c><c r="B1"><f>A1*2</f></c></row>' +
            '<row r="2"><c r="A2"><f>1+1</f><v/></c></row>' +
            '<row r="3"><c r="A3"><f>IF(TRUE,A2+1,0)</f></c></row>' +
          '</sheetData>'
        )
      ),
      'xl/worksheets/sheet2.xml',
      (xml) =>
        xml.replace(
          /<sheetData>[\s\S]*?<\/sheetData>/,
          '<sheetData>' +
            '<row r="1"><c r="A1"><f>10+5</f></c></row>' +
            '<row r="2"><c r="B2"><f>A1*3</f><v/></c></row>' +
          '</sheetData>'
        )
    );

    const parsed = parseWorkbookBuffer(toBuffer(uncached), 'uncached.xlsx');
    expect(parsed[0].data[0]).toEqual([7, '=A1*2']);
    expect(parsed[0].data[1]).toEqual(['=1+1', null]);
    expect(parsed[0].data[2]).toEqual(['=IF(TRUE,A2+1,0)', null]);
    expect(parsed[1].data).toEqual([
      ['=10+5', null],
      [null, '=A1*3'],
    ]);

    const engine = new WorkbookEngine('en');
    engine.loadSheets(parsed);
    expect(engine.getEvaluatedValue(0, 0, 1)).toBe(14);
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe(2);
    expect(engine.getEvaluatedValue(0, 2, 0)).toBe(3);
    expect(engine.getEvaluatedValue(1, 0, 0)).toBe(15);
    expect(engine.getEvaluatedValue(1, 1, 1)).toBe(45);
    engine.destroy();
  });

  it('handles self-closing sibling XML elements without greedy attribute swallowing (#92)', () => {
    const odsDataBar =
      '<calcext:conditional-formats>' +
      '<calcext:conditional-format calcext:target-range-address="Data.A1:Data.A4">' +
      '<calcext:data-bar calcext:positive-color="#1f6fb2"/>' +
      '<calcext:data-bar calcext:positive-color="#ff0000"><calcext:formatting-entry calcext:type="minimum"/></calcext:data-bar>' +
      '</calcext:conditional-format>' +
      '</calcext:conditional-formats>';
    const barRules = parseOdsConditionalFormats(odsDataBar, '').get('Data');
    expect(barRules).toHaveLength(1);
    expect(barRules?.[0]).toMatchObject({ kind: 'dataBar', barColor: '1F6FB2' });

    const xlsxFilter =
      '<autoFilter ref="A1:B5">' +
      '<filterColumn colId="0"><customFilters/><filters><filter val="alpha"/></filters></filterColumn>' +
      '<filterColumn colId="1"><customFilters><customFilter operator="greaterThan" val="10"/></customFilters></filterColumn>' +
      '</autoFilter>';
    const filter = parseXlsxAutoFilter(xlsxFilter);
    expect(filter?.columns).toEqual([
      {
        col: 1,
        values: [],
        criteria: { join: 'and', conditions: [{ op: 'greaterThan', value: '10' }] },
      },
    ]);
  });

  it('leaves the column of a filter that says nothing alone, and reads the column behind it (#94)', () => {
    const filter = parseXlsxAutoFilter(
      '<autoFilter ref="A1:C9">' +
        '<filterColumn colId="0" hiddenButton="1"/>' +
        '<filterColumn colId="1"><filters><filter val="beta"/></filters></filterColumn>' +
        '</autoFilter>'
    );
    expect(filter?.columns).toEqual([{ col: 1, values: ['beta'] }]);
  });

  it('reads an auto-filter of the text document that says nothing of its conditions, and the one behind it (#94)', () => {
    const ranges =
      '<table:database-ranges>' +
      '<table:database-range table:name="a" table:target-range-address="Data.A1:Data.C9" table:display-filter-buttons="true"/>' +
      '<table:database-range table:name="b" table:target-range-address="Other.A1:Other.C9" table:display-filter-buttons="true">' +
      '<table:filter><table:filter-condition table:field-number="0" table:operator="=" table:value="x"/>' +
      '</table:filter></table:database-range>' +
      '</table:database-ranges>';
    const filters = parseOdsAutoFilter(ranges);
    expect(filters.get('Data')).toEqual({ minRow: 0, maxRow: 8, minCol: 0, maxCol: 2, columns: [] });
    expect(filters.get('Other')?.columns).toEqual([{ col: 0, values: ['x'] }]);
  });
});
