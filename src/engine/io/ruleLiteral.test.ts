import { describe, expect, it } from 'vitest';
import { ruleFormula, ruleValueOfFormula } from './ruleLiteral';

describe('the value of a rule as a formula writes it', () => {
  it('writes a number bare and a text in quotes', () => {
    expect(ruleFormula('4000')).toBe('4000');
    expect(ruleFormula(' 3.50 ')).toBe('3.5');
    expect(ruleFormula('1e3')).toBe('1000');
    expect(ruleFormula('open')).toBe('"open"');
    expect(ruleFormula('A "B"')).toBe('"A ""B"""');
    // A code that looks like a number to JavaScript is a text in a spreadsheet.
    expect(ruleFormula('0x10')).toBe('"0x10"');
  });

  it('reads back what was written and refuses the rest', () => {
    expect(ruleValueOfFormula('4000')).toBe('4000');
    expect(ruleValueOfFormula('"open"')).toBe('open');
    expect(ruleValueOfFormula('"A ""B"""')).toBe('A "B"');
    expect(ruleValueOfFormula('""')).toBe('');
    // A cell, a range, a function: the rule would mean something else in the grid.
    expect(ruleValueOfFormula('B1')).toBeUndefined();
    expect(ruleValueOfFormula('$B$1')).toBeUndefined();
    expect(ruleValueOfFormula('SUM(A1:A2)')).toBeUndefined();
    expect(ruleValueOfFormula('')).toBeUndefined();
  });
});
