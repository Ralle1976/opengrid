import { describe, expect, it } from 'vitest';
import {
  colIndexToLabel,
  formatCellRef,
  formatEvaluatedValue,
  formatRangeRef,
} from './address';
import { buildCsvString, buildOdsBytes, buildXlsxBytes, normalizeImportedFormula, parseWorkbookBuffer } from './io';
import { findCells, replaceAllInSheet } from './findReplace';
import { computeSelectionStats, extractSelectionSeries } from './selectionStats';
import { WorkbookEngine } from './workbookEngine';

describe('address utilities', () => {
  it('converts column indices to spreadsheet labels', () => {
    expect(colIndexToLabel(0)).toBe('A');
    expect(colIndexToLabel(25)).toBe('Z');
    expect(colIndexToLabel(26)).toBe('AA');
    expect(formatCellRef(0, 0)).toBe('A1');
    expect(formatRangeRef({ start: { row: 2, col: 1 }, end: { row: 0, col: 0 } })).toBe('A1:B3');
  });

  it('formats numbers, currency, percent, and formula errors', () => {
    expect(formatEvaluatedValue(1234.5, 'currency')).toEqual({
      display: '$1,234.50',
      isError: false,
      isNumeric: true,
    });
    expect(formatEvaluatedValue(0.425, 'percent')).toEqual({
      display: '42.5%',
      isError: false,
      isNumeric: true,
    });
    expect(formatEvaluatedValue({ value: '#DIV/0!' }, 'general')).toEqual({
      display: '#DIV/0!',
      isError: true,
      isNumeric: false,
    });
  });
});

describe('WorkbookEngine (HyperFormula)', () => {
  it('AT-01/AT-02: evaluates formulas and recalculates on dependency change', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Ledger');
    engine.setCellInput(0, 0, 0, '10');
    engine.setCellInput(0, 1, 0, '20');
    engine.setCellInput(0, 2, 0, '30');
    engine.setCellInput(0, 3, 0, '=SUM(A1:A3)');

    expect(engine.getEvaluatedValue(0, 3, 0)).toBe(60);

    engine.setCellInput(0, 0, 0, '25');
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe(75);
    engine.destroy();
  });

  it('AT-03: supports cross-sheet formula references', () => {
    const engine = new WorkbookEngine();
    engine.loadSampleLedger();
    // Summary!B3 = 'Operating Ledger'!B8 = 17150
    expect(engine.getEvaluatedValue(1, 2, 1)).toBe(17150);
    // Update Operating Ledger B3 from 4200 to 5200 -> +1000
    engine.setCellInput(0, 2, 1, '5200');
    expect(engine.getEvaluatedValue(1, 2, 1)).toBe(18150);
    engine.destroy();
  });

  it('AT-04: propagates #DIV/0! cleanly without throwing', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, '=1/0');
    const formatted = formatEvaluatedValue(engine.getEvaluatedValue(0, 0, 0));
    expect(formatted.isError).toBe(true);
    expect(formatted.display).toBe('#DIV/0!');
    engine.destroy();
  });

  it('computes selection statistics (count, sum, avg, min, max)', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Stats');
    engine.setCellInput(0, 0, 0, '10');
    engine.setCellInput(0, 1, 0, '20');
    engine.setCellInput(0, 2, 0, 'Label');
    engine.setCellInput(0, 3, 0, '30');

    const stats = computeSelectionStats(engine, 0, {
      start: { row: 0, col: 0 },
      end: { row: 3, col: 0 },
    });

    expect(stats.count).toBe(4);
    expect(stats.numericCount).toBe(3);
    expect(stats.sum).toBe(60);
    expect(stats.avg).toBe(20);
    expect(stats.min).toBe(10);
    expect(stats.max).toBe(30);
    engine.destroy();
  });
});

