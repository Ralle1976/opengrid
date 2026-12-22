import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { snapshotOfWorkbook, restoreSnapshot, ORIGIN } from '../hooks/sessionRestore';
import { autoFitColumnWidth } from './colAutoFit';
import { MAX_COL_WIDTH, MIN_COL_WIDTH, DEFAULT_COL_WIDTH } from './gridDefaults';
import { buildXlsxBytes } from './io/export';
import { parseWorkbookBuffer } from './io/workbookImport';
import { patchZipEntry, readZipEntry, toBuffer, workbookBytes } from './io/testFixtures';
import { WorkbookEngine } from './workbookEngine';

const cursor = { activeSheetIndex: 0, activeCell: ORIGIN, selection: { start: ORIGIN, end: ORIGIN } };

/** A one-sheet workbook with a header row, so a frozen row has something to hold on to. */
function ledgerEngine(): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.loadSheets([
    {
      name: 'Ledger',
      data: [
        ['Item', 'Amount'],
        ['Rent', 1200],
        ['Power', 80],
      ],
    },
  ]);
  return engine;
}

describe('freeze panes in the engine', () => {
  it('starts every sheet unfrozen', () => {
    const engine = ledgerEngine();
    expect(engine.getSheets()[0]).toMatchObject({ frozenRows: 0, frozenCols: 0 });
    engine.destroy();
  });

  it('pins the rows and columns it is given', () => {
    const engine = ledgerEngine();
    const sheets = engine.setFreezePanes(0, 1, 2);
    expect(sheets[0]).toMatchObject({ frozenRows: 1, frozenCols: 2 });
    engine.destroy();
  });

  it('cuts a band that would cover the whole sheet down to size', () => {
    const engine = ledgerEngine();
    const sheet = engine.getSheets()[0];
    const frozen = engine.setFreezePanes(0, 10_000, 10_000)[0];
    expect(frozen.frozenRows).toBe(sheet.rows - 1);
    expect(frozen.frozenCols).toBe(sheet.cols - 1);
    engine.destroy();
  });

  it('unfreezes again', () => {
    const engine = ledgerEngine();
    engine.setFreezePanes(0, 2, 2);
    expect(engine.setFreezePanes(0, 0, 0)[0]).toMatchObject({ frozenRows: 0, frozenCols: 0 });
    engine.destroy();
  });

  it('ignores a sheet that does not exist', () => {
    const engine = ledgerEngine();
    expect(() => engine.setFreezePanes(7, 1, 1)).not.toThrow();
    engine.destroy();
  });

  it('leaves the cell values alone', () => {
    const engine = ledgerEngine();
    engine.setFreezePanes(0, 1, 1);
    expect(engine.getRawInput(0, 1, 1)).toBe('1200');
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe(1200);
    engine.destroy();
  });
});

describe('freeze panes survive a saved session', () => {
  it('round-trips the band through a snapshot', () => {
    const engine = ledgerEngine();
    engine.setFreezePanes(0, 1, 2);
    const snapshot = snapshotOfWorkbook(engine, cursor);

    const reopened = new WorkbookEngine();
    const sheets = restoreSnapshot(reopened, snapshot).sheets;
    expect(sheets[0]).toMatchObject({ frozenRows: 1, frozenCols: 2 });
    engine.destroy();
    reopened.destroy();
  });

  it('opens a session saved before freezing existed as unfrozen', () => {
    const engine = ledgerEngine();
    const snapshot = snapshotOfWorkbook(engine, cursor);
    for (const sheet of snapshot.sheets) {
      delete (sheet as { frozenRows?: number }).frozenRows;
      delete (sheet as { frozenCols?: number }).frozenCols;
    }

    const reopened = new WorkbookEngine();
    expect(restoreSnapshot(reopened, snapshot).sheets[0]).toMatchObject({
      frozenRows: 0,
      frozenCols: 0,
    });
    engine.destroy();
    reopened.destroy();
  });

  it('drops a band a tampered session claims is wider than the sheet', () => {
    const engine = ledgerEngine();
    const snapshot = snapshotOfWorkbook(engine, cursor);
    snapshot.sheets[0].frozenRows = 999_999;
    snapshot.sheets[0].frozenCols = -4;

    const reopened = new WorkbookEngine();
    const sheet = restoreSnapshot(reopened, snapshot).sheets[0];
    expect(sheet.frozenRows).toBe(sheet.rows - 1);
    expect(sheet.frozenCols).toBe(0);
    engine.destroy();
    reopened.destroy();
  });
});

