import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, buildXlsxBytes, parseWorkbookBuffer } from './index';
import { engineWithFeatures } from './featuresFixture';
import { toBuffer } from './testFixtures';

/**
 * The two sheet features survive a round trip through both formats: the filter with
 * its criteria and the rules with the colours they paint come back the way they went
 * in, and a file without them is read as the plain sheet it is.
 */
describe('auto-filter and conditional formatting in a file', () => {
  it('keeps the filter and the rules through an .xlsx round trip', () => {
    const engine = engineWithFeatures();
    const bytes = buildXlsxBytes(engine, ['Data']);
    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'workbook.xlsx');
    const sheet = parsed[0];

    expect(sheet.filter).toBeDefined();
    expect(sheet.filter?.minRow).toBe(0);
    expect(sheet.filter?.maxRow).toBe(3);
    expect(sheet.filter?.columns).toEqual([{ col: 2, values: ['open'] }]);
    expect(sheet.conditionalFormats).toHaveLength(2);
    // The newest rule stands first, the way a spreadsheet reads its rules.
    expect(sheet.conditionalFormats?.[0]).toMatchObject({
      kind: 'textContains',
      value: 'open',
      fillColor: 'C6EFCE',
    });
    expect(sheet.conditionalFormats?.[1]).toMatchObject({
      kind: 'cellValue',
      operator: 'greaterThan',
      value: '100',
      fillColor: 'FFC7CE',
      fontColor: '9C0006',
    });
    engine.destroy();
  });

  it('keeps the filter and the rules through an .ods round trip', () => {
    const engine = engineWithFeatures();
    const bytes = buildOdsBytes(engine, ['Data']);
    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'workbook.ods');
    const sheet = parsed[0];

    expect(sheet.filter).toBeDefined();
    expect(sheet.filter?.minRow).toBe(0);
    expect(sheet.filter?.maxRow).toBe(3);
    expect(sheet.filter?.columns).toEqual([{ col: 2, values: ['open'] }]);
    expect(sheet.conditionalFormats).toHaveLength(2);
    // The newest rule stands first, the way a spreadsheet reads its rules.
    expect(sheet.conditionalFormats?.[0]).toMatchObject({
      kind: 'textContains',
      value: 'open',
      fillColor: 'C6EFCE',
    });
    expect(sheet.conditionalFormats?.[1]).toMatchObject({
      kind: 'cellValue',
      operator: 'greaterThan',
      value: '100',
      fillColor: 'FFC7CE',
      fontColor: '9C0006',
    });
    engine.destroy();
  });

  it('leaves a file without the features as it is', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Data', data: [['a'], ['b']] }]);
    const bytes = buildXlsxBytes(engine, ['Data']);
    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'workbook.xlsx');
    expect(parsed[0].filter).toBeUndefined();
    expect(parsed[0].conditionalFormats ?? []).toEqual([]);
    engine.destroy();
  });
});
