import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';
import { buildCsvString, buildOdsBytes, buildXlsxBytes, parseWorkbookBuffer } from './io';
import { createOdsCellStyler } from './io/odsCellStyle';
import { readZipEntry, toBuffer } from './io/testFixtures';
import { alignmentXml } from './io/xlsxStyleParts';
import { restoreSnapshot, snapshotOfWorkbook } from '../hooks/sessionRestore';
import type { WorkbookSnapshot } from '../core/sessionStore';
import type { CellStyle } from '../types/grid';

const namesOf = (engine: WorkbookEngine) => engine.getSheets().map((sheet) => sheet.name);

describe('transactional loadSheets (K3)', () => {
  it('keeps the open workbook when a later sheet fails to load', () => {
    const engine = new WorkbookEngine();
    engine.loadSampleLedger();
    const totalsBefore = engine.getEvaluatedValue(0, 7, 1);

    expect(() =>
      engine.loadSheets([
        { name: 'New', data: [['value']] },
        { name: 'Broken', data: 'not a matrix' as unknown as string[][] },
      ])
    ).toThrow();
    expect(namesOf(engine)).toEqual(['Operating Ledger', 'Summary']);
    expect(engine.getEvaluatedValue(0, 7, 1)).toBe(totalsBefore);
    expect(engine.getEvaluatedValue(1, 2, 1)).toBe(totalsBefore);
    engine.destroy();
  });

  it('rejects oversized sheets before touching the open workbook', () => {
    const engine = new WorkbookEngine();
    engine.loadSampleLedger();

    expect(() =>
      engine.loadSheets([{ name: 'Huge', data: Array.from({ length: 10001 }, () => [1]) }])
    ).toThrow(/rows/i);
    expect(namesOf(engine)).toEqual(['Operating Ledger', 'Summary']);
    engine.destroy();
  });

  it('stays usable after a rejected load', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, '=1+1');
    expect(() =>
      engine.loadSheets([{ name: 'Broken', data: [['ok'], 'bad' as unknown as string[]] }])
    ).toThrow();

    engine.setCellInput(0, 0, 1, 'x');
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(2);
    expect(engine.getEvaluatedValue(0, 0, 1)).toBe('x');
    expect(engine.canUndo()).toBe(true);
    engine.undo();
    expect(engine.getRawInput(0, 0, 1)).toBe('');
    engine.destroy();
  });
});

describe('undo stays within what the sheet list shows (K3)', () => {
  it('does not offer an undo right after a workbook was loaded', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Imported', data: [['value', '=1+1']] }]);

    expect(engine.canUndo()).toBe(false);
    engine.undo();
    expect(engine.getRawInput(0, 0, 0)).toBe('value');
    expect(engine.getEvaluatedValue(0, 0, 1)).toBe(2);
    engine.destroy();
  });

  it('undoes a deleted, added or renamed sheet together with the rest', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'A', data: [['a']] },
      { name: 'B', data: [['b']] },
      { name: 'C', data: [['=A!A1']] },
    ]);

    engine.deleteSheet(1);
    expect(namesOf(engine)).toEqual(['A', 'C']);
    engine.undo();
    expect(namesOf(engine)).toEqual(['A', 'B', 'C']);

    engine.addSheet();
    expect(namesOf(engine)).toEqual(['A', 'B', 'C', 'Sheet4']);
    engine.undo();
    expect(namesOf(engine)).toEqual(['A', 'B', 'C']);

    engine.renameSheet(0, 'Renamed');
    expect(namesOf(engine)).toEqual(['Renamed', 'B', 'C']);
    // The formula engine rewrites references when a sheet is renamed.
    expect(engine.getRawInput(2, 0, 0)).toBe('=Renamed!A1');
    expect(engine.getEvaluatedValue(2, 0, 0)).toBe('a');

    engine.undo();
    expect(namesOf(engine)).toEqual(['A', 'B', 'C']);
    expect(engine.getRawInput(2, 0, 0)).toBe('=A!A1');
    engine.redo();
    expect(namesOf(engine)).toEqual(['Renamed', 'B', 'C']);
    expect(engine.getRawInput(2, 0, 0)).toBe('=Renamed!A1');
    engine.destroy();
  });

  it('keeps every sheet addressable after a sheet in the middle is deleted', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'A', data: [['a']] },
      { name: 'B', data: [['b']] },
      { name: 'C', data: [['c']] },
    ]);

    engine.deleteSheet(1);
    expect(engine.getRawInput(1, 0, 0)).toBe('c');
    engine.setCellInput(1, 0, 0, 'changed');
    engine.addSheet();
    engine.setCellInput(2, 0, 0, 'new');

    expect([0, 1, 2].map((index) => engine.getRawInput(index, 0, 0))).toEqual(['a', 'changed', 'new']);
    expect(engine.extractSheetMatrix(1)).toEqual([['changed']]);
    expect(engine.copyRangeAsTsv(1, { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } })).toBe('changed');
    engine.destroy();
  });
});

