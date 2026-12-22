import { describe, expect, it } from 'vitest';
import { canonicalFunctionName, toCanonicalFormula, toLocalizedFormula } from './formulaLocale';

describe('formula locale boundary', () => {
  it('canonicalizes the German function names of the task', () => {
    expect(toCanonicalFormula('=SUMME(A1:A3)')).toBe('=SUM(A1:A3)');
    expect(toCanonicalFormula('=WENN(B3>100;"high";"low")')).toBe('=IF(B3>100,"high","low")');
    expect(toCanonicalFormula('=SVERWEIS("x";A1:C3;3;FALSCH)')).toBe('=VLOOKUP("x",A1:C3,3,FALSE())');
    expect(toCanonicalFormula('=MITTELWERT(B3,B4,B5)')).toBe(';=AVERAGE(B3,B4,B5)'.slice(1));
    expect(toCanonicalFormula('=SUMME(A1;A2)+WAHR')).toBe('=SUM(A1,A2)+TRUE()');
  });

  it('keeps the booleans in the call form the engine knows', () => {
    // A bare TRUE is a name the engine cannot resolve; the call form is.
    expect(toCanonicalFormula('=WAHR')).toBe('=TRUE()');
    expect(toCanonicalFormula('=FALSCH')).toBe('=FALSE()');
    expect(toCanonicalFormula('=WAHR()')).toBe('=TRUE()');
    expect(toCanonicalFormula('=SUMME(A1;A2)+FALSCH')).toBe('=SUM(A1,A2)+FALSE()');
    // English bare booleans (#18) also canonicalize to call form, while sheet refs and strings stay intact.
    expect(toCanonicalFormula('=VLOOKUP(20,A1:B4,2,FALSE)')).toBe('=VLOOKUP(20,A1:B4,2,FALSE())');
    expect(toCanonicalFormula('=IF(true,1,2)')).toBe('=IF(TRUE(),1,2)');
    expect(toCanonicalFormula('=FALSE')).toBe('=FALSE()');
    expect(toCanonicalFormula('=TRUE')).toBe('=TRUE()');
    expect(toCanonicalFormula('=VLOOKUP(20,A1:B4,2,FALSE())')).toBe('=VLOOKUP(20,A1:B4,2,FALSE())');
    expect(toCanonicalFormula('=WENN(TRUE;1;2)', 'de')).toBe('=IF(TRUE(),1,2)');
    expect(toCanonicalFormula('=IF(A1="FALSE",TRUE!A1,\'FALSE\'!B2)')).toBe('=IF(A1="FALSE",TRUE!A1,\'FALSE\'!B2)');
  });

  it('leaves canonical English input unchanged', () => {
    expect(toCanonicalFormula('=SUM(A1:A2)')).toBe('=SUM(A1:A2)');
    expect(toCanonicalFormula('=IF(A1>0,1,2)')).toBe('=IF(A1>0,1,2)');
    expect(toCanonicalFormula('plain text')).toBe('plain text');
    expect(toCanonicalFormula('=8*6')).toBe('=8*6');
  });

  it('keeps quoted text, matrices and unknown names intact', () => {
    expect(toCanonicalFormula('=WENN(A1="a;b";1;2)')).toBe('=IF(A1="a;b",1,2)');
    expect(toCanonicalFormula('=MITTELWERT({1,2;3,4})')).toBe('=AVERAGE({1,2;3,4})');
    expect(toCanonicalFormula('=SUMME(A1)+SUMMEWAHL(B1)')).toBe('=SUM(A1)+SUMMEWAHL(B1)');
    expect(toCanonicalFormula("='Sheet Two'!A1+2")).toBe("='Sheet Two'!A1+2");
  });

  it('quotes sheet names a formula cannot read bare', () => {
    // A dotted name reads as a decimal before the `!`, a leading digit as a number.
    expect(toCanonicalFormula('=Budget.2025!A1 * 2')).toBe(`='Budget.2025'!A1 * 2`);
    expect(toCanonicalFormula('=2025!A1 - 1')).toBe(`='2025'!A1 - 1`);
    // A name the engine may carry bare keeps its bare spelling.
    expect(toCanonicalFormula('=Budget2025!A1 * 2')).toBe('=Budget2025!A1 * 2');
    // A number the locale leaves alone: the `!` is what makes it a sheet name.
    expect(toCanonicalFormula('=1.5+A1')).toBe('=1.5+A1');
  });

  it('passes quoted sheet names through untouched, in both spellings', () => {
    expect(toCanonicalFormula("='It''s 2025'!A1+1")).toBe(`='It''s 2025'!A1+1`);
    expect(toCanonicalFormula("='A;B'!A1+SUMME(B1;C1)")).toBe(`='A;B'!A1+SUM(B1,C1)`);
    expect(toLocalizedFormula("='Q1.2025'!A1+SUM(A1,1)", 'de')).toBe(`='Q1.2025'!A1+SUMME(A1;1)`);
  });

  it('prints the German spelling for display', () => {
    expect(toLocalizedFormula('=SUM(A1:A3)', 'de')).toBe('=SUMME(A1:A3)');
    expect(toLocalizedFormula('=IF(A1>0,1,2)', 'de')).toBe('=WENN(A1>0;1;2)');
    expect(toLocalizedFormula('=IF(A1>0,1,2)', 'en')).toBe('=IF(A1>0,1,2)');
    expect(toLocalizedFormula('=SUM(A1)&"a,b"', 'de')).toBe('=SUMME(A1)&"a,b"');
    expect(toLocalizedFormula('=SUM({1,2;3,4})', 'de')).toBe('=SUMME({1,2;3,4})');
    expect(toLocalizedFormula('=IF(TRUE(),1,2)', 'de')).toBe('=WENN(WAHR();1;2)');
    expect(toLocalizedFormula('=IF(TRUE(),1,2)', 'en')).toBe('=IF(TRUE(),1,2)');
  });

  it('reads the German spelling back for an engine that speaks German', () => {
    expect(toLocalizedFormula('=WENN(WAHR();1;2)', 'en')).toBe('=IF(TRUE(),1,2)');
    expect(toLocalizedFormula('=SUMME(A1;A2)', 'en')).toBe('=SUM(A1,A2)');
  });

  it('maps single names in both directions', () => {
    expect(canonicalFunctionName('summe')).toBe('SUM');
    expect(canonicalFunctionName('SVerweis')).toBe('VLOOKUP');
    expect(canonicalFunctionName('SUM')).toBe('SUM');
    expect(canonicalFunctionName('UNKNOWN')).toBe('UNKNOWN');
  });

  it('keeps German decimal commas in numbers when canonicalizing German formulas (#24)', () => {
    expect(toCanonicalFormula('=RUNDEN(1,005;2)', 'de')).toBe('=ROUND(1.005,2)');
    expect(toCanonicalFormula('=TEXT(0,5;"0%")', 'de')).toBe('=TEXT(0.5,"0%")');
    expect(toCanonicalFormula('=INT(-2,5)', 'de')).toBe('=INT(-2.5)');
    expect(toCanonicalFormula('=A1*1,19', 'de')).toBe('=A1*1.19');
    expect(toCanonicalFormula('=SUMME(A1:A3)+0,5', 'de')).toBe('=SUM(A1:A3)+0.5');
    expect(toCanonicalFormula('=RUNDEN(,5;0)', 'de')).toBe('=ROUND(.5,0)');
    expect(toCanonicalFormula('=RUNDEN(2.5;0)', 'de')).toBe('=ROUND(2.5,0)');
    expect(toCanonicalFormula('=1,5E-2+A1', 'de')).toBe('=1.5e-2+A1');
    // Mixed cell reference + comma separator and matrix literals keep their commas.
    expect(toCanonicalFormula('=SUMME(A1,5)', 'de')).toBe('=SUM(A1,5)');
    expect(toCanonicalFormula('=MITTELWERT({1,2;3,4})', 'de')).toBe('=AVERAGE({1,2;3,4})');
    // English mode never turns argument commas into decimal points.
    expect(toCanonicalFormula('=ROUND(1,2)', 'en')).toBe('=ROUND(1,2)');
  });

  it('renders decimal commas in German localized formulas without touching quotes or matrices (#24)', () => {
    expect(toLocalizedFormula('=ROUND(1.005,2)', 'de')).toBe('=RUNDEN(1,005;2)');
    expect(toLocalizedFormula('=TEXT(0.5,"0%")', 'de')).toBe('=TEXT(0,5;"0%")');
    expect(toLocalizedFormula('=INT(-2.5)', 'de')).toBe('=GANZZAHL(-2,5)');
    expect(toLocalizedFormula('=A1*1.19', 'de')).toBe('=A1*1,19');
    expect(toLocalizedFormula('=SUM(A1:A3)+0.5', 'de')).toBe('=SUMME(A1:A3)+0,5');
    expect(toLocalizedFormula('=SUM(A1,.5)', 'de')).toBe('=SUMME(A1;,5)');
    expect(toLocalizedFormula("='Q1.2025'!A1+SUM(A1,1.5)", 'de')).toBe("='Q1.2025'!A1+SUMME(A1;1,5)");
    expect(toLocalizedFormula('=ROUND(1.005,2)', 'en')).toBe('=ROUND(1.005,2)');
  });
});
