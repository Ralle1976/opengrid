import { describe, expect, it } from 'vitest';
import { ProtectedSheetError } from '../protection';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, buildXlsxBytes, parseWorkbookBuffer } from './index';
import { engineWithFeatures } from './featuresFixture';
import { readZipEntry, toBuffer } from './testFixtures';

function assertWellFormedXml(xml: string): void {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const err = doc.querySelector('parsererror');
  expect(err?.textContent ?? null).toBeNull();
}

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

function engineWithWaveG4Features(): WorkbookEngine {
  const engine = new WorkbookEngine('en');
  engine.loadSheets([
    {
      name: 'Data',
      data: [
        ['Status', 'Qty', 'Link'],
        ['alpha', 5, 'Docs'],
      ],
    },
    {
      name: 'Target',
      data: [['Destination']],
    },
  ]);
  engine.setValidations(0, [
    {
      minRow: 1,
      maxRow: 3,
      minCol: 0,
      maxCol: 0,
      type: 'list',
      formula1: 'alpha,beta,gamma',
      allowBlank: true,
      promptTitle: 'Status',
      prompt: 'Pick one',
      errorStyle: 'warning',
      errorTitle: 'Check',
      error: 'Choose from list',
    },
    {
      minRow: 1,
      maxRow: 3,
      minCol: 1,
      maxCol: 1,
      type: 'whole',
      operator: 'between',
      formula1: '1',
      formula2: '10',
      errorStyle: 'info',
      errorTitle: 'Range',
      error: '1 to 10',
    },
  ]);
  engine.setCellComment(0, 1, 0, { text: 'Verified status', author: 'Ada' });
  engine.setCellComment(0, 2, 2, { text: 'Note on empty cell', author: 'Linus' });
  engine.setCellHyperlink(0, 1, 2, { target: 'https://example.org/docs', tooltip: 'Open docs' });
  engine.setCellHyperlink(0, 2, 0, { target: '#Target!A1' });
  engine.setSheetProtection(0, { enabled: true });
  return engine;
}

