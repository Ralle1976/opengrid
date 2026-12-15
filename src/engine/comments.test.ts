import { describe, expect, it } from 'vitest';
import type { SheetMeta } from '../types/grid';
import {
  MAX_NOTE_LENGTH,
  cleanNote,
  commentAt,
  listComments,
  rangeHasComment,
  sanitizeComments,
  setComment,
} from './comments';

const blankSheet = (): SheetMeta => ({
  id: 's1',
  name: 'Sheet1',
  rows: 20,
  cols: 10,
  colWidths: {},
  styles: {},
  frozenRows: 0,
  frozenCols: 0,
  merges: [],
});

describe('the notes on the cells', () => {
  it('keeps the text of a note and the name it is signed with', () => {
    const sheet = blankSheet();
    setComment(sheet, 2, 1, { text: '  Check with finance  ', author: ' Ada ' });
    expect(commentAt(sheet, 2, 1)).toEqual({ text: 'Check with finance', author: 'Ada' });
    expect(commentAt(sheet, 5, 5)).toBeUndefined();
    expect(commentAt(undefined, 0, 0)).toBeUndefined();
  });

  it('takes a note off when nothing is left of it, and keeps nothing when none is left', () => {
    const sheet = blankSheet();
    setComment(sheet, 0, 0, { text: 'one' });
    setComment(sheet, 1, 0, { text: 'two' });
    setComment(sheet, 0, 0, { text: '   ' });
    expect(sheet.comments).toEqual({ '1:0': { text: 'two' } });
    setComment(sheet, 1, 0, undefined);
    expect(sheet.comments).toBeUndefined();
  });

  it('cuts a note that is too long for a cell, and makes nothing of what is no text', () => {
    expect(cleanNote('x'.repeat(MAX_NOTE_LENGTH + 10))).toHaveLength(MAX_NOTE_LENGTH);
    expect(cleanNote('  \n ')).toBeNull();
    expect(cleanNote(42)).toBeNull();
    expect(cleanNote(undefined)).toBeNull();
  });

  it('lists the notes from the top left to the bottom right', () => {
    const sheet = blankSheet();
    setComment(sheet, 4, 0, { text: 'late' });
    setComment(sheet, 1, 3, { text: 'far' });
    setComment(sheet, 1, 1, { text: 'near' });
    expect(listComments(sheet)).toEqual([
      { row: 1, col: 1, text: 'near' },
      { row: 1, col: 3, text: 'far' },
      { row: 4, col: 0, text: 'late' },
    ]);
    expect(listComments(undefined)).toEqual([]);
  });

  it('tells whether a range holds a note', () => {
    const sheet = blankSheet();
    setComment(sheet, 2, 2, { text: 'here' });
    expect(rangeHasComment(sheet, { minRow: 2, maxRow: 3, minCol: 0, maxCol: 2 })).toBe(true);
    expect(rangeHasComment(sheet, { minRow: 0, maxRow: 1, minCol: 0, maxCol: 9 })).toBe(false);
    expect(rangeHasComment(undefined, { minRow: 0, maxRow: 9, minCol: 0, maxCol: 9 })).toBe(false);
  });

  it('reads notes from a file or a session, and leaves out what is no note or names no cell', () => {
    const sheet = { rows: 10, cols: 5 };
    const raw = {
      '0:0': { text: 'kept', author: 'Ada' },
      '1:1': { text: '   ' },
      '2:2': 'no object',
      '3:3': { text: 7 },
      '4:9': { text: 'outside' },
      '5:0': { text: 'no author', author: '  ' },
    };
    expect(sanitizeComments(raw, sheet)).toEqual({
      '0:0': { text: 'kept', author: 'Ada' },
      '5:0': { text: 'no author' },
    });
    expect(sanitizeComments({ '0:0': { text: '' } }, sheet)).toBeUndefined();
    expect(sanitizeComments(undefined, sheet)).toBeUndefined();
  });
});
