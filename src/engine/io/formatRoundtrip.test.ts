import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, buildXlsxBytes } from './export';
import { currencyCodeFromExcelFormat } from './formats';
import { parseWorkbookBuffer } from './workbookImport';
import { readZipEntry, toBuffer } from './testFixtures';

const cell = (row: number, col: number) => ({ start: { row, col }, end: { row, col } });

/** A sheet with one cell that wears the given format and holds the given text. */
function sheetWith(
  numFmt: 'currency' | 'time',
  input: string,
  locale: 'de' | 'en' = 'en'
): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.setLocale(locale);
  engine.initEmpty('Sheet1');
  engine.updateRangeStyle(0, cell(0, 0), { numFmt });
  engine.setCellInput(0, 0, 0, input);
  return engine;
}

describe('the time format', () => {
  it('holds the part of a day a time names, and shows it the way the locale writes it', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Times');
    engine.updateRangeStyle(0, cell(0, 0), { numFmt: 'time' });
    engine.setCellInput(0, 0, 0, '14:30');
    // A quarter past two in the afternoon is 14.5 hours of the day.
    expect(engine.getEvaluatedValue(0, 0, 0)).toBeCloseTo(14.5 / 24, 10);
    engine.destroy();
  });

  it('shows the time of the day in the language of the interface', () => {
    const german = sheetWith('time', '14:30', 'de');
    expect(german.cellDisplay(0, 0, 0)).toBe('14:30');
    german.destroy();

    const english = sheetWith('time', '14:30', 'en');
    expect(english.cellDisplay(0, 0, 0)).toBe('2:30 PM');
    english.destroy();
  });

  it('travels through an .xlsx', () => {
    const engine = sheetWith('time', '14:30');
    const bytes = buildXlsxBytes(engine, ['Times']);
    const styles = readZipEntry(bytes, 'xl/styles.xml');
    expect(styles).toContain('formatCode="hh:mm:ss"');

    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'times.xlsx');
    const fromFile = new WorkbookEngine();
    const sheets = fromFile.loadSheets(parsed);
    expect(sheets[0].styles['0:0']?.numFmt).toBe('time');
    expect(fromFile.getEvaluatedValue(0, 0, 0)).toBeCloseTo(14.5 / 24, 10);
    engine.destroy();
    fromFile.destroy();
  });

  it('travels through an .ods', () => {
    const engine = sheetWith('time', '14:30');
    const bytes = buildOdsBytes(engine, ['Times']);
    const content = readZipEntry(bytes, 'content.xml');
    expect(content).toContain('<number:time-style');
    expect(content).toContain('office:time-value="PT14H30M00S"');

    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'times.ods');
    const fromFile = new WorkbookEngine();
    const sheets = fromFile.loadSheets(parsed);
    expect(sheets[0].styles['0:0']?.numFmt).toBe('time');
    expect(fromFile.getEvaluatedValue(0, 0, 0)).toBeCloseTo(14.5 / 24, 10);
    engine.destroy();
    fromFile.destroy();
  });
});

describe('the currency in a file', () => {
  it('names the money of the language of the interface', () => {
    const german = sheetWith('currency', '1234.5', 'de');
    const germanStyles = readZipEntry(buildXlsxBytes(german, ['Amounts']), 'xl/styles.xml');
    expect(germanStyles).toContain('€');
    expect(germanStyles).not.toContain('formatCode="$#,##0.00"');
    german.destroy();

    const english = sheetWith('currency', '1234.5', 'en');
    const englishStyles = readZipEntry(buildXlsxBytes(english, ['Amounts']), 'xl/styles.xml');
    expect(englishStyles).toContain('formatCode="$#,##0.00"');
    english.destroy();
  });

  it('names the money in an .ods as well', () => {
    const german = sheetWith('currency', '1234.5', 'de');
    const content = readZipEntry(buildOdsBytes(german, ['Amounts']), 'content.xml');
    expect(content).toContain('<number:currency-symbol>€</number:currency-symbol>');
    expect(content).toContain('office:currency="EUR"');
    german.destroy();
  });

  it('comes back as a currency, not as a plain number', () => {
    const german = sheetWith('currency', '1234.5', 'de');
    const bytes = buildXlsxBytes(german, ['Amounts']);
    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'amounts.xlsx');
    const fromFile = new WorkbookEngine();
    const sheets = fromFile.loadSheets(parsed);
    expect(sheets[0].styles['0:0']?.numFmt).toBe('currency');
    expect(fromFile.getEvaluatedValue(0, 0, 0)).toBe(1234.5);
    german.destroy();
    fromFile.destroy();
  });
});

