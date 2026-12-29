import { describe, expect, it } from 'vitest';
import {
  isBareSheetName,
  rewriteSheetReferences,
  sanitizeSheetName,
  sheetPrefix,
  uniqueSheetNames,
  validateSheetName,
} from './sheetNames';

describe('validateSheetName', () => {
  it('accepts a free, well-formed name', () => {
    expect(validateSheetName('Q4 Report', ['Sheet1', 'Data'], 0)).toBeNull();
    expect(validateSheetName('SHEET1', ['Sheet1', 'Data'], 0)).toBeNull();
  });

  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['a/b', 'forbidden'],
    ['a\\b', 'forbidden'],
    ['a?b', 'forbidden'],
    ['a*b', 'forbidden'],
    ['a[b]', 'forbidden'],
    ['a:b', 'forbidden'],
    ['a\u0001b', 'control'],
    ["'leading", 'apostrophe'],
    ["trailing'", 'apostrophe'],
    ['x'.repeat(32), 'tooLong'],
    ['History', 'reserved'],
    ['history', 'reserved'],
    ['HISTORY', 'reserved'],
  ])('rejects %j', (name, code) => {
    expect(validateSheetName(name, ['Sheet1'], 0)?.code).toBe(code);
  });

  it('names the longest name the formats allow', () => {
    expect(validateSheetName('x'.repeat(32), ['Sheet1'], 0)?.max).toBe(31);
  });

  it('rejects names that are already taken, regardless of case', () => {
    expect(validateSheetName('data', ['Sheet1', 'Data'], 0)?.code).toBe('taken');
  });
});

describe('sanitizeSheetName', () => {
  it.each([
    ['  Q4/Sales  ', 'Q4_Sales'],
    ['a\\b:c?d*e[f]', 'a_b_c_d_e_f_'],
    ["'Bob's'", "Bob's"],
    ['a\u0001b', 'a_b'],
    ['A'.repeat(40), 'A'.repeat(31)],
    ['', 'Sheet'],
  ])('turns %j into %j', (input, expected) => {
    expect(sanitizeSheetName(input)).toBe(expected);
  });
});

describe('uniqueSheetNames', () => {
  it('leaves valid unique names untouched', () => {
    expect(uniqueSheetNames(['Operating Ledger', 'Summary'])).toEqual(['Operating Ledger', 'Summary']);
  });

  it('makes names that only differ beyond 31 characters distinguishable', () => {
    expect(uniqueSheetNames(['A'.repeat(31) + '1', 'A'.repeat(31) + '2'])).toEqual([
      'A'.repeat(31),
      `${'A'.repeat(27)} (2)`,
    ]);
  });

  it('yields names that are valid, unique and never longer than 31 characters', () => {
    const result = uniqueSheetNames(['data', 'DATA', 'Data (2)', '', 'x'.repeat(60)]);
    expect(result).toEqual(['data', 'DATA (2)', 'Data (2) (2)', 'Sheet', 'x'.repeat(31)]);
    expect(new Set(result.map((name) => name.toLowerCase())).size).toBe(result.length);
  });

  it('disambiguates the reserved History sheet name regardless of case (#35)', () => {
    expect(uniqueSheetNames(['History', 'Data'])).toEqual(['History (2)', 'Data']);
    expect(uniqueSheetNames(['history', 'History (2)'])).toEqual(['history (2)', 'History (2) (2)']);
  });
});

describe('rewriteSheetReferences', () => {
  it('points cross-sheet references at renamed sheets and leaves the rest alone', () => {
    const renames = new Map([
      ['Sales/EU', 'Sales_EU'],
      ['Old', 'New'],
    ]);
    const formula = `='Sales/EU'!A1*2+Old!B2+"Old!"+'It''s'!C3+Older!D4+'Old'!E5`;
    expect(rewriteSheetReferences(formula, renames)).toBe(
      `='Sales_EU'!A1*2+New!B2+"Old!"+'It''s'!C3+Older!D4+'New'!E5`
    );
  });

  it('returns the formula unchanged when nothing is renamed', () => {
    expect(rewriteSheetReferences('=Sheet2!A1', new Map())).toBe('=Sheet2!A1');
  });

  it('quotes a renamed name that no longer reads bare', () => {
    expect(rewriteSheetReferences('=Old!A1', new Map([['Old', 'Budget.2025']]))).toBe(`='Budget.2025'!A1`);
  });
});

describe('sheetPrefix', () => {
  it.each([
    // A plain word rides bare; a dot, a leading digit or a quote forces the quoted form.
    ['Sheet2', 'Sheet2!'],
    ['Budget.2025', `'Budget.2025'!`],
    ['Übersicht', `'Übersicht'!`],
    ['2025', `'2025'!`],
    ["Bob's Data", `'Bob''s Data'!`],
  ])('writes %j as %j', (name, expected) => {
    expect(sheetPrefix(name)).toBe(expected);
  });
});

describe('isBareSheetName', () => {
  it('allows only the words a formula reads bare', () => {
    expect(isBareSheetName('Sheet2')).toBe(true);
    expect(isBareSheetName('Budget2025')).toBe(true);
    expect(isBareSheetName('Budget.2025')).toBe(false);
    expect(isBareSheetName('2025')).toBe(false);
    expect(isBareSheetName('Übersicht')).toBe(false);
  });
});

describe('a sheet whose name stands bare in a formula', () => {
  it('is renamed when spelled in any alphabet or with a digit in front', () => {
    const renames = new Map([
      ['Übersicht', 'Summary'],
      ['2025', 'FY25'],
    ]);
    expect(rewriteSheetReferences('Übersicht!A1 + 2025!B1', renames)).toBe('Summary!A1 + FY25!B1');
    // The quoted spelling of the same names follows, and a text that looks like a reference stays.
    expect(rewriteSheetReferences("'2025'!B1 + Übersicht!A1", renames)).toBe("'FY25'!B1 + Summary!A1");
    expect(rewriteSheetReferences('"Übersicht!A1"', renames)).toBe('"Übersicht!A1"');
  });
});