describe('freeze panes in an exported workbook', () => {
  it('writes a frozen pane into the sheet view', () => {
    const engine = ledgerEngine();
    engine.setFreezePanes(0, 1, 0);
    const xml = readZipEntry(buildXlsxBytes(engine, ['Ledger']), 'xl/worksheets/sheet1.xml');
    expect(xml).toContain('state="frozen"');
    expect(xml).toContain('ySplit="1"');
    expect(xml).toContain('topLeftCell="A2"');
    engine.destroy();
  });

  it('leaves an unfrozen workbook without a pane', () => {
    const engine = ledgerEngine();
    const xml = readZipEntry(buildXlsxBytes(engine, ['Ledger']), 'xl/worksheets/sheet1.xml');
    expect(xml).not.toContain('state="frozen"');
    engine.destroy();
  });

  it('keeps every value when the pane is written', () => {
    const engine = ledgerEngine();
    engine.setFreezePanes(0, 1, 1);
    const bytes = buildXlsxBytes(engine, ['Ledger']);
    const book = XLSX.read(bytes, { type: 'array' });
    const sheet = book.Sheets.Ledger;
    expect(sheet.A1.v).toBe('Item');
    expect(sheet.B2.v).toBe(1200);
    expect(sheet.B3.v).toBe(80);
    engine.destroy();
  });

  it('writes the band of each sheet into its own sheet view', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([
      { name: 'One', data: [['a']] },
      { name: 'Two', data: [['b']] },
    ]);
    engine.setFreezePanes(0, 1, 0);
    engine.setFreezePanes(1, 0, 1);
    const bytes = buildXlsxBytes(engine, ['One', 'Two']);
    expect(readZipEntry(bytes, 'xl/worksheets/sheet1.xml')).toContain('ySplit="1"');
    expect(readZipEntry(bytes, 'xl/worksheets/sheet2.xml')).toContain('xSplit="1"');
    engine.destroy();
  });

  it('reads frozen rows and columns back out of an .xlsx pane (#30)', () => {
    const source = patchZipEntry(
      workbookBytes('xlsx', [
        ['Both', [['H1', 'H2'], [1, 2]]],
        ['RowsOnly', [['H1'], [1], [2]]],
        ['ColsOnly', [['A', 'B', 'C']]],
        ['SplitOnly', [['A', 'B']]],
      ]),
      'xl/worksheets/sheet1.xml',
      (xml) =>
        xml.replace(
          '<sheetView workbookViewId="0"/>',
          '<sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView>'
        )
    );
    const withAll = patchZipEntry(
      patchZipEntry(
        patchZipEntry(source, 'xl/worksheets/sheet2.xml', (xml) =>
          xml.replace(
            '<sheetView workbookViewId="0"/>',
            '<sheetView workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView>'
          )
        ),
        'xl/worksheets/sheet3.xml',
        (xml) =>
          xml.replace(
            '<sheetView workbookViewId="0"/>',
            '<sheetView workbookViewId="0"><pane xSplit="2" topLeftCell="C1" activePane="topRight" state="frozenSplit"/></sheetView>'
          )
      ),
      'xl/worksheets/sheet4.xml',
      (xml) =>
        xml.replace(
          '<sheetView workbookViewId="0"/>',
          '<sheetView workbookViewId="0"><pane xSplit="1" ySplit="1" state="split"/></sheetView>'
        )
    );

    const parsed = parseWorkbookBuffer(toBuffer(withAll), 'frozen.xlsx');
    expect(parsed[0]).toMatchObject({ frozenRows: 1, frozenCols: 1 });
    expect(parsed[1]).toMatchObject({ frozenRows: 2, frozenCols: 0 });
    expect(parsed[2]).toMatchObject({ frozenRows: 0, frozenCols: 2 });
    expect(parsed[3]).toMatchObject({ frozenRows: 0, frozenCols: 0 });

    const engine = new WorkbookEngine();
    const sheets = engine.loadSheets(parsed);
    const reexported = buildXlsxBytes(engine, sheets.map((s) => s.name));
    expect(readZipEntry(reexported, 'xl/worksheets/sheet1.xml')).toContain(
      '<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>'
    );
    expect(readZipEntry(reexported, 'xl/worksheets/sheet4.xml')).not.toContain('<pane');
    engine.destroy();
  });
});

describe('column widths', () => {
  it('clamps a dragged width to the range a column may take', () => {
    const engine = ledgerEngine();
    expect(engine.setColumnWidth(0, 0, 10)[0].colWidths[0]).toBe(MIN_COL_WIDTH);
    expect(engine.setColumnWidth(0, 0, 5000)[0].colWidths[0]).toBe(MAX_COL_WIDTH);
    engine.destroy();
  });

  it('falls back to the default width for a width that is not a number', () => {
    const engine = ledgerEngine();
    expect(engine.setColumnWidth(0, 0, Number.NaN)[0].colWidths[0]).toBe(DEFAULT_COL_WIDTH);
    engine.destroy();
  });

  it('reports what a column shows, formatted the way the grid draws it', () => {
    const engine = ledgerEngine();
    engine.updateRangeStyle(0, { start: { row: 1, col: 1 }, end: { row: 1, col: 1 } }, { numFmt: 'currency' });
    const samples = engine.columnTextSamples(0, 1);
    expect(samples[0].text).toBe('Amount');
    expect(samples[0].numeric).toBe(false);
    expect(samples[1].text).toBe('$1,200.00');
    expect(samples[1].numeric).toBe(true);
    engine.destroy();
  });

  it('reads no further than the data reaches', () => {
    const engine = ledgerEngine();
    expect(engine.columnTextSamples(0, 0)).toHaveLength(3);
    expect(engine.columnTextSamples(0, 15)).toEqual([]);
    engine.destroy();
  });

  it('fits a column to the widest thing it shows', () => {
    const engine = ledgerEngine();
    engine.setCellInput(0, 3, 0, 'A description that the default column would clip');
    const samples = engine.columnTextSamples(0, 0);
    const fitted = autoFitColumnWidth(samples, 'A');
    expect(fitted).toBeGreaterThan(DEFAULT_COL_WIDTH);
    expect(fitted).toBeLessThanOrEqual(MAX_COL_WIDTH);
    engine.destroy();
  });
});
