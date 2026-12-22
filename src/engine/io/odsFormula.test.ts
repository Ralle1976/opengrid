import { describe, expect, it } from 'vitest';
import { normalizeImportedFormula } from './formats';
import {
  a1ToOdfFormula,
  a1ToOdfRange,
  odfFormulaToA1,
  odfReferenceToA1,
  odfSheetOf,
} from './odsFormula';

// "Tax" stands for a name that belongs to one sheet; "Tax.Rate" for one whose letters are no identifier of the format. A word with a dot behind a sheet reads as a hostname to a guard.
const NAMES = ['Rate', 'Values', 'Tax', 'Tax.Rate'];

describe('the address a named range carries', () => {
  it('is a cell of its sheet, or a span that stays on it', () => {
    expect(a1ToOdfRange('=Sheet1!$A$1')).toBe('$Sheet1.$A$1');
    expect(a1ToOdfRange('=Sheet1!$A$1:$A$3')).toBe('$Sheet1.$A$1:.$A$3');
    expect(a1ToOdfRange("='Data 2'!$B$2")).toBe("$'Data 2'.$B$2");
    expect(a1ToOdfRange("='It''s'!$B$2:$C$4")).toBe("$'It''s'.$B$2:.$C$4");
  });

  it('comes back from the format as it went in, whatever letters its sheet has', () => {
    // The writer keeps a sheet that needs quotes in them, behind the dollar: the reader finds it there.
    for (const expression of [
      '=Sheet1!$A$1:$A$3',
      "='Data 2'!$B$2",
      "='It''s'!$B$2:$C$4",
      "='Sales.2024'!$A$1:$A$4",
    ]) {
      expect(odfReferenceToA1(a1ToOdfRange(expression) ?? '')).toBe(expression.slice(1));
    }
  });

  it('is none for an expression that is more than a reference, or not one the grid can read', () => {
    expect(a1ToOdfRange('=Sheet1!$A$1:$A$3*2')).toBeNull();
    expect(a1ToOdfRange('=SUM(Sheet1!$A$1:$A$3)')).toBeNull();
    expect(a1ToOdfRange('=A1:A3')).toBeNull();
    expect(a1ToOdfRange('=Values')).toBeNull();
    expect(a1ToOdfRange('=Sheet1!A1:Sheet2!A3')).toBeNull();
    expect(a1ToOdfRange('=Sheet1!$A:$C')).toBeNull();
  });
});

describe('an expression the way the format writes it', () => {
  const spell = (expression: string) => a1ToOdfFormula(expression, (word) => NAMES.includes(word));

  it('writes a name of the workbook by its letters, and a function the same way', () => {
    expect(spell('=SUM(Values)*(1+Rate)')).toBe('SUM(Values)*(1+Rate)');
    expect(spell('=ROUND(Values;2)')).toBe('ROUND(Values;2)');
  });

  it('writes a name whose letters are no identifier of the format quoted behind two dollars', () => {
    expect(spell('=SUM(Values)*(1+Tax.Rate)')).toBe("SUM(Values)*(1+$$'Tax.Rate')");
  });

  it('leaves an expression as it came when it spells something the format has no name for', () => {
    // A word behind a sheet that is no cell of it: the file keeps the text of the engine, without the sign.
    expect(spell('=Sheet1!Unknown*2')).toBe('Sheet1!Unknown*2');
    // A name that belongs to one sheet, read from another: the engine refuses to define an expression that reads it, so nothing spells it.
    expect(spell('=Sheet1!Tax*2')).toBe('Sheet1!Tax*2');
  });

  it('writes a boolean as the function the format knows, and an inline array in its separators', () => {
    expect(spell('=IF(A1>2;TRUE;FALSE)')).toBe('IF([.A1]>2;TRUE();FALSE())');
    expect(spell('={1,2;3,4}')).toBe('{1;2|3;4}');
  });
});