describe('Workbook I/O (XLSX & CSV)', () => {
  it('AT-05/AT-06: round-trips multi-sheet XLSX and CSV data', () => {
    const engine = new WorkbookEngine();
    const sheets = engine.loadSampleLedger();

    const csv = buildCsvString(engine, 0);
    expect(csv).toContain('Infrastructure & Hosting');
    expect(csv).toContain('$17,150.00');

    const xlsxBytes = buildXlsxBytes(
      engine,
      sheets.map((s) => s.name)
    );
    const buffer = new Uint8Array(xlsxBytes).buffer;
    const parsed = parseWorkbookBuffer(buffer, 'ledger.xlsx');

    expect(parsed.length).toBe(2);
    expect(parsed[0].name).toBe('Operating Ledger');
    expect(parsed[1].name).toBe('Summary');

    const rehydrated = new WorkbookEngine();
    const rehydratedSheets = rehydrated.loadSheets(parsed);
    expect(rehydrated.getEvaluatedValue(0, 7, 1)).toBe(17150);
    expect(rehydrated.getEvaluatedValue(1, 2, 1)).toBe(17150);
    expect(rehydrated.getRawInput(0, 7, 1)).toBe('=SUM(B3:B7)');
    expect(rehydrated.getRawInput(1, 2, 1)).toBe("='Operating Ledger'!B8");

    // Formatting & column width preservation across XLSX roundtrip
    expect(rehydratedSheets[0].styles['2:1']?.numFmt).toBe('currency');
    expect(rehydratedSheets[0].styles['2:4']?.numFmt).toBe('percent');
    expect(rehydratedSheets[0].colWidths[0]).toBeGreaterThanOrEqual(200);

    // CSV roundtrip preserves evaluated values and special characters
    const csvBuffer = new TextEncoder().encode(csv).buffer;
    const parsedCsv = parseWorkbookBuffer(csvBuffer, 'ledger.csv');
    expect(parsedCsv[0].data[2][0]).toBe('Infrastructure & Hosting');
    expect(parsedCsv[0].data[7][1]).toBe(17150);

    engine.destroy();
    rehydrated.destroy();
  });

  it('preserves number formatting (currency, percent, number) on custom XLSX roundtrip', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Metrics');
    engine.setCellInput(0, 0, 0, '1250.5');
    engine.setCellInput(0, 0, 1, '0.185');
    engine.setCellInput(0, 0, 2, '4200');
    engine.setCellInput(0, 0, 3, '=A1*2');
    engine.updateRangeStyle(0, { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } }, { numFmt: 'currency' });
    engine.updateRangeStyle(0, { start: { row: 0, col: 1 }, end: { row: 0, col: 1 } }, { numFmt: 'percent' });
    engine.updateRangeStyle(0, { start: { row: 0, col: 2 }, end: { row: 0, col: 2 } }, { numFmt: 'number' });
    engine.updateRangeStyle(0, { start: { row: 0, col: 3 }, end: { row: 0, col: 3 } }, { numFmt: 'currency' });
    engine.setColumnWidth(0, 0, 180);

    const bytes = buildXlsxBytes(engine, ['Metrics']);
    const parsed = parseWorkbookBuffer(new Uint8Array(bytes).buffer, 'metrics.xlsx');
    const rehydrated = new WorkbookEngine();
    const sheets = rehydrated.loadSheets(parsed);

    expect(rehydrated.getRawInput(0, 0, 3)).toBe('=A1*2');
    expect(rehydrated.getEvaluatedValue(0, 0, 3)).toBe(2501);
    expect(sheets[0].styles['0:0']?.numFmt).toBe('currency');
    expect(sheets[0].styles['0:1']?.numFmt).toBe('percent');
    expect(sheets[0].styles['0:2']?.numFmt).toBe('number');
    expect(sheets[0].styles['0:3']?.numFmt).toBe('currency');
    expect(sheets[0].colWidths[0]).toBeGreaterThanOrEqual(170);

    engine.destroy();
    rehydrated.destroy();
  });

  it('normalizes ODF formula syntax (of:=, oooc:=, bracket refs, semicolon args)', () => {
    expect(normalizeImportedFormula('of:=SUM([.B3:.B7])')).toBe('=SUM(B3:B7)');
    expect(normalizeImportedFormula('oooc:=IF([.C3]<=[.B3];"On;Budget";"Over")')).toBe(
      '=IF(C3<=B3,"On;Budget","Over")'
    );
    expect(normalizeImportedFormula("of:=['Operating Ledger'.B8]")).toBe("='Operating Ledger'!B8");
    expect(normalizeImportedFormula('=SUM(A1:A3)')).toBe('=SUM(A1:A3)');
  });

  it('round-trips multi-sheet ODS (OpenOffice/LibreOffice) with formulas, formats, column widths, and UTF-8', () => {
    const engine = new WorkbookEngine();
    const sheets = engine.loadSampleLedger();
    engine.setCellInput(0, 0, 0, 'Q4 Operating Ledger — München €');
    engine.updateRangeStyle(0, { start: { row: 2, col: 5 }, end: { row: 2, col: 5 } }, { numFmt: 'number' });

    const odsBytes = buildOdsBytes(
      engine,
      sheets.map((s) => s.name)
    );
    const parsed = parseWorkbookBuffer(new Uint8Array(odsBytes).buffer, 'ledger.ods');

    expect(parsed.length).toBe(2);
    expect(parsed[0].name).toBe('Operating Ledger');
    expect(parsed[1].name).toBe('Summary');

    const rehydrated = new WorkbookEngine();
    const rehydratedSheets = rehydrated.loadSheets(parsed);

    expect(rehydrated.getEvaluatedValue(0, 0, 0)).toBe('Q4 Operating Ledger — München €');
    expect(rehydrated.getEvaluatedValue(0, 7, 1)).toBe(17150);
    expect(rehydrated.getEvaluatedValue(1, 2, 1)).toBe(17150);
    expect(rehydrated.getRawInput(0, 7, 1)).toBe('=SUM(B3:B7)');
    expect(rehydrated.getRawInput(1, 2, 1)).toBe("='Operating Ledger'!B8");

    expect(rehydratedSheets[0].styles['2:1']?.numFmt).toBe('currency');
    expect(rehydratedSheets[0].styles['2:4']?.numFmt).toBe('percent');
    expect(rehydratedSheets[0].styles['2:5']?.numFmt).toBe('number');
    expect(rehydratedSheets[0].styles['1:0']?.bold).toBe(true);
    expect(rehydratedSheets[0].styles['9:0']?.italic).toBe(true);
    expect(rehydratedSheets[0].colWidths[0]).toBeGreaterThanOrEqual(200);
    expect(rehydratedSheets[1].colWidths[2]).toBeGreaterThanOrEqual(230);

    engine.destroy();
    rehydrated.destroy();
  });

  it('round-trips custom ODS, XLSX, and CSV with UTF-8, SUM formulas, number formats, and column widths', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Übersicht');
    engine.setCellInput(0, 0, 0, 'Position (€)');
    engine.setCellInput(0, 0, 1, 'Betrag');
    engine.setCellInput(0, 0, 2, 'Quote');
    engine.setCellInput(0, 0, 3, 'Menge');
    engine.setCellInput(0, 1, 0, 'Büro & Café');
    engine.setCellInput(0, 1, 1, '1250.5');
    engine.setCellInput(0, 1, 2, '0.185');
    engine.setCellInput(0, 1, 3, '4200');
    engine.setCellInput(0, 2, 0, 'Summe');
    engine.setCellInput(0, 2, 1, '=SUM(B2:B2)');

    engine.updateRangeStyle(0, { start: { row: 1, col: 1 }, end: { row: 1, col: 1 } }, { numFmt: 'currency' });
    engine.updateRangeStyle(0, { start: { row: 1, col: 2 }, end: { row: 1, col: 2 } }, { numFmt: 'percent' });
    engine.updateRangeStyle(0, { start: { row: 1, col: 3 }, end: { row: 1, col: 3 } }, { numFmt: 'number' });
    engine.updateRangeStyle(0, { start: { row: 2, col: 1 }, end: { row: 2, col: 1 } }, { numFmt: 'currency', bold: true });
    engine.setColumnWidth(0, 0, 192);
    engine.setColumnWidth(0, 1, 144);

    // ODS roundtrip
    const odsBytes = buildOdsBytes(engine, ['Übersicht']);
    const parsedOds = parseWorkbookBuffer(new Uint8Array(odsBytes).buffer, 'custom.ods');
    const fromOds = new WorkbookEngine();
    const odsSheets = fromOds.loadSheets(parsedOds);
    expect(fromOds.getEvaluatedValue(0, 1, 0)).toBe('Büro & Café');
    expect(fromOds.getRawInput(0, 2, 1)).toBe('=SUM(B2:B2)');
    expect(fromOds.getEvaluatedValue(0, 2, 1)).toBe(1250.5);
    expect(odsSheets[0].styles['1:1']?.numFmt).toBe('currency');
    expect(odsSheets[0].styles['1:2']?.numFmt).toBe('percent');
    expect(odsSheets[0].styles['1:3']?.numFmt).toBe('number');
    expect(odsSheets[0].styles['2:1']?.bold).toBe(true);
    expect(odsSheets[0].colWidths[0]).toBeGreaterThanOrEqual(185);
    expect(odsSheets[0].colWidths[1]).toBeGreaterThanOrEqual(140);

    // XLSX roundtrip
    const xlsxBytes = buildXlsxBytes(engine, ['Übersicht']);
    const parsedXlsx = parseWorkbookBuffer(new Uint8Array(xlsxBytes).buffer, 'custom.xlsx');
    const fromXlsx = new WorkbookEngine();
    const xlsxSheets = fromXlsx.loadSheets(parsedXlsx);
    expect(fromXlsx.getEvaluatedValue(0, 1, 0)).toBe('Büro & Café');
    expect(fromXlsx.getRawInput(0, 2, 1)).toBe('=SUM(B2:B2)');
    expect(xlsxSheets[0].styles['1:1']?.numFmt).toBe('currency');
    expect(xlsxSheets[0].styles['1:2']?.numFmt).toBe('percent');
    expect(xlsxSheets[0].styles['1:3']?.numFmt).toBe('number');

    // CSV roundtrip
    const csv = buildCsvString(engine, 0);
    const parsedCsv = parseWorkbookBuffer(new TextEncoder().encode(csv).buffer, 'custom.csv');
    expect(parsedCsv[0].data[1][0]).toBe('Büro & Café');
    expect(parsedCsv[0].data[2][1]).toBe(1250.5);

    engine.destroy();
    fromOds.destroy();
    fromXlsx.destroy();
  });

  it('extracts selection series with row labels and supports find/replace with atomic undo', () => {
    const engine = new WorkbookEngine();
    engine.loadSampleLedger();

    const series = extractSelectionSeries(engine, 0, {
      start: { row: 2, col: 1 },
      end: { row: 6, col: 1 },
    });
    expect(series.length).toBe(5);
    expect(series[0]).toEqual({
      label: 'Infrastructure & Hosting',
      value: 4200,
      address: 'B3',
    });
    expect(series[4].value).toBe(1400);

    const matches = findCells(engine, 0, 'Audits', false);
    expect(matches).toEqual([{ row: 5, col: 0 }]);
    expect(findCells(engine, 0, 'audits', true)).toEqual([]);

    const replaced = replaceAllInSheet(engine, 0, 'On Budget', 'Within Plan', true);
    expect(replaced).toBe(5);
    expect(engine.getRawInput(0, 2, 5)).toContain('Within Plan');

    engine.undo();
    expect(engine.getRawInput(0, 2, 5)).toContain('On Budget');

    engine.destroy();
  });

  it('preserves 15 significant digits in cell values, displays, and exports (#28)', () => {
    const engine = new WorkbookEngine('en');
    engine.initEmpty('Precision');
    try {
      const inputs = [
        '123456789012',
        '99999999999.9',
        '1.2345678901234',
        '4.999999999999',
        '123456789012345',
      ];
      inputs.forEach((raw, row) => engine.setCellInput(0, row, 0, raw));
      engine.setCellInput(0, 5, 0, '=0.1+0.2');

      expect(engine.getEvaluatedValue(0, 0, 0)).toBe(123456789012);
      expect(engine.getEvaluatedValue(0, 1, 0)).toBe(99999999999.9);
      expect(engine.getEvaluatedValue(0, 2, 0)).toBe(1.2345678901234);
      expect(engine.getEvaluatedValue(0, 3, 0)).toBe(4.999999999999);
      expect(engine.getEvaluatedValue(0, 4, 0)).toBe(123456789012345);
      expect(engine.getEvaluatedValue(0, 5, 0)).toBe(0.3);

      expect(engine.cellDisplay(0, 0, 0)).toBe('123456789012');
      expect(engine.cellDisplay(0, 1, 0)).toBe('99999999999.9');
      expect(engine.cellDisplay(0, 2, 0)).toBe('1.2345678901234');
      expect(engine.cellDisplay(0, 3, 0)).toBe('4.999999999999');
      expect(engine.cellDisplay(0, 4, 0)).toBe('123456789012345');

      const csv = buildCsvString(engine, 0);
      expect(csv).toContain('123456789012\n');
      expect(csv).toContain('1.2345678901234\n');

      const parsedXlsx = parseWorkbookBuffer(
        new Uint8Array(buildXlsxBytes(engine, ['Precision'])).buffer,
        'precision.xlsx'
      );
      const reloaded = new WorkbookEngine('en');
      reloaded.loadSheets(parsedXlsx);
      expect(reloaded.getEvaluatedValue(0, 0, 0)).toBe(123456789012);
      expect(reloaded.getEvaluatedValue(0, 2, 0)).toBe(1.2345678901234);
      expect(reloaded.getEvaluatedValue(0, 4, 0)).toBe(123456789012345);
      reloaded.destroy();
    } finally {
      engine.destroy();
    }
  });
});
