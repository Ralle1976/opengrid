import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { MAX_ROWS } from '../limits';
import { buildOdsBytes, parseWorkbookBuffer } from './index';
import { injectOdsValidations } from './odsValidation';
import { patchZipEntry, readZipEntry, toBuffer, workbookBytes } from './testFixtures';

function assertWellFormedXml(xml: string): void {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const err = doc.querySelector('parsererror');
  expect(err?.textContent ?? null).toBeNull();
}

describe('ODS validation and sparse style round trips (#91, #92)', () => {
  it('preserves multi-rule ODS validations, trailing repeated empty rows, default stop errorStyle, and emits zero stray ">" (#91)', () => {
    const engine = new WorkbookEngine('en');
    engine.loadSheets([
      {
        name: 'Sheet1',
        data: [['Start']],
        styles: { '11:0': { fillColor: 'FFEEAA' } },
        rowHeights: { 11: 44 },
      },
    ]);
    engine.setValidations(0, [
      {
        minRow: 0,
        maxRow: 1,
        minCol: 0,
        maxCol: 0,
        type: 'list',
        formula1: 'Yes,No',
        errorStyle: 'stop',
      },
      {
        minRow: 4,
        maxRow: 9,
        minCol: 1,
        maxCol: 1,
        type: 'whole',
        operator: 'between',
        formula1: '1',
        formula2: '10',
        errorStyle: 'info',
      },
    ]);
    const bytes = buildOdsBytes(engine, ['Sheet1']);
    engine.destroy();

    const contentXml = readZipEntry(bytes, 'content.xml');
    assertWellFormedXml(contentXml);
    expect(contentXml).not.toContain('</table:table-cell>>');
    expect(contentXml).not.toContain('/>>');

    const doc = new DOMParser().parseFromString(contentXml, 'text/xml');
    for (const rowEl of Array.from(doc.getElementsByTagName('table:table-row'))) {
      for (const child of Array.from(rowEl.childNodes)) {
        if (child.nodeType === 3) {
          expect(child.textContent?.trim() ?? '').toBe('');
        }
      }
    }

    const [reloaded] = parseWorkbookBuffer(toBuffer(bytes), 'multi-rule.ods');
    expect(reloaded.validations).toHaveLength(2);
    expect(reloaded.validations?.[0]).toMatchObject({
      minRow: 0,
      maxRow: 1,
      minCol: 0,
      maxCol: 0,
      type: 'list',
      formula1: 'Yes,No',
      errorStyle: 'stop',
    });
    expect(reloaded.validations?.[1]).toMatchObject({
      minRow: 4,
      maxRow: 9,
      minCol: 1,
      maxCol: 1,
      type: 'whole',
      operator: 'between',
      formula1: '1',
      formula2: '10',
      errorStyle: 'info',
    });
    expect(reloaded.styles?.['11:0']).toEqual({ fillColor: 'FFEEAA' });
    expect(reloaded.styles?.['5:0']).toBeUndefined();
    expect(reloaded.rowHeights?.[11]).toBe(44);
  });

  it('keeps ODS cell styles on empty self-closing cells and later columns without dropping or shifting (#92)', () => {
    const engine = new WorkbookEngine('en');
    engine.loadSheets([
      {
        name: 'Sparse',
        data: [['A', null, null, null, 'E', 'F']],
        styles: {
          '0:3': { fillColor: '112233' },
          '0:5': { fillColor: 'FFEEAA', bold: true },
        },
      },
    ]);
    const bytes = buildOdsBytes(engine, ['Sparse']);
    engine.destroy();

    assertWellFormedXml(readZipEntry(bytes, 'content.xml'));
    const [reloaded] = parseWorkbookBuffer(toBuffer(bytes), 'sparse-styles.ods');
    expect(reloaded.styles?.['0:3']).toEqual({ fillColor: '112233' });
    expect(reloaded.styles?.['0:5']).toEqual({ fillColor: 'FFEEAA', bold: true });
    expect(reloaded.styles?.['0:2']).toBeUndefined();
  });

  it('writes whole-column rules to the last row, however many columns they cover, and reads them back whole (#94)', () => {
    const engine = new WorkbookEngine('en');
    engine.loadSheets([{ name: 'Sheet1', data: [['Start']] }]);
    engine.setValidations(
      0,
      Array.from({ length: 15 }, (_, col) => ({
        minRow: 0,
        maxRow: MAX_ROWS - 1,
        minCol: col,
        maxCol: col,
        type: 'list',
        formula1: `opt${col}`,
      }))
    );
    const bytes = buildOdsBytes(engine, ['Sheet1']);
    engine.destroy();

    const contentXml = readZipEntry(bytes, 'content.xml');
    assertWellFormedXml(contentXml);
    // Rows behind the same marks are one band of the format, not one element per row.
    expect(contentXml.match(/<table:table-row\b/g)).toHaveLength(2);
    const [reloaded] = parseWorkbookBuffer(toBuffer(bytes), 'fifteen-bands.ods');
    expect(reloaded.validations).toHaveLength(15);
    for (const [col, rule] of (reloaded.validations ?? []).entries()) {
      expect(rule).toMatchObject({ minRow: 0, maxRow: MAX_ROWS - 1, minCol: col, maxCol: col });
    }
  });

  it('writes the marked rows of a band the file repeats as one band too, and reads them back as one rectangle (#94)', () => {
    const engine = new WorkbookEngine('en');
    engine.loadSheets([{ name: 'Data', data: [['Head']] }]);
    engine.setValidations(0, [{ minRow: 0, maxRow: 6, minCol: 0, maxCol: 0, type: 'list', formula1: 'Yes,No' }]);
    // Six equal empty rows behind the first, the way the program of the text document writes the rows a sheet does not use.
    const band = '<table:table-row table:number-rows-repeated="6"><table:table-cell/></table:table-row>';
    const bytes = patchZipEntry(workbookBytes('ods', [['Data', [['Head']]]]), 'content.xml', (xml) =>
      xml.replace(/<table:table-row\b[^>]*>[\s\S]*?<\/table:table-row>/, (row) => row + band)
    );

    const marked = injectOdsValidations(new Uint8Array(toBuffer(bytes)), engine);
    engine.destroy();

    const contentXml = readZipEntry(marked, 'content.xml');
    assertWellFormedXml(contentXml);
    expect(contentXml.match(/<table:table-row\b/g)).toHaveLength(2);
    expect(contentXml).toContain(
      '<table:table-row table:number-rows-repeated="6"><table:table-cell table:content-validation-name="og_val1"/></table:table-row>'
    );

    const [reloaded] = parseWorkbookBuffer(toBuffer(marked), 'repeated-band.ods');
    expect(reloaded.validations).toMatchObject([{ minRow: 0, maxRow: 6, minCol: 0, maxCol: 0, type: 'list', formula1: 'Yes,No' }]);
  });
});
