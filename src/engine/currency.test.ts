import { describe, expect, it } from 'vitest';
import { CURRENCY_CODES, currencyCodeFromSymbol, currencyCodeFromTag } from './currency';
import { excelNumFmt } from './io/formats';
import { WorkbookEngine } from './workbookEngine';

/** A sheet whose first cell holds an amount of the given money. */
function moneyCell(locale: 'de' | 'en', code?: string): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.setLocale(locale);
  engine.initEmpty('Sheet1');
  engine.updateRangeStyle(0, { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } }, {
    numFmt: 'currency',
    currencyCode: code,
  });
  engine.setCellInput(0, 0, 0, '1234.5');
  return engine;
}

describe('the currencies the grid knows', () => {
  it('keeps a catalog of the moneys a foreign file may name', () => {
    expect(Object.keys(CURRENCY_CODES)).toHaveLength(15);
    for (const [code, spec] of Object.entries(CURRENCY_CODES)) {
      expect(code).toMatch(/^[A-Z]{3}$/);
      expect(spec.symbol).toBeTruthy();
      expect(spec.tag).toBeTruthy();
    }
    expect(CURRENCY_CODES.EUR).toEqual({ symbol: '€', tag: '407' });
    expect(CURRENCY_CODES.USD).toEqual({ symbol: '$', tag: '409' });
    expect(CURRENCY_CODES.JPY).toEqual({ symbol: '¥', tag: '411' });
    expect(CURRENCY_CODES.GBP).toEqual({ symbol: '£', tag: '809' });
  });

  it('reads the tag of a money from its own region or its own language', () => {
    expect(currencyCodeFromTag('411')).toBe('JPY');
    expect(currencyCodeFromTag('809')).toBe('GBP');
    expect(currencyCodeFromTag('1809')).toBe('EUR');
    // A tag that names a language falls back to the money that language writes.
    expect(currencyCodeFromTag('de-DE')).toBe('EUR');
    expect(currencyCodeFromTag('en-gb')).toBe('GBP');
    expect(currencyCodeFromTag('999')).toBeUndefined();
  });

  it('guesses the code from the symbol alone, and prefers the tag where symbols collide', () => {
    expect(currencyCodeFromSymbol('€')).toBe('EUR');
    expect(currencyCodeFromSymbol('$')).toBe('USD');
    // Two moneys share a symbol; the catalog order hands it to the yen.
    expect(currencyCodeFromSymbol('¥')).toBe('JPY');
    expect(currencyCodeFromSymbol('kr')).toBe('SEK');
    expect(currencyCodeFromSymbol('x')).toBeUndefined();
  });

  it('shows the money a foreign file names, not the money of the interface', () => {
    const german = moneyCell('de', 'JPY');
    // A yen is a whole number of coins: the format holds no decimals, as Excel writes it.
    // The de locale writes its money with a non-breaking space in front of the symbol.
    expect(german.cellDisplay(0, 0, 0)).toBe('1.235\u00a0¥');
    german.destroy();

    const british = moneyCell('de', 'GBP');
    expect(british.cellDisplay(0, 0, 0)).toBe('1.234,50\u00a0£');
    british.destroy();

    const english = moneyCell('en', 'JPY');
    expect(english.cellDisplay(0, 0, 0)).toBe('¥1,235');
    english.destroy();
  });

  it('shows the money of the interface where the code of the file is unknown', () => {
    const german = moneyCell('de', 'ABC');
    // An unknown code is no money; the digits stand next to the code itself.
    expect(german.cellDisplay(0, 0, 0)).toBe('1.234,50\u00a0ABC');
    german.destroy();
  });

  it('writes a stranger code quoted and falls back to the locale money on a code that is no code', () => {
    // A stranger the catalog does not know travels as a quoted literal.
    expect(excelNumFmt('currency', 'en', 'XYZ')).toBe('"XYZ" #,##0.00');
    // A code that is not three letters cannot tear the format code: the locale money stands in.
    expect(excelNumFmt('currency', 'en', 'A"B')).toBe('$#,##0.00');
    expect(excelNumFmt('currency', 'de', 'X]1')).toBe('[$€-407]#,##0.00');
  });

  it('starts the money over when a format is picked again on the toolbar', () => {
    const engine = moneyCell('de', 'JPY');
    expect(engine.getSheets()[0].styles['0:0']?.currencyCode).toBe('JPY');
    // The styles merge by spread: the re-pick must clear the code by hand, or the euro keeps wearing yen.
    engine.updateRangeStyle(0, { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } }, {
      numFmt: 'currency',
      currencyCode: undefined,
    });
    expect(engine.getSheets()[0].styles['0:0']?.currencyCode).toBeUndefined();
    engine.destroy();
  });
});
