import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { parseWorkbookBuffer } from './index';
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
});
