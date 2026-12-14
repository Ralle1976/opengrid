import { describe, expect, it } from 'vitest';
import type { CellRange } from '../types/grid';
import {
  ASCENDING,
  DESCENDING,
  NO_PLACE,
  builtInKey,
  keysOf,
  listOf,
  ownListKey,
  patchLevel,
  placesOf,
  withoutOwnList,
  type SortLevel,
} from './sortLevels';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr'];
const OWN = [['Low', 'Mid', 'High']];
/** Rows 3 to 5, columns B to F, as a user may type them: the end before the start. */
const range: CellRange = { start: { row: 4, col: 5 }, end: { row: 2, col: 1 } };
const level = (by: number, order = ASCENDING): SortLevel => ({ by, order });
const places = (levels: SortLevel[]): number[] => levels.map((each) => each.by);

describe('the levels of the sort', () => {
  it('names the entries of a list by its key, and nothing by a key that is none', () => {
    const months = listOf(builtInKey(0), [MONTHS], OWN);
    expect(months).toEqual(MONTHS);
    // The sort may change its list; the one that came with the key stays as it is.
    expect(months).not.toBe(MONTHS);
    expect(listOf(ownListKey(0), [MONTHS], OWN)).toEqual(['Low', 'Mid', 'High']);
    expect(listOf(ownListKey(3), [MONTHS], OWN)).toBeUndefined();
    expect(listOf('asc', [MONTHS], OWN)).toBeUndefined();
    // A key that only looks like one names no list: not the first one by accident.
    expect(listOf('list:b', [MONTHS], OWN)).toBeUndefined();
    expect(listOf('list:x0', [MONTHS], OWN)).toBeUndefined();
  });

  it('makes the keys of the sort up to the first level that sorts by nothing', () => {
    expect(keysOf([level(1), level(3, DESCENDING), level(NO_PLACE), level(0)], [], OWN)).toEqual([
      { by: 1, direction: 'asc' },
      { by: 3, direction: 'desc' },
    ]);
    // A list has its own order; the two ways up and down do not apply to it.
    expect(keysOf([level(1, builtInKey(0))], [MONTHS], OWN)).toEqual([
      { by: 1, direction: 'asc', list: MONTHS },
    ]);
    // The list a level names is gone: the level sorts ascending.
    expect(keysOf([level(1, ownListKey(9))], [MONTHS], OWN)).toEqual([{ by: 1, direction: 'asc' }]);
    expect(keysOf([level(NO_PLACE), level(2)], [MONTHS], OWN)).toEqual([]);
  });

  it('lists the places of a range: its columns, or its rows from left to right', () => {
    expect(placesOf(range, false)).toEqual([1, 2, 3, 4, 5]);
    expect(placesOf(range, true)).toEqual([2, 3, 4]);
  });

  it('empties the levels after one that sorts by nothing, and swaps a place two levels share', () => {
    const emptied = patchLevel([level(0), level(1), level(2, DESCENDING)], 1, { by: NO_PLACE });
    expect(places(emptied)).toEqual([0, NO_PLACE, NO_PLACE]);
    // The order a level had stays with it while it waits.
    expect(emptied[2].order).toBe('desc');

    const swapped = patchLevel([level(0), level(1, DESCENDING), level(2)], 2, { by: 0 });
    expect(swapped).toEqual([level(2), level(1, DESCENDING), level(0)]);
  });

  it('lets the levels go on sorting when a list of the user is gone', () => {
    const levels = [
      level(0, ownListKey(0)),
      level(1, ownListKey(2)),
      level(2, ownListKey(1)),
      level(3, builtInKey(1)),
    ];
    expect(withoutOwnList(levels, 1)).toEqual([
      level(0, ownListKey(0)),
      level(1, ownListKey(1)),
      level(2, ASCENDING),
      level(3, builtInKey(1)),
    ]);
  });
});