describe('Wave G4 features round trip through .xlsx and .ods (#14, #15, #16)', () => {
  it('keeps validations, comments, hyperlinks, and protection through an .xlsx round trip', () => {
    const engine = engineWithWaveG4Features();
    const bytes = buildXlsxBytes(engine, ['Data', 'Target']);
    engine.destroy();

    assertWellFormedXml(readZipEntry(bytes, 'xl/worksheets/sheet1.xml'));
    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'g4.xlsx');
    const data = parsed[0];
    const target = parsed[1];

    expect(data.validations).toHaveLength(2);
    expect(data.validations?.[0]).toMatchObject({
      minRow: 1,
      maxRow: 3,
      minCol: 0,
      maxCol: 0,
      type: 'list',
      formula1: 'alpha,beta,gamma',
      allowBlank: true,
      promptTitle: 'Status',
      prompt: 'Pick one',
      errorStyle: 'warning',
      errorTitle: 'Check',
      error: 'Choose from list',
    });
    expect(data.validations?.[1]).toMatchObject({
      minRow: 1,
      maxRow: 3,
      minCol: 1,
      maxCol: 1,
      type: 'whole',
      operator: 'between',
      formula1: '1',
      formula2: '10',
      errorStyle: 'info',
      errorTitle: 'Range',
      error: '1 to 10',
    });
    expect(data.comments?.['1:0']).toEqual({ text: 'Verified status', author: 'Ada' });
    expect(data.comments?.['2:2']).toEqual({ text: 'Note on empty cell', author: 'Linus' });
    expect(data.hyperlinks?.['1:2']).toEqual({ target: 'https://example.org/docs', tooltip: 'Open docs' });
    expect(data.hyperlinks?.['2:0']).toEqual({ target: '#Target!A1' });
    expect(data.protection).toEqual({ enabled: true });
    expect(target.protection).toBeUndefined();

    const reopened = new WorkbookEngine('en');
    reopened.loadSheets(parsed);
    expect(() => reopened.setCellInput(0, 0, 0, 'Locked')).toThrow(ProtectedSheetError);
    reopened.setCellInput(1, 0, 0, 'Open');
    expect(reopened.getEvaluatedValue(1, 0, 0)).toBe('Open');
    reopened.destroy();
  });

  it('keeps validations, comments, hyperlinks, and protection through an .ods round trip', () => {
    const engine = engineWithWaveG4Features();
    const bytes = buildOdsBytes(engine, ['Data', 'Target']);
    engine.destroy();

    assertWellFormedXml(readZipEntry(bytes, 'META-INF/manifest.xml'));
    assertWellFormedXml(readZipEntry(bytes, 'content.xml'));
    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'g4.ods');
    const data = parsed[0];
    const target = parsed[1];

    expect(data.validations).toHaveLength(2);
    expect(data.validations?.[0]).toMatchObject({
      minRow: 1,
      maxRow: 3,
      minCol: 0,
      maxCol: 0,
      type: 'list',
      formula1: 'alpha,beta,gamma',
      allowBlank: true,
      promptTitle: 'Status',
      prompt: 'Pick one',
      errorStyle: 'warning',
      errorTitle: 'Check',
      error: 'Choose from list',
    });
    expect(data.validations?.[1]).toMatchObject({
      minRow: 1,
      maxRow: 3,
      minCol: 1,
      maxCol: 1,
      type: 'whole',
      operator: 'between',
      formula1: '1',
      formula2: '10',
      errorStyle: 'info',
      errorTitle: 'Range',
      error: '1 to 10',
    });
    expect(data.comments?.['1:0']).toEqual({ text: 'Verified status', author: 'Ada' });
    expect(data.comments?.['2:2']).toEqual({ text: 'Note on empty cell', author: 'Linus' });
    expect(data.hyperlinks?.['1:2']?.target).toBe('https://example.org/docs');
    expect(data.hyperlinks?.['2:0']?.target).toBe('#Target!A1');
    expect(data.protection).toEqual({ enabled: true });
    expect(target.protection).toBeUndefined();

    const reopened = new WorkbookEngine('en');
    reopened.loadSheets(parsed);
    expect(() => reopened.setCellInput(0, 0, 0, 'Locked')).toThrow(ProtectedSheetError);
    reopened.setCellInput(1, 0, 0, 'Open');
    expect(reopened.getEvaluatedValue(1, 0, 0)).toBe('Open');
    reopened.destroy();
  });

  it('keeps ODS sheet protection on only the protected sheet across 3 sheets without leaking (#11, fixed in b0d00b8)', () => {
    const engine = new WorkbookEngine('en');
    engine.loadSheets([
      { name: 'First', data: [['a']] },
      { name: 'Second', data: [['b']] },
      { name: 'Third', data: [['c']] },
    ]);
    engine.setSheetProtection(0, { enabled: true });
    const firstOnlyBytes = buildOdsBytes(engine, ['First', 'Second', 'Third']);
    engine.destroy();

    const firstContent = readZipEntry(firstOnlyBytes, 'content.xml');
    expect(firstContent.match(/table:protected="true"/g)?.length ?? 0).toBe(1);
    const parsedFirstOnly = parseWorkbookBuffer(toBuffer(firstOnlyBytes), 'first-protected.ods');
    expect(parsedFirstOnly[0].protection).toEqual({ enabled: true });
    expect(parsedFirstOnly[1].protection).toBeUndefined();
    expect(parsedFirstOnly[2].protection).toBeUndefined();

    // Also verify when only the second sheet is protected (sheet 0 remains open).
    const secondEngine = new WorkbookEngine('en');
    secondEngine.loadSheets([
      { name: 'First', data: [['a']] },
      { name: 'Second', data: [['b']] },
      { name: 'Third', data: [['c']] },
    ]);
    secondEngine.setSheetProtection(1, { enabled: true });
    const secondOnlyBytes = buildOdsBytes(secondEngine, ['First', 'Second', 'Third']);
    secondEngine.destroy();

    const secondContent = readZipEntry(secondOnlyBytes, 'content.xml');
    expect(secondContent.match(/table:protected="true"/g)?.length ?? 0).toBe(1);
    const parsedSecondOnly = parseWorkbookBuffer(toBuffer(secondOnlyBytes), 'second-protected.ods');
    expect(parsedSecondOnly[0].protection).toBeUndefined();
    expect(parsedSecondOnly[1].protection).toEqual({ enabled: true });
    expect(parsedSecondOnly[2].protection).toBeUndefined();
  });
});
