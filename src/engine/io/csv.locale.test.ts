import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { buildCsvString, parseWorkbookBuffer } from './index';
import { textBytes, toBuffer } from './testFixtures';

// A text file says what language its numbers are written in; the language of the workbench does not
// change what the file means, so every file is read in both.
describe('numbers of a text file beside percentages (#72)', () => {
  const importBoth = (csv: string, filename: string) => {
    const parsed = parseWorkbookBuffer(toBuffer(textBytes(csv)), filename);
    return (['en', 'de'] as const).map((locale) => {
      const engine = new WorkbookEngine(locale);
      engine.loadSheets(parsed);
      return engine;
    });
  };

  it('reads German thousands beside a percentage without a decimal separator, in every language of the workbench', () => {
    // `19%` is written alike in English and German and decides nothing; the dates make the file German.
    const engines = importBoth('Datum;Betrag;Steuer\n01.05.2026;10.000;19%\n01.06.2026;1.234.567;7%\n', 'german_vat.csv');

    for (const engine of engines) {
      expect(engine.getEvaluatedValue(0, 1, 1)).toBe(10000);
      expect(engine.getEvaluatedValue(0, 2, 1)).toBe(1234567);
      expect(engine.getEvaluatedValue(0, 1, 2)).toBeCloseTo(0.19, 10);
      expect(engine.getEvaluatedValue(0, 2, 2)).toBeCloseTo(0.07, 10);
      engine.destroy();
    }
  });

  it('keeps 10.000 as ten where nothing but such a percentage stands beside it', () => {
    const engines = importBoth('Item,Price,Rate\nBread,10.000,19%\n', 'price_neutral.csv');

    for (const engine of engines) {
      expect(engine.getEvaluatedValue(0, 1, 1)).toBe(10);
      expect(engine.getEvaluatedValue(0, 1, 2)).toBeCloseTo(0.19, 10);
      engine.destroy();
    }
  });

  it('lets a comma that may close a group of three decide nothing in a percentage, as in a number', () => {
    // An English file: `1,234%` is a thousand two hundred and thirty-four percent, and `10.000` is ten.
    for (const engine of importBoth('Rate,Growth\n"1,234%",10.000\n', 'growth_en.csv')) {
      expect(engine.getEvaluatedValue(0, 1, 0)).toBeCloseTo(12.34, 6);
      expect(engine.getEvaluatedValue(0, 1, 1)).toBe(10);
      engine.destroy();
    }

    // A German file: the date settles it, and `1,234%` is a little more than one percent.
    for (const engine of importBoth('Datum;Satz;Betrag\n01.05.2026;"1,234%";10.000\n', 'growth_de.csv')) {
      expect(engine.getEvaluatedValue(0, 1, 1)).toBeCloseTo(0.01234, 8);
      expect(engine.getSheets()[0].styles['1:1']?.numFmt).toBe('percent');
      expect(engine.getEvaluatedValue(0, 1, 2)).toBe(10000);
      engine.destroy();
    }
  });

  it('lets a dot that may close a group of three decide nothing in a percentage (#79)', () => {
    for (const engine of importBoth('Datum;Betrag;Steuer\n01.05.2026;10.000;1.234%\n', 'dot_group_de.csv')) {
      expect(engine.getEvaluatedValue(0, 1, 1)).toBe(10000);
      expect(engine.getEvaluatedValue(0, 1, 2)).toBeCloseTo(12.34, 8);
      expect(engine.getSheets()[0].styles['1:2']?.numFmt).toBe('percent');
      engine.destroy();
    }

    for (const engine of importBoth('Item,Price,Rate\nBread,10.000,1.234%\n', 'dot_group_en.csv')) {
      expect(engine.getEvaluatedValue(0, 1, 1)).toBe(10);
      expect(engine.getEvaluatedValue(0, 1, 2)).toBeCloseTo(0.01234, 8);
      expect(engine.getSheets()[0].styles['1:2']?.numFmt).toBe('percent');
      engine.destroy();
    }
  });

  it('keeps the percent format on every imported percentage (#81)', () => {
    for (const engine of importBoth('Datum;Betrag;Steuer\n01.05.2026;10.000;19%\n01.06.2026;1.234;19,5%\n', 'vat_fmt.csv')) {
      expect(engine.getEvaluatedValue(0, 1, 2)).toBeCloseTo(0.19, 10);
      expect(engine.getSheets()[0].styles['1:2']?.numFmt).toBe('percent');
      expect(engine.getEvaluatedValue(0, 2, 2)).toBeCloseTo(0.195, 10);
      expect(engine.getSheets()[0].styles['2:2']?.numFmt).toBe('percent');
      engine.destroy();
    }
  });

  it('keeps 0.875% and 1.125% consistently English beside a German date (#79)', () => {
    for (const engine of importBoth('01.05.2026;0.875%;1.125%\n', 'en_pct_3dec.csv')) {
      expect(engine.getEvaluatedValue(0, 0, 1)).toBeCloseTo(0.00875, 10);
      expect(engine.getEvaluatedValue(0, 0, 2)).toBeCloseTo(0.01125, 10);
      expect(engine.getSheets()[0].styles['0:1']?.numFmt).toBe('percent');
      expect(engine.getSheets()[0].styles['0:2']?.numFmt).toBe('percent');
      engine.destroy();
    }
  });

  it('does not tag text containing a percent sign as numFmt percent', () => {
    for (const engine of importBoth('Note\nRabatt 5%\n', 'text_pct.csv')) {
      expect(engine.getEvaluatedValue(0, 1, 0)).toBe('Rabatt 5%');
      expect(engine.getSheets()[0].styles['1:0']?.numFmt).toBeUndefined();
      engine.destroy();
    }
  });

  it('round-trips 19,5% and 1.2345% through display and CSV export without precision loss', () => {
    for (const engine of importBoth('Datum;Steuer\n01.05.2026;19,5%\n', 'roundtrip_de_pct.csv')) {
      const exported = buildCsvString(engine, 0);
      const reimported = new WorkbookEngine('en');
      reimported.loadSheets(parseWorkbookBuffer(toBuffer(textBytes(exported)), 'roundtrip_de_pct.csv'));
      expect(reimported.getEvaluatedValue(0, 1, 1)).toBeCloseTo(0.195, 10);
      expect(reimported.getSheets()[0].styles['1:1']?.numFmt).toBe('percent');
      reimported.destroy();
      engine.destroy();
    }

    const [enEngine, deEngine] = importBoth('Rate\n1.2345%\n', 'roundtrip_en_pct.csv');
    for (const [engine, expectedDisplay] of [
      [enEngine, '1.2345%'],
      [deEngine, '1,2345\u00a0%'],
    ] as const) {
      expect(engine.cellDisplay(0, 1, 0)).toBe(expectedDisplay);
      const exported = buildCsvString(engine, 0);
      const reimported = new WorkbookEngine('en');
      reimported.loadSheets(parseWorkbookBuffer(toBuffer(textBytes(exported)), 'roundtrip_en_pct.csv'));
      expect(reimported.getEvaluatedValue(0, 1, 0)).toBeCloseTo(0.012345, 10);
      expect(reimported.getSheets()[0].styles['1:0']?.numFmt).toBe('percent');
      reimported.destroy();
      engine.destroy();
    }
  });

  it('round-trips 01.05.2026;1,125% and 01.05.2026;19,25% across both DE and EN UI locales without a 1000x factor error', () => {
    const cases = [
      { csv: 'Datum;Steuer\n01.05.2026;1,125%\n', expected: 0.01125, filename: 'roundtrip_1125.csv' },
      { csv: 'Datum;Steuer\n01.05.2026;19,25%\n', expected: 0.1925, filename: 'roundtrip_1925.csv' },
    ] as const;

    for (const { csv, expected, filename } of cases) {
      for (const exportLocale of ['de', 'en'] as const) {
        const engine = new WorkbookEngine(exportLocale);
        engine.loadSheets(parseWorkbookBuffer(toBuffer(textBytes(csv)), filename));
        expect(engine.getEvaluatedValue(0, 1, 1)).toBeCloseTo(expected, 10);
        expect(engine.getSheets()[0].styles['1:1']?.numFmt).toBe('percent');

        const exported = buildCsvString(engine, 0);
        for (const reimportLocale of ['de', 'en'] as const) {
          const reimported = new WorkbookEngine(reimportLocale);
          reimported.loadSheets(parseWorkbookBuffer(toBuffer(textBytes(exported)), filename));
          expect(reimported.getEvaluatedValue(0, 1, 1)).toBeCloseTo(expected, 10);
          expect(reimported.getSheets()[0].styles['1:1']?.numFmt).toBe('percent');
          reimported.destroy();
        }
        engine.destroy();
      }
    }
  });
});
