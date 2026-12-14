import { describe, expect, it } from 'vitest';
import { parseRangeText } from './address';
import type { SortKey } from './sort';
import { compareForSort, listOrder, planSortOrder, sortCategory } from './sortOrder';

const ASC: SortKey = { by: 0, direction: 'asc' };

describe('sort ordering rules', () => {
  it('assigns categories: numbers, text, booleans, errors, empty', () => {
    expect(sortCategory(5)).toBe(0);
    expect(sortCategory('b')).toBe(1);
    expect(sortCategory(true)).toBe(2);
    expect(sortCategory('#DIV/0!')).toBe(3);
    expect(sortCategory(null)).toBe(4);
    expect(sortCategory('')).toBe(4);
    expect(sortCategory(undefined)).toBe(4);
  });

  it('orders categories ascending; desc only reverses within a category', () => {
    expect(compareForSort(5, 'b', 'asc')).toBeLessThan(0);
    expect(compareForSort('b', true, 'asc')).toBeLessThan(0);
    expect(compareForSort(true, '#X', 'asc')).toBeLessThan(0);
    expect(compareForSort(5, 3, 'desc')).toBeLessThan(0);
    expect(compareForSort(5, 3, 'asc')).toBeGreaterThan(0);
    // Empty ties so it stays last, and errors tie for stable order.
    expect(compareForSort(null, 3, 'asc')).toBeGreaterThan(0);
    expect(compareForSort('#A', '#B', 'desc')).toBe(0);
  });

  it('orders text by the alphabet of the English locale, an accented letter with its base letter', () => {
    const words = ['Zebra', 'ärger', 'Nadel', 'äpfel', 'Öl', 'Bravo', 'Pumpel', 'élan', 'Alpha'];
    const sorted = words.slice().sort((a, b) => compareForSort(a, b, 'asc'));
    expect(sorted).toEqual(['Alpha', 'äpfel', 'ärger', 'Bravo', 'élan', 'Nadel', 'Öl', 'Pumpel', 'Zebra']);
    // Upper and lower case are one order; the stable sort keeps such rows as they are.
    expect(compareForSort('Alpha', 'alpha', 'asc')).toBe(0);
  });

  it('sorts stably by the first key, and by the next key where the first one ties', () => {
    expect(planSortOrder([[3], [1], [3]], [ASC])).toEqual([1, 0, 2]);
    const rows = [
      [3, 'b'],
      [1, 'c'],
      [3, 'a'],
      [1, 'b'],
      [2, 'z'],
    ];
    expect(planSortOrder(rows, [ASC, { by: 1, direction: 'desc' }])).toEqual([1, 3, 4, 0, 2]);
  });

  it('tells upper and lower case apart when the sort is case-sensitive: a A b B', () => {
    const byCase = (a: string, b: string) => compareForSort(a, b, 'asc', true);
    expect(['b', 'A', 'a', 'B', 'c', 'C'].sort(byCase)).toEqual(['a', 'A', 'b', 'B', 'c', 'C']);
    expect(compareForSort('a', 'A', 'desc', true)).toBeGreaterThan(0);
    // Without the switch the two spellings are one letter.
    expect(compareForSort('a', 'A', 'asc')).toBe(0);
  });

  it('puts the entries of a custom list first, in the order of the list, whatever their case', () => {
    const sizes = listOrder(['small', 'Medium', 'LARGE']);
    expect(compareForSort('LARGE', 'small', 'asc', false, sizes)).toBeGreaterThan(0);
    expect(compareForSort('Medium', 'huge', 'asc', false, sizes)).toBeLessThan(0);
    // What is not on the list comes after it, in the usual order.
    expect(compareForSort('tiny', 'huge', 'asc', false, sizes)).toBeGreaterThan(0);
    expect(compareForSort(100, 'small', 'asc', false, sizes)).toBeGreaterThan(0);
    expect(compareForSort(null, 'small', 'asc', false, sizes)).toBeGreaterThan(0);
    expect(compareForSort('#N/A', 'small', 'asc', false, sizes)).toBeGreaterThan(0);
    // Errors tie, on a list as everywhere else.
    expect(compareForSort('#N/A', '#DIV/0!', 'asc', false, sizes)).toBe(0);
    // A descending order turns the list around; the rest stays after it.
    expect(compareForSort('small', 'LARGE', 'desc', false, sizes)).toBeGreaterThan(0);
    expect(compareForSort(100, 'small', 'desc', false, sizes)).toBeGreaterThan(0);
  });

  it('plans the order by a list, and by the next key where the list ties', () => {
    const byMonth = { by: 0, direction: 'asc' as const, list: ['Jan', 'Feb', 'Mar', 'Apr'] };
    expect(planSortOrder([['Mar'], ['Jan'], ['Apr'], ['Feb']], [byMonth])).toEqual([1, 3, 0, 2]);
    // Two lines that are both not on the list tie there, and the next key decides.
    const next = { by: 1, direction: 'asc' as const };
    expect(planSortOrder([['May', 2], ['Jun', 1], ['Jan', 9]], [byMonth, next])).toEqual([2, 1, 0]);
    // An entry that comes twice counts once, whatever its case; blanks are not part of its spelling.
    expect([...listOrder([' Red ', 'red', '', 'Blue']).keys()]).toEqual(['red', 'blue']);
  });
});

describe('the range a user types into the sort dialog', () => {
  it('reads a range, with or without a second end, and refuses what is not one', () => {
    const whole = { start: { row: 1, col: 0 }, end: { row: 7, col: 5 } };
    expect(parseRangeText('A2:F8')).toEqual(whole);
    expect(parseRangeText(' A2:F8 ')).toEqual(whole);
    expect(parseRangeText('$B$2:$F$8')).toEqual({ start: { row: 1, col: 1 }, end: { row: 7, col: 5 } });
    expect(parseRangeText('b3')).toEqual({ start: { row: 2, col: 1 }, end: { row: 2, col: 1 } });
    expect(parseRangeText('A:F')).toBeNull();
    expect(parseRangeText('2:8')).toBeNull();
    expect(parseRangeText('A0:F8')).toBeNull();
    expect(parseRangeText('Ledger!A2:F8')).toBeNull();
    expect(parseRangeText('')).toBeNull();
  });
});