describe('the currency code of a foreign file', () => {
  /** A German sheet whose first cell wears yen, as a Japanese file would bring it. */
  function yenCell(): WorkbookEngine {
    const engine = new WorkbookEngine();
    engine.setLocale('de');
    engine.initEmpty('Amounts');
    engine.updateRangeStyle(0, cell(0, 0), { numFmt: 'currency', currencyCode: 'JPY' });
    engine.setCellInput(0, 0, 0, '1234.5');
    return engine;
  }

  it('parses the code out of the bracket of an Excel format', () => {
    expect(currencyCodeFromExcelFormat('[$¥-411]#,##0')).toBe('JPY');
    expect(currencyCodeFromExcelFormat('[$CA$-1009]#,##0.00')).toBe('CAD');
    // The tag may name a language instead of a region number.
    expect(currencyCodeFromExcelFormat('[$€-de-DE]#,##0.00')).toBe('EUR');
    expect(currencyCodeFromExcelFormat('"EUR" #,##0.00')).toBe('EUR');
    // A quoted word the catalog does not know is not a money, and a plain format names none.
    expect(currencyCodeFromExcelFormat('"XYZ" #,##0.00')).toBeUndefined();
    expect(currencyCodeFromExcelFormat('0.00')).toBeUndefined();
    expect(currencyCodeFromExcelFormat(undefined)).toBeUndefined();
  });

  it('writes the yen as its own format and brings it back through an .xlsx', () => {
    const engine = yenCell();
    const bytes = buildXlsxBytes(engine, ['Amounts']);
    expect(readZipEntry(bytes, 'xl/styles.xml')).toContain('formatCode="[$¥-411]#,##0.00"');

    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'amounts.xlsx');
    const fromFile = new WorkbookEngine();
    const sheets = fromFile.loadSheets(parsed);
    expect(sheets[0].styles['0:0']?.numFmt).toBe('currency');
    expect(sheets[0].styles['0:0']?.currencyCode).toBe('JPY');
    // The display keeps the decimals of the money the file names.
    expect(fromFile.cellDisplay(0, 0, 0)).toBe('¥1,235');
    engine.destroy();
    fromFile.destroy();
  });

  it('writes the yen as its own style and brings it back through an .ods', () => {
    const engine = yenCell();
    const bytes = buildOdsBytes(engine, ['Amounts']);
    const content = readZipEntry(bytes, 'content.xml');
    expect(content).toContain('office:currency="JPY"');
    expect(content).toContain('<number:currency-symbol>¥</number:currency-symbol>');

    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'amounts.ods');
    const fromFile = new WorkbookEngine();
    const sheets = fromFile.loadSheets(parsed);
    expect(sheets[0].styles['0:0']?.numFmt).toBe('currency');
    expect(sheets[0].styles['0:0']?.currencyCode).toBe('JPY');
    expect(fromFile.cellDisplay(0, 0, 0)).toBe('¥1,235');
    engine.destroy();
    fromFile.destroy();
  });

  it('keeps the moneys of two cells apart', () => {
    const engine = new WorkbookEngine();
    engine.setLocale('de');
    engine.initEmpty('Amounts');
    engine.updateRangeStyle(0, cell(0, 0), { numFmt: 'currency', currencyCode: 'JPY' });
    engine.updateRangeStyle(0, cell(1, 0), { numFmt: 'currency', currencyCode: 'GBP' });
    engine.setCellInput(0, 0, 0, '1234.5');
    engine.setCellInput(0, 1, 0, '99.5');
    const bytes = buildXlsxBytes(engine, ['Amounts']);
    const styles = readZipEntry(bytes, 'xl/styles.xml');
    expect(styles).toContain('[$¥-411]#,##0.00');
    expect(styles).toContain('[$£-809]#,##0.00');

    const parsed = parseWorkbookBuffer(toBuffer(bytes), 'amounts.xlsx');
    const fromFile = new WorkbookEngine();
    const sheets = fromFile.loadSheets(parsed);
    expect(sheets[0].styles['0:0']?.currencyCode).toBe('JPY');
    expect(sheets[0].styles['1:0']?.currencyCode).toBe('GBP');
    engine.destroy();
    fromFile.destroy();
  });
});
