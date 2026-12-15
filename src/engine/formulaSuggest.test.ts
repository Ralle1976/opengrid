import { describe, expect, it } from 'vitest';
import { argumentAtCaret, parameterHint, suggestFunctions, wordAtCaret } from './formulaSuggest';

describe('wordAtCaret', () => {
  it('returns the trailing identifier and where it begins', () => {
    // The completion replaces from the identifier's start, not from the caret.
    expect(wordAtCaret('=SUM', 4)).toEqual({ prefix: 'sum', start: 1 });
    expect(wordAtCaret('=SUMME(A1', 9)).toEqual({ prefix: 'a1', start: 7 });
  });

  it('reports nothing while the call already carries its parenthesis', () => {
    // A finished call needs no function completion; both caret sides of the
    // "(" must say so — the regex path and the lookahead path.
    expect(wordAtCaret('=SUMME(', 7)).toBeNull();
    expect(wordAtCaret('=SUMME(', 6)).toBeNull();
  });

  it('reports nothing outside a formula or at its start', () => {
    expect(wordAtCaret('plain text', 5)).toBeNull();
    expect(wordAtCaret('=SUM', 0)).toBeNull();
  });
});

describe('suggestFunctions', () => {
  it('suggests the canonical name in English', () => {
    const [first] = suggestFunctions('sum', 'en');
    expect(first?.displayName).toBe('SUM');
    expect(first?.canonical).toBe('SUM');
  });

  it('leads with the German spelling in German, including for a full name', () => {
    // "sum" matches SUMME by prefix: the locale's spelling must outrank the
    // canonical name even though both fit.
    expect(suggestFunctions('sum', 'de')[0]).toMatchObject({ displayName: 'SUMME', canonical: 'SUM' });
    expect(suggestFunctions('summe', 'de')[0]).toMatchObject({ displayName: 'SUMME', canonical: 'SUM' });
  });

  it('finds nothing when no function fits the prefix', () => {
    // A cell reference such as "a1" reaches the catalog too; it must come
    // back empty instead of offering a near-named function.
    expect(suggestFunctions('summe', 'en')).toEqual([]);
    expect(suggestFunctions('a1', 'en')).toEqual([]);
  });

  it('offers nothing that merely contains a cell reference', () => {
    // "c2" sits inside DEC2BIN. Typed at the end of =B2*C2 it is a reference, and the
    // Enter that commits the formula must not turn into the suggestion that was listed.
    for (const locale of ['en', 'de'] as const) {
      expect(suggestFunctions('c2', locale)).toEqual([]);
      expect(suggestFunctions('e5', locale)).toEqual([]);
    }
    // A function that begins with those letters still counts: LOG10 is typed as "log10" too.
    expect(suggestFunctions('log10', 'en')[0]).toMatchObject({ canonical: 'LOG10' });
    // Elsewhere the loose match stays: "sum" is part of SUMPRODUCT's German spelling.
    expect(suggestFunctions('produkt', 'de').some((item) => item.canonical === 'SUMPRODUCT')).toBe(true);
  });
});

describe('argumentAtCaret', () => {
  it('names the enclosing call and the argument the caret writes', () => {
    expect(argumentAtCaret('=SUM(A1', 7)).toEqual({ canonical: 'SUM', index: 0 });
    expect(argumentAtCaret('=SUM(A1,B1', 10)).toEqual({ canonical: 'SUM', index: 1 });
  });

  it('follows the innermost call when calls nest', () => {
    expect(argumentAtCaret('=IF(A1,SUM(B1,B2)', 17)).toEqual({ canonical: 'SUM', index: 1 });
    expect(argumentAtCaret('=IF(A1,SUM(B1,B2)', 6)).toEqual({ canonical: 'IF', index: 0 });
  });

  it('sees a German call name in its canonical form and counts semicolons', () => {
    expect(argumentAtCaret('=WENN(A1>0;1;2', 8, 'de')).toEqual({ canonical: 'IF', index: 0 });
    expect(argumentAtCaret('=WENN(A1>0;1;2', 11, 'de')).toEqual({ canonical: 'IF', index: 1 });
    expect(argumentAtCaret('=WENN(A1>0;1;2', 13, 'de')).toEqual({ canonical: 'IF', index: 2 });
    // Decimal commas in German numbers must not advance the argument index.
    expect(argumentAtCaret('=RUNDEN(1,25', 12, 'de')).toEqual({ canonical: 'ROUND', index: 0 });
    expect(argumentAtCaret('=RUNDEN(1,25;1', 14, 'de')).toEqual({ canonical: 'ROUND', index: 1 });
  });
});

describe('parameterHint', () => {
  it('shows the localized signature and description in German', () => {
    expect(parameterHint('=SUMME(A1', 9, 'de')).toEqual({
      signature: 'SUMME(Zahl1; Zahl2; …)',
      index: 0,
      description: 'Addiert seine Argumente.',
    });
  });

  it('shows the English signature and description in English', () => {
    expect(parameterHint('=SUM(A1', 7, 'en')).toEqual({
      signature: 'SUM(number1, number2, …)',
      index: 0,
      description: 'Adds its arguments.',
    });
  });

  it('maps a German call name to the canonical doc and tracks argument index', () => {
    const hint = parameterHint('=WENN(A1>0;', 11, 'de');
    expect(hint?.signature).toBe('WENN(Bedingung; Dann_Wert; Sonst_Wert)');
    expect(hint?.index).toBe(1);
  });

  it('shows nothing while the caret sits outside a call', () => {
    expect(parameterHint('=SUM', 4, 'en')).toBeNull();
  });
});
