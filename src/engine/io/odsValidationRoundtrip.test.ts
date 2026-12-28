import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, parseWorkbookBuffer } from './index';
import { readZipEntry, toBuffer } from './testFixtures';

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
});
