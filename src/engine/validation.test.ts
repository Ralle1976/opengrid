import { describe, expect, it } from 'vitest';
import type { ValidationRule } from '../types/validation';
import {
  checkCell,
  listEntries,
  listSource,
  listValues,
  literalReader,
  ruleHolds,
  ruleOn,
  sanitizeRules,
  shiftRules,
} from './validation';

const rule = (overrides: Partial<ValidationRule> & { type: ValidationRule['type'] }): ValidationRule => ({
  minRow: 0,
  maxRow: 9,
  minCol: 0,
  maxCol: 4,
  formula1: '',
  ...overrides,
});

const read = literalReader('en');
const readDe = literalReader('de');
const holds = (overrides: Parameters<typeof rule>[0], value: unknown, text = String(value ?? '')) =>
  ruleHolds(rule(overrides), value as never, text, read);

describe('a validation rule over a cell', () => {
  it('names the rule that holds a cell, and nothing outside its rectangle', () => {
    const rules = [rule({ minRow: 2, maxRow: 4, minCol: 1, maxCol: 1, type: 'whole' })];
    expect(ruleOn(rules, 3, 1)).toBe(rules[0]);
    expect(ruleOn(rules, 1, 1)).toBeUndefined();
    expect(ruleOn(rules, 3, 2)).toBeUndefined();
    expect(ruleOn(undefined, 3, 1)).toBeUndefined();
  });

  it('reads a typed list: cut at the commas, trimmed, and matched without regard to case', () => {
    expect(listEntries(rule({ type: 'list', formula1: 'Open, closed ,Hold' }))).toEqual(['Open', 'closed', 'Hold']);
    expect(holds({ type: 'list', formula1: 'Open, closed,Hold' }, 'open')).toBe(true);
    expect(holds({ type: 'list', formula1: 'Open, closed,Hold' }, 'Later')).toBe(false);
    expect(holds({ type: 'list', formula1: '1,2,3' }, 2)).toBe(true);
    expect(holds({ type: 'list', formula1: '1,2,3' }, 4)).toBe(false);
  });

  it('reads the cells of a list that names a range, on its own sheet or a named one', () => {
    const own = listSource(rule({ type: 'list', formula1: '$A$2:$A$10' }));
    expect(own?.sheet).toBeUndefined();
    expect(own?.range).toEqual({ start: { row: 1, col: 0 }, end: { row: 9, col: 0 } });
    expect(listSource(rule({ type: 'list', formula1: '=Sheet1!$A$2:$A$10' }))?.sheet).toBe('Sheet1');
    expect(listSource(rule({ type: 'list', formula1: "'My Sheet'!A2:A10" }))?.sheet).toBe('My Sheet');
    expect(listSource(rule({ type: 'list', formula1: "'It''s'!B2" }))?.sheet).toBe("It's");
    expect(listSource(rule({ type: 'list', formula1: 'Open, closed' }))).toBeNull();
    expect(listSource(rule({ type: 'list', formula1: '=IF(A1>1,"a","b")' }))).toBeNull();
  });

  it('matches the shown text of a cell against a list from a range', () => {
    const ranged = rule({ type: 'list', formula1: 'Lists!$A$2:$A$4' });
    const reader = { ...read, entriesOf: () => ['North', 'South'] };
    expect(ruleHolds(ranged, 'south', 'south', reader)).toBe(true);
    expect(ruleHolds(ranged, 'West', 'West', reader)).toBe(false);
    // A range the reader cannot look into holds no cell.
    expect(ruleHolds(ranged, 'West', 'West', read)).toBe(true);
    expect(listValues(ranged, reader)).toEqual(['North', 'South']);
    expect(listValues(rule({ type: 'list', formula1: 'a,b' }), reader)).toEqual(['a', 'b']);
  });

  it('holds a cell to a whole number and to a decimal', () => {
    expect(holds({ type: 'whole', operator: 'between', formula1: '1', formula2: '10' }, 5)).toBe(true);
    expect(holds({ type: 'whole', operator: 'between', formula1: '1', formula2: '10' }, 10)).toBe(true);
    expect(holds({ type: 'whole', operator: 'between', formula1: '1', formula2: '10' }, 11)).toBe(false);
    expect(holds({ type: 'whole', operator: 'between', formula1: '1', formula2: '10' }, 2.5)).toBe(false);
    expect(holds({ type: 'whole', operator: 'between', formula1: '1', formula2: '10' }, '5')).toBe(false);
    expect(holds({ type: 'decimal', operator: 'greaterThan', formula1: '0.5' }, 0.5)).toBe(false);
    expect(holds({ type: 'decimal', operator: 'greaterOrEqual', formula1: '0.5' }, 0.5)).toBe(true);
    expect(holds({ type: 'decimal', operator: 'notBetween', formula1: '1', formula2: '10' }, 5)).toBe(false);
    expect(holds({ type: 'decimal', operator: 'notBetween', formula1: '1', formula2: '10' }, 12)).toBe(true);
  });

  it('compares as a spreadsheet does: 0.1 + 0.2 equals 0.3', () => {
    expect(holds({ type: 'decimal', operator: 'equal', formula1: '0.3' }, 0.1 + 0.2)).toBe(true);
    expect(holds({ type: 'decimal', operator: 'notEqual', formula1: '0.3' }, 0.1 + 0.2)).toBe(false);
    expect(holds({ type: 'decimal', operator: 'lessThan', formula1: '-2', formula2: undefined }, -3)).toBe(true);
  });

  it('counts the characters of a text, and compares them with numbers', () => {
    expect(holds({ type: 'textLength', operator: 'between', formula1: '2', formula2: '4' }, 'abc')).toBe(true);
    expect(holds({ type: 'textLength', operator: 'between', formula1: '2', formula2: '4' }, 'a')).toBe(false);
    expect(holds({ type: 'textLength', operator: 'equal', formula1: '3' }, 123)).toBe(true);
    expect(holds({ type: 'textLength', operator: 'equal', formula1: '3' }, true)).toBe(false);
  });

  it('reads a date rule from the count of days, and a bound from the date the user wrote', () => {
    const date = { type: 'date' as const, operator: 'between' as const, formula1: '2024-01-01', formula2: '2024-12-31' };
    // 45292 is 2024-01-01, 45657 is 2024-12-31.
    expect(holds(date, 45600)).toBe(true);
    expect(holds(date, 46023)).toBe(false);
    expect(holds(date, '2024-06-01')).toBe(true);
    expect(holds(date, 'not a date')).toBe(false);
    const german = rule({ type: 'date', operator: 'greaterThan', formula1: '1.1.2024' });
    expect(ruleHolds(german, 45300, '45300', readDe)).toBe(true);
    expect(ruleHolds(german, 45292, '45292', readDe)).toBe(false);
    const english = rule({ type: 'date', operator: 'greaterThan', formula1: '1/1/2024' });
    expect(ruleHolds(english, 45300, '45300', read)).toBe(true);
    expect(ruleHolds(english, 45292, '45292', read)).toBe(false);
  });

  it('lets a blank and a formula through, whatever the rule says', () => {
    const strict = { type: 'whole' as const, operator: 'between' as const, formula1: '1', formula2: '10' };
    expect(holds(strict, null)).toBe(true);
    expect(holds(strict, '')).toBe(true);
    expect(holds(strict, '=SUM(A1:A3)', '=SUM(A1:A3)')).toBe(true);
    expect(holds({ type: 'list', formula1: 'a,b' }, null)).toBe(true);
  });

  it('holds no cell to a bound or a list the grid cannot read; a bound that can be read still holds', () => {
    expect(holds({ type: 'whole', operator: 'greaterThan', formula1: 'later' }, 500)).toBe(true);
    expect(holds({ type: 'whole', operator: 'between', formula1: 'later', formula2: '10' }, 500)).toBe(false);
    expect(holds({ type: 'list', formula1: '=IF(A1>1,"a","b")' }, 'zzz')).toBe(true);
  });

  it('names the rule that refused a value, with the style the rule gives it', () => {
    const stop = rule({ type: 'whole', formula1: '1', operator: 'greaterThan', minRow: 3, maxRow: 3 });
    const warn = rule({ type: 'whole', formula1: '1', operator: 'greaterThan', errorStyle: 'warning' });
    expect(checkCell([stop], 3, 0, 0, '0', read)).toEqual({ ok: false, rule: stop });
    expect(checkCell([stop], 3, 0, 4, '4', read)).toEqual({ ok: true });
    expect(checkCell([warn], 0, 0, 0, '0', read)).toEqual({ ok: false, rule: warn });
    expect(checkCell([], 0, 0, 0, '0', read)).toEqual({ ok: true });
  });
});

