import { normalizeRange } from '../engine/address';
import type { SortKey } from '../engine/sort';
import type { CellRange } from '../types/grid';

/** A level that sorts by nothing: it is empty, and the levels after it do not count. */
export const NO_PLACE = -1;
export const ASCENDING = 'asc';
export const DESCENDING = 'desc';

/**
 * One level of the sort: the place whose values give the order - a column, or a row from
 * left to right - and the order the list of orders offers: ascending, descending, or a
 * custom list by its key.
 */
export interface SortLevel {
  by: number;
  order: string;
}

/** The key of a list in the order of a level: one that comes with the grid, or one the user made. */
export const builtInKey = (index: number): string => `list:b${index}`;
export const ownListKey = (index: number): string => `list:o${index}`;
/** The choice that opens the editor of the lists. No level keeps it. */
export const NEW_LIST = 'list:new';

/**
 * The entries of the list a level's order names. An order that is no list has none, and
 * neither has the list that is gone: the level then sorts ascending.
 */
export function listOf(
  order: string,
  builtIn: readonly (readonly string[])[],
  own: readonly (readonly string[])[]
): string[] | undefined {
  const key = /^list:([bo])(\d+)$/.exec(order);
  if (!key) return undefined;
  const list = (key[1] === 'b' ? builtIn : own)[Number(key[2])];
  return list ? [...list] : undefined;
}

/** The keys of the sort: one per level that sorts by something, up to the first that does not. */
export function keysOf(
  levels: readonly SortLevel[],
  builtIn: readonly (readonly string[])[],
  own: readonly (readonly string[])[]
): SortKey[] {
  const keys: SortKey[] = [];
  for (const level of levels) {
    if (level.by < 0) break;
    const list = listOf(level.order, builtIn, own);
    // A list has its own order; the two ways up and down do not apply to it.
    keys.push(
      list
        ? { by: level.by, direction: ASCENDING, list }
        : { by: level.by, direction: level.order === DESCENDING ? 'desc' : 'asc' }
    );
  }
  return keys;
}

/** The places of a range a level can sort by: its columns, or its rows from left to right. */
export function placesOf(range: CellRange, across: boolean): number[] {
  const bounds = normalizeRange(range);
  const min = across ? bounds.minRow : bounds.minCol;
  const max = across ? bounds.maxRow : bounds.maxCol;
  return Array.from({ length: max - min + 1 }, (_, index) => min + index);
}

/**
 * The levels after one of them changed. A level that sorts by nothing ends the sort - the
 * levels after it are empty too - and a place another level has is swapped with this one.
 */
export function patchLevel(
  levels: readonly SortLevel[],
  index: number,
  patch: Partial<SortLevel>
): SortLevel[] {
  const before = levels[index].by;
  return levels.map((level, i) => {
    if (i === index) return { ...level, ...patch };
    if (patch.by === NO_PLACE && i > index) return { ...level, by: NO_PLACE };
    const swapped = patch.by !== undefined && patch.by >= 0 && level.by === patch.by;
    return swapped ? { ...level, by: before } : level;
  });
}

/**
 * The levels after the list the user made of a number is gone: a level that sorted by it
 * sorts ascending, and the lists after it move up a number.
 */
export function withoutOwnList(levels: readonly SortLevel[], gone: number): SortLevel[] {
  return levels.map((level) => {
    const key = /^list:o(\d+)$/.exec(level.order);
    if (!key) return level;
    const index = Number(key[1]);
    if (index === gone) return { ...level, order: ASCENDING };
    return index > gone ? { ...level, order: ownListKey(index - 1) } : level;
  });
}