describe('sheet dimensions follow the data (K5)', () => {
  it('grows the sheet when a large block is pasted', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    const tsv = Array.from({ length: 200 }, (_, i) => `r${i}`).join('\n');

    const sheets = engine.pasteBlock(0, 0, 0, tsv);
    expect(sheets[0].rows).toBeGreaterThanOrEqual(200);
    expect(engine.getSheets()[0].rows).toBeGreaterThanOrEqual(200);
    expect(engine.extractSheetMatrix(0)).toHaveLength(200);
    expect(buildCsvString(engine, 0).trim().split('\n')).toHaveLength(200);
    engine.destroy();
  });

  it('grows the sheet when a cell below the default grid is written', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');

    engine.setCellInput(0, 59, 0, 'x');
    expect(engine.getSheets()[0].rows).toBeGreaterThanOrEqual(60);
    expect(engine.extractSheetMatrix(0)).toHaveLength(60);
    engine.destroy();
  });

  it('grows the column count for wide pastes', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');

    const sheets = engine.pasteBlock(0, 0, 0, Array.from({ length: 40 }, (_, c) => `c${c}`).join('\t'));
    expect(sheets[0].cols).toBeGreaterThanOrEqual(40);
    expect(engine.extractSheetMatrix(0)[0]).toHaveLength(40);
    engine.destroy();
  });

  it('refuses pastes beyond the row limit and leaves the sheet unchanged', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, 'keep');

    expect(() =>
      engine.pasteBlock(0, 0, 0, Array.from({ length: 10001 }, (_, i) => `r${i}`).join('\n'))
    ).toThrow(/rows/i);
    expect(engine.extractSheetMatrix(0)).toEqual([['keep']]);
    expect(engine.getSheets()[0].rows).toBe(50);
    engine.destroy();
  });

  it('refuses writes outside the column and cell limits', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, 'keep');

    const wide = Array.from({ length: 257 }, (_, c) => `c${c}`).join('\t');
    expect(() => engine.pasteBlock(0, 0, 0, wide)).toThrow(/columns/i);
    expect(() => engine.setCellInput(0, 9999, 255, 'x')).toThrow(/cells/i);
    expect(engine.getSheets()[0].rows).toBe(50);
    expect(engine.getSheets()[0].cols).toBe(16);
    expect(engine.extractSheetMatrix(0)).toEqual([['keep']]);
    engine.destroy();
  });

  it('returns the grown sheets so the caller can extend the selection', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');

    const sheets = engine.pasteBlock(0, 48, 14, 'a\tb\nc\td');
    expect(sheets[0].rows).toBeGreaterThanOrEqual(50);
    expect(sheets[0].cols).toBeGreaterThanOrEqual(16);
    expect(engine.extractSheetMatrix(0)).toHaveLength(50);
    expect(engine.extractSheetMatrix(0)[49]).toHaveLength(16);
    engine.destroy();
  });
});

