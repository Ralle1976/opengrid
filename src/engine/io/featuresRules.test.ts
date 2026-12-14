import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import type { ConditionalFormatRule } from '../../types/grid';
import { buildOdsBytes, buildXlsxBytes, parseWorkbookBuffer } from './index';
import { readZipEntry, toBuffer } from './testFixtures';

/**
 * The rules of the conditional formatting as the files hold them: the text a rule
 * compares with is written as the literal of a formula — quoted, a quote in it
 * twice — through both formats, and the whole palette of the G3 rules travels with
 * its colours and its cross-sheet thresholds.
 */
describe('the rules of a sheet in a file', () => {
  it('writes the text of a rule as the literal of its formula, a quote in it twice', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Data', data: [['State'], ['say "hi"'], ['x"&WEBSERVICE("x")&"y']] }]);
    // A quote ends a literal of a formula unless it stands twice; written once, what follows the
    // text would run as a formula on whoever opens the file.
    const values = ['say "hi"', 'x"&WEBSERVICE("x")&"y'];
    values.forEach((value, at) =>
      engine.addConditionalRule(0, {
        id: `rule-${at}`,
        minRow: 0,
        maxRow: 2,
        minCol: at,
        maxCol: at,
        kind: 'textContains',
        operator: 'greaterThan',
        value,
      })
    );
    const bytes = buildXlsxBytes(engine, ['Data']);
    const sheet = readZipEntry(bytes, 'xl/worksheets/sheet1.xml') ?? '';
    expect(sheet).toContain('<formula>NOT(ISERROR(SEARCH(&quot;say &quot;&quot;hi&quot;&quot;&quot;,A1)))</formula>');
    expect(sheet).toContain(
      '<formula>NOT(ISERROR(SEARCH(&quot;x&quot;&quot;&amp;WEBSERVICE(&quot;&quot;x&quot;&quot;)&amp;&quot;&quot;y&quot;,B1)))</formula>'
    );
    // The rules come back in the order of the file, which is not the order they were given in.
    const textsOf = (sheet: { conditionalFormats?: ConditionalFormatRule[] }) =>
      (sheet.conditionalFormats ?? []).map((rule) => rule.value).sort();
    const expected = [...values].sort();
    expect(textsOf(parseWorkbookBuffer(toBuffer(bytes), 'workbook.xlsx')[0])).toEqual(expected);
    const ods = buildOdsBytes(engine, ['Data']);
    expect(textsOf(parseWorkbookBuffer(toBuffer(ods), 'workbook.ods')[0])).toEqual(expected);
    engine.destroy();
  });

  it('quotes a text a rule compares with, the way a formula writes it', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Data', data: [['State'], ['open']] }]);
    engine.addConditionalRule(0, {
      id: 'r1',
      minRow: 1,
      maxRow: 1,
      minCol: 0,
      maxCol: 0,
      kind: 'cellValue',
      operator: 'equal',
      value: 'open',
      fillColor: 'C6EFCE',
    });
    engine.addConditionalRule(0, {
      id: 'r2',
      minRow: 1,
      maxRow: 1,
      minCol: 0,
      maxCol: 0,
      kind: 'cellValue',
      operator: 'greaterThan',
      value: '100',
      fontColor: '9C0006',
    });
    // Bare, "open" would name a cell; a number stands bare.
    const xlsx = buildXlsxBytes(engine, ['Data']);
    const sheet = readZipEntry(xlsx, 'xl/worksheets/sheet1.xml') ?? '';
    expect(sheet).toContain('<formula>&quot;open&quot;</formula>');
    expect(sheet).toContain('<formula>100</formula>');
    const values = parseWorkbookBuffer(toBuffer(xlsx), 'workbook.xlsx')[0].conditionalFormats;
    expect(values?.map((rule) => rule.value).sort()).toEqual(['100', 'open']);

    const ods = buildOdsBytes(engine, ['Data']);
    expect(readZipEntry(ods, 'content.xml')).toContain('calcext:value="=&quot;open&quot;"');
    const back = parseWorkbookBuffer(toBuffer(ods), 'workbook.ods')[0].conditionalFormats;
    expect(back?.map((rule) => rule.value).sort()).toEqual(['100', 'open']);
    engine.destroy();
  });

  it('keeps a quoted text of a rule through the .ods round trip', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Data', data: [['Note'], ['say "hi"'], ['plain']] }]);
    engine.addConditionalRule(0, {
      id: 'r1',
      minRow: 1,
      maxRow: 2,
      minCol: 0,
      maxCol: 0,
      kind: 'textContains',
      operator: 'greaterThan',
      value: 'say "hi"',
      fillColor: 'C6EFCE',
    });
    const ods = buildOdsBytes(engine, ['Data']);
    const back = parseWorkbookBuffer(toBuffer(ods), 'workbook.ods')[0].conditionalFormats;
    expect(back?.[0].value).toBe('say "hi"');
    engine.destroy();
  });

  it('roundtrips all G3 conditional rules and cross-sheet thresholds across xlsx and ods', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'Summary', data: [['Threshold'], [75]] },
      { name: 'Sales', data: [['Metric'], [10], [50], [10], ['PRO-01'], ['END-OK']] },
    ]);
    engine.addConditionalRule(1, {
      id: 'r-between',
      minRow: 1,
      maxRow: 5,
      minCol: 0,
      maxCol: 0,
      kind: 'cellValue',
      operator: 'between',
      value: '20',
      value2: '80',
      fillColor: 'FFF2CC',
    });
    engine.addConditionalRule(1, {
      id: 'r-starts',
      minRow: 1,
      maxRow: 5,
      minCol: 0,
      maxCol: 0,
      kind: 'textStartsWith',
      operator: 'equal',
      value: 'PRO',
      fontColor: '1F6FB2',
      bold: true,
    });
    engine.addConditionalRule(1, {
      id: 'r-ends',
      minRow: 1,
      maxRow: 5,
      minCol: 0,
      maxCol: 0,
      kind: 'textEndsWith',
      operator: 'equal',
      value: '-OK',
      fillColor: 'E2EFDA',
    });
    engine.addConditionalRule(1, {
      id: 'r-dup',
      minRow: 1,
      maxRow: 5,
      minCol: 0,
      maxCol: 0,
      kind: 'duplicateValues',
      operator: 'equal',
      value: '',
      fillColor: 'FCE4D6',
    });
    engine.addConditionalRule(1, {
      id: 'r-uniq',
      minRow: 1,
      maxRow: 5,
      minCol: 0,
      maxCol: 0,
      kind: 'uniqueValues',
      operator: 'equal',
      value: '',
      fontColor: '2E7D32',
    });
    engine.addConditionalRule(1, {
      id: 'r-scale',
      minRow: 1,
      maxRow: 3,
      minCol: 0,
      maxCol: 0,
      kind: 'colorScale',
      operator: 'equal',
      value: '',
      minColor: 'FCE4D6',
      maxColor: 'C6E0B4',
    });
    engine.addConditionalRule(1, {
      id: 'r-bar',
      minRow: 1,
      maxRow: 3,
      minCol: 0,
      maxCol: 0,
      kind: 'dataBar',
      operator: 'equal',
      value: '',
      barColor: '1B5E3F',
    });
    engine.addConditionalRule(1, {
      id: 'r-cross',
      minRow: 1,
      maxRow: 3,
      minCol: 0,
      maxCol: 0,
      kind: 'cellValue',
      operator: 'greaterOrEqual',
      value: '=Summary!$A$2',
      fillColor: 'DDEBF7',
    });

    const check = (ext: 'xlsx' | 'ods', bytes: Uint8Array) => {
      const parsed = parseWorkbookBuffer(toBuffer(bytes), `workbook.${ext}`)[1].conditionalFormats ?? [];
      expect(parsed).toHaveLength(8);
      expect(parsed.find((r) => r.kind === 'cellValue' && r.operator === 'between')?.value2).toBe('80');
      expect(parsed.find((r) => r.kind === 'textStartsWith')?.value).toBe('PRO');
      expect(parsed.find((r) => r.kind === 'textEndsWith')?.value).toBe('-OK');
      expect(parsed.find((r) => r.kind === 'duplicateValues')?.fillColor).toBe('FCE4D6');
      expect(parsed.find((r) => r.kind === 'uniqueValues')?.fontColor).toBe('2E7D32');
      expect(parsed.find((r) => r.kind === 'colorScale')).toMatchObject({
        minColor: 'FCE4D6',
        maxColor: 'C6E0B4',
      });
      expect(parsed.find((r) => r.kind === 'dataBar')?.barColor).toBe('1B5E3F');
      expect(parsed.find((r) => r.operator === 'greaterOrEqual')?.value).toBe('=Summary!$A$2');
    };

    check('xlsx', buildXlsxBytes(engine, ['Summary', 'Sales']));
    check('ods', buildOdsBytes(engine, ['Summary', 'Sales']));
    engine.destroy();
  });
});
