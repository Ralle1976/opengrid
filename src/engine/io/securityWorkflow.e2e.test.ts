// Guided end-to-end security workflow covering import, session restore, export, and storage cleanup (#82-#89).

import { describe, expect, it } from 'vitest';
import { createLocalSessionStore, type WorkbookSnapshot } from '../../core/sessionStore';
import { setKeepEnabled } from '../../core/keepSetting';
import { ORIGIN, restoreSnapshot, snapshotOfWorkbook } from '../../hooks/sessionRestore';
import { WorkbookEngine } from '../workbookEngine';
import { buildCsvString, buildOdsBytes, buildXlsxBytes, parseWorkbookFile } from './index';
import { importError, patchZipEntry, readZipEntry, textBytes, toBuffer, workbookBytes } from './testFixtures';
import { escapeXmlText } from './xml';

function assertWellFormedXml(xml: string): void {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  expect(doc.querySelector('parsererror')?.textContent ?? null).toBeNull();
}

describe('guided E2E security workflow (#82-#89)', () => {
  it('enforces formula guards, repeat limits, session sanitization, XML escaping, and IDB cleanup end-to-end', async () => {
    // 1. Delimited import retains neutralizing apostrophe on unsafe formulas (#82).
    const csv = 'Item,Value\nBad,=WEBSERVICE("https://example.invalid/feed")\nSafe,=10+5\n';
    const importedCsv = parseWorkbookFile(toBuffer(textBytes(csv)), 'workflow.csv');
    expect(importedCsv.sheets[0].unsafeCells).toEqual([{ row: 1, col: 1, risk: 'network' }]);
    const engine = new WorkbookEngine('en');
    engine.loadWorkbook(importedCsv.sheets);
    expect(engine.isFormulaCell(0, 1, 1)).toBe(false);
    expect(engine.getEvaluatedValue(0, 2, 1)).toBe(15);

    // 2. Numeric cells with crafted formatCode are neutralized on CSV export while negative currency stays intact (#83).
    engine.setCellInput(0, 3, 0, '1');
    engine.setCellInput(0, 3, 1, '-1234.5');
    engine.updateRangeStyle(0, { start: { row: 3, col: 0 }, end: { row: 3, col: 0 } }, { formatCode: '"=cmd|\' /C calc\'!A0"0' });
    engine.updateRangeStyle(0, { start: { row: 3, col: 1 }, end: { row: 3, col: 1 } }, { numFmt: 'currency' });
    const exportedCsv = buildCsvString(engine, 0);
    expect(exportedCsv).toContain("\"'=cmd|' /C calc'!A01\",\"-$1,234.50\"");

    // 3. Crafted ODS repeat bomb is rejected rapidly before allocating past MAX_CELLS (#84).
    const repeated = Array.from(
      { length: 12 },
      () => '<table:table-row table:number-rows-repeated="1000"><table:table-cell table:style-name="ce1" table:number-columns-repeated="512"/></table:table-row>'
    ).join('');
    const bombOds = patchZipEntry(workbookBytes('ods', [['Data', [['ok']]]]), 'content.xml', (xml) =>
      xml
        .replace('</office:automatic-styles>', '<style:style style:name="ce1" style:family="table-cell"><style:text-properties fo:font-weight="bold"/></style:style></office:automatic-styles>')
        .replace('</table:table>', `${repeated}</table:table>`)
    );
    expect(importError(bombOds, 'bomb.ods')).toMatchObject({ name: 'ImportError', code: 'limit' });

    // 4. Tampered session restore sanitizes styles, colWidths, and unsafe validations (#85, #87).
    const specialSheet = 'Ops & "Q4" <2026>';
    engine.renameSheet(0, specialSheet);
    const snap = snapshotOfWorkbook(engine, {
      activeSheetIndex: 0,
      activeCell: ORIGIN,
      selection: { start: ORIGIN, end: ORIGIN },
    });
    const tampered = {
      ...snap,
      sheets: [
        {
          ...snap.sheets[0],
          colWidths: { 0: 'bad" x="1', 1: 160 } as unknown as Record<number, number>,
          styles: {
            ...snap.sheets[0].styles,
            '0:0': { align: 'right" evil="1', valign: 'top" evil="2', bold: true } as unknown as Record<string, unknown>,
          },
          validations: [
            { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0, type: 'list', formula1: '=DDE("cmd","/C calc","A0")' },
            { minRow: 0, maxRow: 0, minCol: 1, maxCol: 1, type: 'whole', operator: 'between', formula1: '1', formula2: '100' },
          ],
        },
      ],
    } as unknown as WorkbookSnapshot;

    const restored = new WorkbookEngine('en');
    const view = restoreSnapshot(restored, tampered);
    expect(view.sheets[0].colWidths).toEqual({ 1: 160 });
    expect(view.sheets[0].styles['0:0']).toEqual({ bold: true });
    expect(view.sheets[0].validations).toHaveLength(1);

    // 5. Define names referencing XML-significant sheet name -> ODS & XLSX export stay well-formed and round-trip (#89).
    const sheetId = view.sheets[0].id;
    restored.names.define({ name: 'ScoreCell', expression: 'B3', contextSheetId: sheetId });
    restored.names.define({ name: 'DoubleScore', expression: 'ScoreCell*2', contextSheetId: sheetId });
    const xlsxBytes = buildXlsxBytes(restored, [specialSheet]);
    const odsBytes = buildOdsBytes(restored, [specialSheet]);
    assertWellFormedXml(readZipEntry(xlsxBytes, 'xl/styles.xml'));
    const odsContent = readZipEntry(odsBytes, 'content.xml');
    assertWellFormedXml(odsContent);
    expect(odsContent).not.toContain('evil=');
    expect(odsContent).not.toContain('NaNpt');
    expect(odsContent).toContain(escapeXmlText(`$'${specialSheet}'`));

    const reimportedOds = parseWorkbookFile(toBuffer(odsBytes), 'roundtrip.ods');
    const verifyEngine = new WorkbookEngine('en');
    expect(verifyEngine.loadWorkbook(reimportedOds.sheets, reimportedOds.definedNames).refusedNames).toEqual([]);
    expect(verifyEngine.names.list().find((n) => n.name === 'DoubleScore')?.value).toBe('30');

    engine.destroy();
    restored.destroy();
    verifyEngine.destroy();

    // 6. Tier-2 cleanup removes stored IndexedDB entry even when indexedDB.databases() is unavailable (#86).
    const storageKey = 'opengrid:e2e:security';
    const idbEntries = new Map<string, unknown>([[storageKey, { saved: true }]]);
    const mockIdb = {
      open: () => {
        const req: Record<string, unknown> = {};
        req.result = {
          objectStoreNames: { contains: (n: string) => n === 'sessions' },
          close: () => undefined,
          transaction: () => ({
            objectStore: () => ({
              delete: (k: string) => {
                const delReq: Record<string, unknown> = {};
                idbEntries.delete(k);
                queueMicrotask(() => (delReq.onsuccess as (() => void) | undefined)?.());
                return delReq;
              },
            }),
          }),
        };
        queueMicrotask(() => (req.onsuccess as (() => void) | undefined)?.());
        return req;
      },
    } as unknown as IDBFactory;

    const origIdb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
    try {
      Object.defineProperty(globalThis, 'indexedDB', { value: mockIdb, configurable: true });
      setKeepEnabled(false);
      const store = createLocalSessionStore<WorkbookSnapshot>({ app: 'opengrid', schemaVersion: 1, storageKey });
      await store.discardStoredIfNotKept();
      expect(idbEntries.has(storageKey)).toBe(false);
    } finally {
      if (origIdb) Object.defineProperty(globalThis, 'indexedDB', origIdb);
      else Reflect.deleteProperty(globalThis, 'indexedDB');
    }
  });

  it('preserves C2-neutralized formulas, literal "=" text, template bounds, sparse ODS styles, and multi-rule ODS validations end-to-end (#90-#93)', () => {
    // 1. Import CSV with unsafe formula, literal '=10+5 text, and live formula (#90).
    const csv = [
      'Item,Value,Note,StyledEmpty,ColE,ColF',
      'Bad,=WEBSERVICE("https://example.invalid/feed"),ok,,E,F',
      "Literal,'=10+5,keep,,E2,F2",
      'Safe,=10+5,calc,,E3,F3',
    ].join('\n');
    const parsedCsv = parseWorkbookFile(toBuffer(textBytes(csv)), 'qa-batch.csv');

    // 2. Attach template bounds, sparse styles, rowHeight, late merge, and multi-rule + whole-column validations (#91-#93).
    const engine = new WorkbookEngine('en');
    engine.loadWorkbook([
      {
        ...parsedCsv.sheets[0],
        styles: {
          ...(parsedCsv.sheets[0].styles ?? {}),
          '1:3': { fillColor: '112233' },
          '1:5': { fillColor: 'FFEEAA', bold: true },
          '200:0': { fillColor: 'DDEBF7' },
        },
        colWidths: { 30: 222 },
        rowHeights: { 200: 46 },
        merges: [{ minRow: 199, maxRow: 200, minCol: 0, maxCol: 1 }],
        validations: [
          { minRow: 1, maxRow: 2, minCol: 0, maxCol: 0, type: 'list', formula1: 'Bad,Literal,Safe', errorStyle: 'stop' },
          { minRow: 5, maxRow: 10, minCol: 1, maxCol: 1, type: 'whole', operator: 'between', formula1: '1', formula2: '50', errorStyle: 'info' },
          { minRow: 1, maxRow: 9999, minCol: 2, maxCol: 2, type: 'list', formula1: 'ok,keep,calc', errorStyle: 'stop' },
        ],
      },
    ]);

    // 3. Persist local copy and reload -> neutralized formula & '=10+5 stay text, template bounds & validations stay intact.
    const snap = snapshotOfWorkbook(engine, {
      activeSheetIndex: 0,
      activeCell: ORIGIN,
      selection: { start: ORIGIN, end: ORIGIN },
    });
    engine.destroy();

    const reloaded = new WorkbookEngine('en');
    const view = restoreSnapshot(reloaded, snap);
    expect(reloaded.isFormulaCell(0, 1, 1)).toBe(false);
    expect(reloaded.getEvaluatedValue(0, 1, 1)).toBe('=WEBSERVICE("https://example.invalid/feed")');
    expect(reloaded.isFormulaCell(0, 2, 1)).toBe(false);
    expect(reloaded.getEvaluatedValue(0, 2, 1)).toBe('=10+5');
    expect(reloaded.isFormulaCell(0, 3, 1)).toBe(true);
    expect(reloaded.getEvaluatedValue(0, 3, 1)).toBe(15);

    expect(view.sheets[0].rows).toBe(211);
    expect(view.sheets[0].cols).toBe(35);
    expect(view.sheets[0].rowHeights?.[200]).toBe(46);
    expect(view.sheets[0].merges).toEqual([{ minRow: 199, maxRow: 200, minCol: 0, maxCol: 1 }]);
    expect(view.sheets[0].validations?.[2].maxRow).toBe(9999);

    // 4. Export to ODS and re-import -> well-formed XML (no stray '>'), multi-rule validations & sparse styles intact.
    const ods = buildOdsBytes(reloaded, [view.sheets[0].name]);
    reloaded.destroy();

    const contentXml = readZipEntry(ods, 'content.xml');
    assertWellFormedXml(contentXml);
    expect(contentXml).not.toContain('</table:table-cell>>');
    expect(contentXml).not.toContain('/>>');

    const reimported = parseWorkbookFile(toBuffer(ods), 'qa-batch.ods');
    const sheet = reimported.sheets[0];
    expect(sheet.styles?.['1:3']).toEqual({ fillColor: '112233' });
    expect(sheet.styles?.['1:5']).toEqual({ fillColor: 'FFEEAA', bold: true });
    expect(sheet.styles?.['200:0']).toEqual({ fillColor: 'DDEBF7' });
    expect(sheet.rowHeights?.[200]).toBe(46);
    expect(sheet.colWidths?.[30]).toBe(222);
    expect(sheet.merges).toContainEqual({ minRow: 199, maxRow: 200, minCol: 0, maxCol: 1 });
    expect(sheet.validations).toHaveLength(3);
    expect(sheet.validations?.[0]).toMatchObject({ minRow: 1, maxRow: 2, minCol: 0, errorStyle: 'stop' });
    expect(sheet.validations?.[1]).toMatchObject({ minRow: 5, maxRow: 10, minCol: 1, errorStyle: 'info' });
    expect(sheet.validations?.[2]).toMatchObject({ minRow: 1, maxRow: 9999, minCol: 2, errorStyle: 'stop' });

    const finalEngine = new WorkbookEngine('en');
    finalEngine.loadWorkbook(reimported.sheets);
    expect(finalEngine.isFormulaCell(0, 1, 1)).toBe(false);
    expect(finalEngine.isFormulaCell(0, 2, 1)).toBe(false);
    expect(finalEngine.isFormulaCell(0, 3, 1)).toBe(true);
    expect(finalEngine.getEvaluatedValue(0, 3, 1)).toBe(15);
    finalEngine.destroy();
  });
});