describe('stored session style and colWidth sanitization (#87)', () => {
  const assertWellFormedXml = (xml: string): void => {
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    expect(doc.querySelector('parsererror')?.textContent ?? null).toBeNull();
  };

  it('sanitizes tampered styles and colWidths on restoreSnapshot so XLSX and ODS exports remain well-formed', () => {
    const engine = new WorkbookEngine('en');
    const tampered = {
      sheets: [
        {
          name: 'Data',
          data: [['hello', 42]],
          colWidths: {
            0: '100" evil="1',
            1: Number.NaN,
            2: -50,
            3: 180,
            999: 120,
            bad: 100,
          },
          styles: {
            '0:0': {
              align: 'right" evil="1',
              valign: 'top" injected="2',
              numFmt: 'bogus" x="3',
              fontColor: 'ZZZ"><x/>',
              fillColor: '#112233',
              currencyCode: 'US"><bad/>',
              formatCode: '0.00\u0000bad',
              bold: true,
              borders: { top: 'not-hex', bottom: 'aabbcc' },
            },
            '99999:0': { bold: true },
            'bad:key': { italic: true },
          },
        },
      ],
      activeSheetIndex: 0,
      activeCell: { row: 0, col: 0 },
      selection: { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
    } as unknown as WorkbookSnapshot;

    const view = restoreSnapshot(engine, tampered);
    expect(view.sheets[0].colWidths).toEqual({ 3: 180 });
    expect(view.sheets[0].styles).toEqual({
      '0:0': { bold: true, fillColor: '112233', borders: { bottom: 'AABBCC' } },
    });

    const xlsx = buildXlsxBytes(engine, ['Data']);
    const ods = buildOdsBytes(engine, ['Data']);
    engine.destroy();

    const xlsxStyles = readZipEntry(xlsx, 'xl/styles.xml');
    const odsContent = readZipEntry(ods, 'content.xml');
    assertWellFormedXml(xlsxStyles);
    assertWellFormedXml(odsContent);
    expect(xlsxStyles).not.toContain('evil=');
    expect(xlsxStyles).not.toContain('injected=');
    expect(odsContent).not.toContain('NaNpt');
    expect(odsContent).not.toContain('injected=');

    // Direct XML writer defense-in-depth rejects invalid alignment/valign values.
    const forged = { align: 'left" x="1', valign: 'top" y="2' } as unknown as CellStyle;
    expect(alignmentXml(forged)).toBeNull();
    const autoStyles: string[] = [];
    const styler = createOdsCellStyler(autoStyles, { code: 'USD', symbol: '$', excelFormat: '$#,##0.00' });
    expect(styler(forged)).toBeUndefined();
  });

  it('preserves styled empty template rows and wide column widths up to grid limits across reload and export (#87)', () => {
    const styles: Record<string, CellStyle> = {};
    for (let row = 0; row <= 200; row++) styles[`${row}:0`] = { fillColor: 'FFEEAA' };

    const engine = new WorkbookEngine('en');
    engine.loadWorkbook([
      {
        name: 'Template',
        data: [['Header']],
        styles: { ...styles, '10000:0': { fillColor: '112233' }, '0:256': { fillColor: '112233' } },
        colWidths: { 30: 222, 256: 180 },
      },
    ]);

    const snapshot = snapshotOfWorkbook(engine, {
      activeSheetIndex: 0,
      activeCell: { row: 0, col: 0 },
      selection: { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
    });
    engine.destroy();

    const reloaded = new WorkbookEngine('en');
    const view = restoreSnapshot(reloaded, snapshot);
    expect(Object.keys(view.sheets[0].styles)).toHaveLength(201);
    expect(view.sheets[0].styles['200:0']).toEqual({ fillColor: 'FFEEAA' });
    expect(view.sheets[0].styles['10000:0']).toBeUndefined();
    expect(view.sheets[0].styles['0:256']).toBeUndefined();
    expect(view.sheets[0].colWidths).toEqual({ 30: 222 });

    const xlsxSheets = parseWorkbookBuffer(toBuffer(buildXlsxBytes(reloaded, ['Template'])), 'template.xlsx');
    const odsSheets = parseWorkbookBuffer(toBuffer(buildOdsBytes(reloaded, ['Template'])), 'template.ods');
    reloaded.destroy();

    expect(Object.keys(xlsxSheets[0].styles ?? {})).toHaveLength(201);
    expect(xlsxSheets[0].styles?.['200:0']?.fillColor).toBe('FFEEAA');
    expect(xlsxSheets[0].colWidths?.[30]).toBe(222);

    expect(Object.keys(odsSheets[0].styles ?? {})).toHaveLength(201);
    expect(odsSheets[0].styles?.['200:0']?.fillColor).toBe('FFEEAA');
    expect(odsSheets[0].colWidths?.[30]).toBe(222);
  });
});
