import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { WorkbookEngine } from '../workbookEngine';
import { buildXlsxBytes } from './export';
import { listFromFile } from './validationFormat';
import { dataValidationXml, parseXlsxValidations } from './xlsxValidation';
import { parseWorkbookBuffer } from './workbookImport';
import { patchZipEntry, readZipEntry, toBuffer } from './testFixtures';

function assertWellFormedXml(xml: string): void {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const err = doc.querySelector('parsererror');
  expect(err?.textContent ?? null).toBeNull();
}

describe('XLSX data validation import (#26, #27)', () => {
  it('maps 0-based columns accurately instead of shifting one column to the right (#26)', () => {
    const xml =
      '<worksheet>' +
      '<dataValidations count="3">' +
      '<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorStyle="warning" errorTitle="Invalid" error="pick from the list" sqref="H1:H5"><formula1>"alpha,beta,gamma"</formula1></dataValidation>' +
      '<dataValidation type="whole" operator="between" allowBlank="1" sqref="A1:A3"><formula1>1</formula1><formula2>10</formula2></dataValidation>' +
      '<dataValidation type="list" sqref="I1:I5"><formula1>"one","two"</formula1></dataValidation>' +
      '</dataValidations>' +
      '</worksheet>';

    const rules = parseXlsxValidations(xml);
    expect(rules).toHaveLength(3);
    expect(rules[0]).toMatchObject({ minRow: 0, maxRow: 4, minCol: 7, maxCol: 7, type: 'list' });
    expect(rules[1]).toMatchObject({ minRow: 0, maxRow: 2, minCol: 0, maxCol: 0, type: 'whole' });
    expect(rules[2]).toMatchObject({ minRow: 0, maxRow: 4, minCol: 8, maxCol: 8, type: 'list' });
  });

  it('strips outer quotes from a single-quoted XLSX list literal while keeping comma-containing multi-entry lists intact (#27)', () => {
    expect(listFromFile('"alpha,beta,gamma"')).toBe('alpha,beta,gamma');
    expect(listFromFile('"alpha"')).toBe('alpha');
    expect(listFromFile('"one","two","three"')).toBe('one,two,three');
    expect(listFromFile('"a,b","c,d"')).toBe('"a,b","c,d"');
    expect(listFromFile('=Lists!$A$1:$A$3')).toBe('=Lists!$A$1:$A$3');
  });

  it('loads XLSX validation on the exact column with bare dropdown entries and validates input (#26, #27)', () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([['', '', '', '', '', '', '', 'alpha']]);
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const baseBytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
    const withDv = patchZipEntry(baseBytes, 'xl/worksheets/sheet1.xml', (xml) =>
      xml.replace(
        '</worksheet>',
        '<dataValidations count="1">' +
          '<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Invalid" error="pick from the list" sqref="H1:H5">' +
          '<formula1>"alpha,beta,gamma"</formula1>' +
          '</dataValidation>' +
          '</dataValidations></worksheet>'
      )
    );

    const parsed = parseWorkbookBuffer(toBuffer(withDv), 'features.xlsx');
    const engine = new WorkbookEngine('en');
    engine.loadSheets(parsed);

    const ruleOnH = engine.gate.ruleAt(0, 0, 7);
    expect(ruleOnH).toBeDefined();
    expect(ruleOnH?.minCol).toBe(7);
    expect(ruleOnH?.maxCol).toBe(7);
    expect(engine.gate.ruleAt(0, 0, 8)).toBeUndefined();

    expect(engine.gate.listFor(0, ruleOnH!)).toEqual(['alpha', 'beta', 'gamma']);
    expect(engine.gate.checkInput(0, 0, 7, 'alpha')).toEqual({ ok: true });
    expect(engine.gate.checkInput(0, 0, 7, 'beta')).toEqual({ ok: true });
    expect(engine.gate.checkInput(0, 0, 7, 'gamma')).toEqual({ ok: true });
    expect(engine.gate.checkInput(0, 0, 7, 'zzz').ok).toBe(false);
    expect(engine.gate.checkInput(0, 0, 8, 'zzz')).toEqual({ ok: true });

    engine.destroy();
  });

  it('writes well-formed <dataValidation> XML with space, single equals, and <formula1>/<formula2> (#16)', () => {
    const xml = dataValidationXml(
      {
        minRow: 0,
        maxRow: 4,
        minCol: 7,
        maxCol: 7,
        type: 'list',
        formula1: 'alpha,beta,gamma',
        allowBlank: true,
        promptTitle: 'Pick',
        prompt: 'Choose one',
        errorStyle: 'warning',
        errorTitle: 'Invalid',
        error: 'pick from the list',
      },
      'en',
      new Map()
    );
    assertWellFormedXml(xml);
    expect(xml).toContain('<dataValidation ');
    expect(xml).not.toContain('==');
    expect(xml).toContain('<formula1>&quot;alpha&quot;,&quot;beta&quot;,&quot;gamma&quot;</formula1>');
    expect(xml).not.toContain('<formula>');

    const engine = new WorkbookEngine('en');
    engine.loadSheets([{ name: 'Sheet1', data: [['alpha']] }]);
    engine.setValidations(0, [
      {
        minRow: 0,
        maxRow: 2,
        minCol: 0,
        maxCol: 0,
        type: 'whole',
        operator: 'between',
        formula1: '1',
        formula2: '10',
        errorStyle: 'info',
        errorTitle: 'Bounds',
        error: '1 to 10',
      },
      {
        minRow: 0,
        maxRow: 4,
        minCol: 1,
        maxCol: 1,
        type: 'list',
        formula1: 'alpha,beta',
        errorStyle: 'warning',
        errorTitle: 'Invalid',
        error: 'pick one',
      },
    ]);
    const bytes = buildXlsxBytes(engine, ['Sheet1']);
    engine.destroy();

    const sheetXml = readZipEntry(bytes, 'xl/worksheets/sheet1.xml');
    assertWellFormedXml(sheetXml);
    expect(sheetXml).toContain('<formula1>1</formula1><formula2>10</formula2>');

    const [reloaded] = parseWorkbookBuffer(toBuffer(bytes), 'validated.xlsx');
    expect(reloaded.validations).toHaveLength(2);
    expect(reloaded.validations?.[0]).toMatchObject({
      type: 'whole',
      operator: 'between',
      formula1: '1',
      formula2: '10',
      errorStyle: 'info',
      errorTitle: 'Bounds',
      error: '1 to 10',
    });
    expect(reloaded.validations?.[1]).toMatchObject({
      type: 'list',
      formula1: 'alpha,beta',
      errorStyle: 'warning',
      errorTitle: 'Invalid',
      error: 'pick one',
    });
  });

  it('writes both <formula1> and <formula2> for two-sided operators even when formula2 is omitted (#10, fixed in b0d00b8)', () => {
    const xml = dataValidationXml(
      {
        minRow: 0,
        maxRow: 0,
        minCol: 0,
        maxCol: 0,
        type: 'whole',
        operator: 'between',
        formula1: '5',
      },
      'en',
      new Map()
    );
    assertWellFormedXml(xml);
    expect(xml).toContain('<formula1>5</formula1><formula2>5</formula2>');
    expect(xml).not.toContain('<formula>');

    const parsed = parseXlsxValidations(`<worksheet><dataValidations count="1">${xml}</dataValidations></worksheet>`);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      type: 'whole',
      operator: 'between',
      formula1: '5',
      formula2: '5',
    });
  });

  it('rejects unsafe DDE, network, macro, and external-link validation formulas on XLSX import and export (#85)', () => {
    const xml =
      '<worksheet><dataValidations count="6">' +
      '<dataValidation type="list" sqref="A1"><formula1>WEBSERVICE("https://example.invalid/a")</formula1></dataValidation>' +
      '<dataValidation type="list" sqref="A2"><formula1>DDE("cmd","/C calc","A0")</formula1></dataValidation>' +
      '<dataValidation type="list" sqref="A3"><formula1>[1]Sheet1!$A$1:$A$3</formula1></dataValidation>' +
      '<dataValidation type="whole" operator="between" sqref="A4"><formula1>1</formula1><formula2>EXEC("calc")</formula2></dataValidation>' +
      '<dataValidation type="decimal" operator="greaterThan" sqref="A5"><formula1>cmd|\' /C calc\'!A0</formula1></dataValidation>' +
      '<dataValidation type="whole" operator="between" sqref="A6"><formula1>1</formula1><formula2>10</formula2></dataValidation>' +
      '</dataValidations></worksheet>';

    const rules = parseXlsxValidations(xml);
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({ minRow: 5, maxRow: 5, minCol: 0, maxCol: 0, formula1: '1', formula2: '10' });

    expect(
      dataValidationXml(
        { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0, type: 'list', formula1: '=WEBSERVICE("https://example.invalid")' },
        'en',
        new Map()
      )
    ).toBe('');
    expect(
      dataValidationXml(
        { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0, type: 'whole', operator: 'between', formula1: '1', formula2: '=[1]Sheet1!A1' },
        'en',
        new Map()
      )
    ).toBe('');
  });
});
