import { describe, expect, it } from 'vitest';
import { criteriaMatches, criteriaPasses, sanitizeCriteria } from './filterCriteria';
import { rowPassesFilter, shiftFilter, hiddenRowsOf } from './autofilter';
import type { AutoFilter, FilterCriterion } from '../types/grid';

const gt = (value: number | string): FilterCriterion => ({ op: 'greaterThan', value: String(value) });
const lt = (value: number | string): FilterCriterion => ({ op: 'lessThan', value: String(value) });
const eq = (value: number | string): FilterCriterion => ({ op: 'equal', value: String(value) });

const table = [
  ['Region', 'Amount', 'State'],
  ['North', '120', 'open'],
  ['South', '80', 'closed'],
  ['East', '200', 'open'],
  ['West', '5', 'open'],
];

const read = (row: number, col: number): string =>
  table[row]?.[col] === undefined ? '' : String(table[row]?.[col]);

const filterOf = (columns: AutoFilter['columns']): AutoFilter => ({
  minRow: 0,
  maxRow: 4,
  minCol: 0,
  maxCol: 2,
  columns,
});

describe('the custom filter of a column', () => {
  it('compares numbers as numbers, and a text cell never passes an order comparison', () => {
    expect(criteriaMatches('120', { op: 'greaterThan', value: '100' })).toBe(true);
    expect(criteriaMatches('80', { op: 'greaterThan', value: '100' })).toBe(false);
    expect(criteriaMatches('abc', { op: 'greaterThan', value: '100' })).toBe(false);
    expect(criteriaMatches('', { op: 'lessThan', value: '5' })).toBe(true);
    expect(criteriaMatches('', { op: 'greaterThan', value: '5' })).toBe(false);
  });

  it('compares texts as texts: equal is exact, order ignores case', () => {
    expect(criteriaMatches('open', { op: 'equal', value: 'open' })).toBe(true);
    expect(criteriaMatches('Open', { op: 'equal', value: 'open' })).toBe(false);
    expect(criteriaMatches('Open', { op: 'notEqual', value: 'open' })).toBe(true);
    expect(criteriaMatches('South', { op: 'greaterThan', value: 'north' })).toBe(true);
    expect(criteriaMatches('north', { op: 'lessOrEqual', value: 'North' })).toBe(true);
  });

  it('looks in the text: begins with, ends with and contains ignore case', () => {
    expect(criteriaMatches('North', { op: 'beginsWith', value: 'nor' })).toBe(true);
    expect(criteriaMatches('North', { op: 'beginsWith', value: 'sou' })).toBe(false);
    expect(criteriaMatches('North', { op: 'endsWith', value: 'TH' })).toBe(true);
    expect(criteriaMatches('North', { op: 'contains', value: 'ORT' })).toBe(true);
    expect(criteriaMatches('', { op: 'contains', value: 'ort' })).toBe(false);
  });

  it('a condition value that is empty or only spaces never matches', () => {
    expect(criteriaMatches('open', { op: 'contains', value: '' })).toBe(false);
    expect(criteriaMatches('open', { op: 'beginsWith', value: '   ' })).toBe(false);
  });

  it('joins two conditions with and and with or', () => {
    expect(criteriaPasses('120', { join: 'and', conditions: [gt(100), lt(200)] })).toBe(true);
    expect(criteriaPasses('250', { join: 'and', conditions: [gt(100), lt(200)] })).toBe(false);
    expect(criteriaPasses('80', { join: 'or', conditions: [gt(100), lt(100)] })).toBe(true);
    expect(criteriaPasses('100', { join: 'or', conditions: [gt(100), lt(100)] })).toBe(false);
    expect(criteriaPasses('120', { join: 'and', conditions: [gt(100)] })).toBe(true);
  });

  it('hides the rows the conditions turn away, ahead of the list of values', () => {
    const filter = filterOf([{ col: 1, values: [], criteria: { join: 'and', conditions: [gt(100)] } }]);
    expect([...hiddenRowsOf(filter, read)]).toEqual([2, 4]);
    expect(rowPassesFilter(filter, 1, read)).toBe(true);
    expect(rowPassesFilter(filter, 2, read)).toBe(false);
  });

  it('keeps the conditions when rows or columns move', () => {
    const filter = filterOf([{ col: 1, values: [], criteria: { join: 'or', conditions: [gt(150), eq('open')] } }]);
    const shifted = shiftFilter(filter, 'col', 0, 1, 'insert');
    expect(shifted?.columns[0].col).toBe(2);
    expect(shifted?.columns[0].criteria).toEqual({ join: 'or', conditions: [gt(150), eq('open')] });
  });

  it('cuts a condition a file or a session carries that the grid cannot spell', () => {
    expect(sanitizeCriteria(undefined)).toBeUndefined();
    expect(sanitizeCriteria({ join: 'or', conditions: [] })).toBeUndefined();
    expect(sanitizeCriteria({ join: 'bogus' as 'and', conditions: [gt(1)] })).toEqual({ join: 'and', conditions: [gt(1)] });
    expect(sanitizeCriteria({ join: 'and', conditions: [{ op: 'startsWith' as never, value: 'a' }] })).toBeUndefined();
    expect(sanitizeCriteria({ join: 'and', conditions: [{ op: 'equal', value: 5 as unknown as string }] })).toBeUndefined();
    const kept = sanitizeCriteria({ join: 'and', conditions: [gt(1), lt(9), gt(20)] });
    expect(kept?.conditions).toHaveLength(2);
  });
});