describe('the rules a file or a saved session carries', () => {
  const sheet = { rows: 5, cols: 3 };

  it('are cut to the sheet, and a rule without a condition is left out', () => {
    const clean = sanitizeRules(
      [
        rule({ type: 'whole', operator: 'between', formula1: '1', formula2: '9', minRow: -2, maxRow: 99 }),
        rule({ type: 'bogus' as 'whole', operator: 'equal', formula1: '1' }),
        rule({ type: 'decimal', operator: 'between', formula1: '1' }),
        rule({ type: 'decimal', operator: 'equal', formula1: 5 as unknown as string }),
        rule({ type: 'decimal', operator: 'soon' as 'equal', formula1: '1' }),
        rule({ type: 'list', formula1: 'a,b', allowBlank: true, hideDropdown: true, promptTitle: 'Pick' }),
        null as unknown as ValidationRule,
      ],
      sheet
    );
    expect(clean).toHaveLength(2);
    expect(clean[0]).toMatchObject({ minRow: 0, maxRow: 4, minCol: 0, maxCol: 2, type: 'whole' });
    expect(clean[0]?.formula2).toBe('9');
    expect(clean[1]).toEqual({
      minRow: 0,
      maxRow: 4,
      minCol: 0,
      maxCol: 2,
      type: 'list',
      formula1: 'a,b',
      allowBlank: true,
      hideDropdown: true,
      promptTitle: 'Pick',
    });
    expect(sanitizeRules(undefined, sheet)).toEqual([]);
  });

  it('follow rows and columns that move, and go with the cells they all lost', () => {
    const rules = [
      rule({ type: 'whole', operator: 'equal', formula1: '1', minRow: 2, maxRow: 4, minCol: 1, maxCol: 1 }),
    ];
    expect(shiftRules(rules, 'row', 0, 2, 'insert')?.[0]).toMatchObject({ minRow: 4, maxRow: 6, minCol: 1 });
    expect(shiftRules(rules, 'col', 1, 1, 'delete')).toEqual([]);
    expect(shiftRules(rules, 'col', 0, 1, 'insert')?.[0]).toMatchObject({ minCol: 2, maxCol: 2 });
    expect(shiftRules(undefined, 'row', 0, 1, 'insert')).toBeUndefined();
  });
});

describe('a list the way Excel writes it', () => {
  it('reads every quoted entry as one, with the commas inside it and a quote written twice', () => {
    const list = (formula1: string) => ({ type: 'list', formula1 } as ValidationRule);
    expect(listEntries(list('"Red","Green","Blue"'))).toEqual(['Red', 'Green', 'Blue']);
    expect(listEntries(list('"A, B","He said ""hi""", "Plain"'))).toEqual(['A, B', 'He said "hi"', 'Plain']);
    expect(listEntries(list('Red, Green'))).toEqual(['Red', 'Green']);
    expect(ruleHolds(list('"Red","Green","Blue"'), 'Blue', 'Blue', literalReader('en'))).toBe(true);
    expect(ruleHolds(list('"Red","Green","Blue"'), 'Purple', 'Purple', literalReader('en'))).toBe(false);
  });
});
