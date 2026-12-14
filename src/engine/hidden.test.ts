import { describe, expect, it } from 'vitest';
import {
  hiddenBeside,
  hiddenRunsAfter,
  hidesEverything,
  sanitizeHidden,
  setHiddenIndices,
  shiftHidden,
  visibleCountOf,
} from './hidden';

describe('sanitizeHidden', () => {
  it('keeps the whole numbers inside the sheet, sorted and without duplicates', () => {
    expect(sanitizeHidden([5, 1, 5, 2], 10)).toEqual([1, 2, 5]);
  });

  it('drops indices outside the sheet and things that are no index', () => {
    expect(sanitizeHidden([-1, 1.5, '3', 10, 9], 10)).toEqual([9]);
  });

  it('answers undefined for nothing, an empty list and a list the sheet emptied', () => {
    expect(sanitizeHidden(undefined, 10)).toBeUndefined();
    expect(sanitizeHidden([], 10)).toBeUndefined();
    expect(sanitizeHidden([99], 10)).toBeUndefined();
  });
});

describe('setHiddenIndices', () => {
  it('adds and removes indices and sorts the list again', () => {
    expect(setHiddenIndices(undefined, [3, 1], true, 10, 'row')).toEqual([1, 3]);
    expect(setHiddenIndices([1, 3], [3], false, 10, 'row')).toEqual([1]);
    expect(setHiddenIndices([1], [1], false, 10, 'column')).toBeUndefined();
  });

  it('skips indices outside the sheet', () => {
    expect(setHiddenIndices(undefined, [-1, 10, 4], true, 10, 'row')).toEqual([4]);
  });

  it('refuses to hide the last visible row and column', () => {
    expect(() => setHiddenIndices([0, 1], [2], true, 3, 'row')).toThrow(
      'The last visible row stays. Unhide a row first.'
    );
    expect(() => setHiddenIndices([0, 1], [2], true, 3, 'column')).toThrow(
      'The last visible column stays. Unhide a column first.'
    );
  });

  it('lets a span be hidden while another one stays visible', () => {
    expect(setHiddenIndices([0], [1], true, 3, 'row')).toEqual([0, 1]);
  });
});

describe('shiftHidden', () => {
  const list = [2, 5, 7];

  it('moves every index from the insert point behind the new ones', () => {
    expect(shiftHidden(list, 3, 2, 'insert')).toEqual([2, 7, 9]);
    expect(shiftHidden(list, 0, 1, 'insert')).toEqual([3, 6, 8]);
    expect(shiftHidden(list, 7, 4, 'insert')).toEqual([2, 5, 11]);
  });

  it('takes the deleted ones away and pulls the ones behind up', () => {
    expect(shiftHidden(list, 1, 2, 'delete')).toEqual([3, 5]);
    expect(shiftHidden(list, 7, 3, 'delete')).toEqual([2, 5]);
  });

  it('answers undefined for nothing, an empty list and a list the delete emptied', () => {
    expect(shiftHidden(undefined, 0, 1, 'insert')).toBeUndefined();
    expect(shiftHidden([], 0, 1, 'delete')).toBeUndefined();
    expect(shiftHidden([2, 3], 2, 2, 'delete')).toBeUndefined();
  });
});

describe('visibleCountOf', () => {
  it('counts the indices of the bounds the set does not hold', () => {
    expect(visibleCountOf({ minRow: 0, maxRow: 4, minCol: 0, maxCol: 2 }, new Set([1, 3]))).toBe(3);
    expect(visibleCountOf({ minRow: 2, maxRow: 6, minCol: 1, maxCol: 1 }, new Set([0, 1, 2]))).toBe(4);
  });
});

describe('hiddenRunsAfter', () => {
  it('groups consecutive indices and names the visible one in front', () => {
    expect(hiddenRunsAfter(new Set([1, 2, 5, 8, 9]), 9)).toEqual([
      { before: 0, from: 1, to: 2 },
      { before: 4, from: 5, to: 5 },
      { before: 7, from: 8, to: 9 },
    ]);
  });

  it('lets a run start at the first index, where no header stands in front', () => {
    expect(hiddenRunsAfter(new Set([0, 1]), 3)).toEqual([{ before: -1, from: 0, to: 1 }]);
    expect(hiddenRunsAfter(new Set(), 3)).toEqual([]);
    expect(hiddenRunsAfter(new Set([3]), 3)).toEqual([{ before: 2, from: 3, to: 3 }]);
  });
});

describe('hiddenBeside', () => {
  it('answers the run that ends in front of a head and the one that begins behind it', () => {
    expect(hiddenBeside([0, 1, 5], 2)).toEqual([0, 1]);
    expect(hiddenBeside([0, 1, 5], 4)).toEqual([5]);
    expect(hiddenBeside([1, 3, 4], 2)).toEqual([1, 3, 4]);
  });

  it('answers nothing for a head with no hidden neighbour', () => {
    expect(hiddenBeside([0, 1, 5], 3)).toEqual([]);
    expect(hiddenBeside([], 0)).toEqual([]);
    expect(hiddenBeside(undefined, 0)).toEqual([]);
  });

  it('answers nothing for a head that is hidden itself', () => {
    expect(hiddenBeside([2, 3], 2)).toEqual([]);
  });
});

describe('hidesEverything', () => {
  it('is true only when every index is hidden or inside the span', () => {
    expect(hidesEverything({ from: 2, to: 4 }, new Set([0, 1]), 5)).toBe(true);
    expect(hidesEverything({ from: 2, to: 4 }, new Set([0]), 5)).toBe(false);
    expect(hidesEverything({ from: 0, to: 4 }, new Set(), 5)).toBe(true);
    expect(hidesEverything({ from: 0, to: 0 }, new Set(), 0)).toBe(false);
  });
});