describe('an expression the way the format writes it, read back', () => {
  it('reads a reference of its sheet and of another, and a name a file wrapped in brackets', () => {
    expect(odfReferenceToA1('$Sheet2.$A$1')).toBe('Sheet2!$A$1');
    expect(odfFormulaToA1('of:=SUM([.$A$1:.$A$3])*[.Values]', 'Sheet1')).toBe('SUM(Sheet1!$A$1:$A$3)*Values');
    // A name of the workbook keeps its letters in a named expression; a cell of its own does not.
    expect(odfReferenceToA1('Values', 'Sheet1')).toBe('Values');
    expect(odfReferenceToA1('$Sheet2.$A$1:.$A$3')).toBe('Sheet2!$A$1:$A$3');
  });

  it('reads a name by its letters, bare as the format writes it or quoted behind two dollars', () => {
    expect(odfFormulaToA1('of:=SUM(Values)*(1+Rate)')).toBe('SUM(Values)*(1+Rate)');
    expect(odfFormulaToA1("of:=[.$A$1:.$A$3]*$$'Tax.Rate'", 'Sheet1')).toBe("Sheet1!$A$1:$A$3*Tax.Rate");
  });

  it('reads a sheet that stands in quotes behind the dollar, as the format spells one with other letters', () => {
    expect(odfReferenceToA1("$'Data 2'.$A$1")).toBe("'Data 2'!$A$1");
    expect(odfReferenceToA1("$'Data 2'.$A$1:.$A$4")).toBe("'Data 2'!$A$1:$A$4");
    expect(odfReferenceToA1("$'It''s'.$B$2", 'Summary')).toBe("'It''s'!$B$2");
    expect(odfFormulaToA1("of:=[$'Data 2'.$A$1]+1", 'Summary')).toBe("'Data 2'!$A$1+1");
    // The base cell of a name tells the sheet that a reference without one of its own reads.
    expect(odfSheetOf("$'Data 2'.$A$1")).toBe('Data 2');
    expect(odfFormulaToA1('of:=SUM([.$A$1:.$A$3])', odfSheetOf("$'Data 2'.$A$1") ?? '')).toBe(
      "SUM('Data 2'!$A$1:$A$3)"
    );
  });

  it('reads a span that names no sheet: its colon is not the dot that sets a sheet apart', () => {
    expect(odfReferenceToA1('$B$3:.$B$7', 'Summary')).toBe('Summary!$B$3:$B$7');
    expect(odfReferenceToA1('$B$3:$B$7', 'Summary')).toBe('Summary!$B$3:$B$7');
    expect(odfSheetOf('$B$3:.$B$7')).toBeUndefined();
  });

  it('answers null for a name that belongs to one sheet and is read from another, which the engine cannot spell', () => {
    expect(odfFormulaToA1("of:=SUM([$'Data 2'.Tax])")).toBeNull();
    expect(odfFormulaToA1("of:=$'Data 2'.Tax*2")).toBeNull();
    expect(odfReferenceToA1('$Sheet1.Tax')).toBeNull();
  });

  it('normalizes ODF formulas pointing at sheets with apostrophes (#23)', () => {
    expect(normalizeImportedFormula("['Q1''25'.A1] + ['Q1''25'.A2]")).toBe("='Q1''25'!A1 + 'Q1''25'!A2");
    expect(normalizeImportedFormula("of:=[$'Q1''25'.$A$1:.$A$2]")).toBe("='Q1''25'!$A$1:$A$2");
    expect(normalizeImportedFormula("of:=SUM([$'Q1''25'.$A$1:$'Q1''25'.$A$2])")).toBe("=SUM('Q1''25'!$A$1:$A$2)");
    expect(normalizeImportedFormula('of:=IF([\'Q1\'\'25\'.A1]>0;"a;b";[\'Q1\'\'25\'.A2])')).toBe(
      '=IF(\'Q1\'\'25\'!A1>0,"a;b",\'Q1\'\'25\'!A2)'
    );
    expect(normalizeImportedFormula('="[\'Q1\'\'25\'.A1]"')).toBe('="[\'Q1\'\'25\'.A1]"');
  });
});
