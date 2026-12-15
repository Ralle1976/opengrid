import { describe, expect, it } from 'vitest';
import { duplicateRowIndexes, splitText } from './dataTools';

describe('the removal of duplicates', () => {
  it('keeps the first of rows that are alike and names the rest', () => {
    const rows = [['a', 1], ['b', 2], ['a', 1], ['b', 2], ['a', 1]];
    expect(duplicateRowIndexes(rows)).toEqual([2, 3, 4]);
  });

  it('looks only at the columns chosen, and at every column when none is chosen', () => {
    const rows = [['a', 1], ['a', 2], ['a', 1], ['b', 2]];
    expect(duplicateRowIndexes(rows, [0])).toEqual([1, 2]);
    expect(duplicateRowIndexes(rows, [1])).toEqual([2, 3]);
    expect(duplicateRowIndexes(rows, [0, 1])).toEqual([2]);
    expect(duplicateRowIndexes(rows, [1, 0, 1])).toEqual([2]);
    expect(duplicateRowIndexes(rows, [])).toEqual([2]);
  });

  it('tells a number from the text that spells it, and reads text without regard to case and blanks', () => {
    expect(duplicateRowIndexes([[1], ['1']])).toEqual([]);
    expect(duplicateRowIndexes([[' Ann '], ['ann']])).toEqual([1]);
    expect(duplicateRowIndexes([[true], ['TRUE']])).toEqual([]);
  });

  it('counts every blank as the same blank', () => {
    expect(duplicateRowIndexes([[null], [''], [null, 'x'], ['x'], ['x']])).toEqual([1, 4]);
  });

  it('leaves a table without rows and rows that differ alone', () => {
    expect(duplicateRowIndexes([])).toEqual([]);
    expect(duplicateRowIndexes([[1], [2], [3]])).toEqual([]);
  });

  it('reads beyond the end of a short row as a blank', () => {
    expect(duplicateRowIndexes([['a'], ['a', 'b']], [1])).toEqual([]);
    expect(duplicateRowIndexes([['a'], []], [1])).toEqual([1]);
  });
});

describe('the text cut into fields', () => {
  it('cuts at commas and keeps the empty fields', () => {
    expect(splitText('a,b,,c,', 'comma')).toEqual(['a', 'b', '', 'c', '']);
  });

  it('cuts at semicolons, at tabs and at a delimiter of the user', () => {
    expect(splitText('a;b;c', 'semicolon')).toEqual(['a', 'b', 'c']);
    expect(splitText('a\tb\tc', 'tab')).toEqual(['a', 'b', 'c']);
    expect(splitText('a::b::', 'custom', '::')).toEqual(['a', 'b', '']);
    expect(splitText('a-b', 'custom', '-')).toEqual(['a', 'b']);
  });

  it('lets many spaces count as one, and none at either end', () => {
    expect(splitText('  one   two  ', 'space')).toEqual(['one', 'two']);
    expect(splitText('one two', 'space')).toEqual(['one', 'two']);
  });

  it('leaves the text whole when the user named no delimiter', () => {
    expect(splitText('a,b', 'custom', '')).toEqual(['a,b']);
    expect(splitText('a,b', 'custom')).toEqual(['a,b']);
  });

  it('gives one empty field for an empty text', () => {
    expect(splitText('', 'comma')).toEqual(['']);
    expect(splitText('', 'space')).toEqual([]);
  });
});
