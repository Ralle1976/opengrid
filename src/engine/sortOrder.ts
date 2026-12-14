import { isFormulaErrorValue } from './address';
import type { SortDirection, SortKey } from './sort';

// Ascending order: numbers, then text, then booleans, then errors, then empty cells.
// The category order is fixed in both directions; only comparisons inside a category reverse.
const CATEGORY_EMPTY = 4;

// Text follows the alphabet of the English locale: a case-insensitive order, an accented
// letter with its base letter, and the same on every machine. A collator without a locale
// falls back to the language of the machine, which would order a sheet differently there.
const TEXT_ORDER = new Intl.Collator('en', { sensitivity: 'accent' });
// A sort that tells case apart orders the lower-case letter first and the capital right
// after it - a A b B - the way the reference spreadsheet does.
const TEXT_ORDER_CASE = new Intl.Collator('en', { sensitivity: 'variant' });

export function sortCategory(val: unknown): number {
  if (val === null || val === undefined || val === '') return CATEGORY_EMPTY;
  if (typeof val === 'number') return 0;
  if (typeof val === 'boolean') return 2;
  if (isFormulaErrorValue(val)) return 3;
  // The grid shows a literal '#…' text as an error too, so it sorts like one.
  if (typeof val === 'string' && val.startsWith('#')) return 3;
  return 1;
}

/**
 * The place of a value on a list, by the spelling of its text whatever its case; a
 * number, an error, an empty cell and a text that is not on the list have none.
 */
function listRank(value: unknown, list: ReadonlyMap<string, number>): number | undefined {
  if (typeof value !== 'string' || value === '' || sortCategory(value) === 3) return undefined;
  return list.get(value.toLowerCase());
}

/** How two values stand on a list: its entries first in the order of the list. `null` when neither is on it. */
function byList(
  a: unknown,
  b: unknown,
  direction: SortDirection,
  list: ReadonlyMap<string, number>
): number | null {
  const placeA = listRank(a, list);
  const placeB = listRank(b, list);
  if (placeA === undefined && placeB === undefined) return null;
  if (placeA === undefined) return 1;
  if (placeB === undefined) return -1;
  return (direction === 'desc' ? -1 : 1) * (placeA - placeB);
}

function withinCategory(a: unknown, b: unknown, direction: SortDirection, caseSensitive: boolean): number {
  const factor = direction === 'desc' ? -1 : 1;
  if (typeof a === 'number' && typeof b === 'number') return factor * (a - b);
  if (typeof a === 'boolean' && typeof b === 'boolean') {
    return factor * (Number(a) - Number(b));
  }
  const order = caseSensitive ? TEXT_ORDER_CASE : TEXT_ORDER;
  return factor * order.compare(String(a), String(b));
}

/**
 * How two values stand to each other in a sort. The values on a custom list come
 * before the rest, in the order of the list; a descending order turns that order around.
 *
 * Errors tie, so a stable sort keeps them in their original relative order.
 */
export function compareForSort(
  a: unknown,
  b: unknown,
  direction: SortDirection,
  caseSensitive = false,
  list?: ReadonlyMap<string, number>
): number {
  if (list) {
    const onList = byList(a, b, direction, list);
    if (onList !== null) return onList;
  }
  const ca = sortCategory(a);
  const cb = sortCategory(b);
  if (ca !== cb) return ca - cb;
  if (ca === CATEGORY_EMPTY || ca === 3) return 0;
  return withinCategory(a, b, direction, caseSensitive);
}

/**
 * The places of the entries of a list by their spelling, whatever their case and the
 * blanks around them. An entry that comes twice counts once, at its first place.
 */
export function listOrder(list: readonly string[]): Map<string, number> {
  const order = new Map<string, number>();
  list.forEach((entry, index) => {
    const spelled = entry.trim().toLowerCase();
    if (spelled !== '' && !order.has(spelled)) order.set(spelled, index);
  });
  return order;
}

/**
 * The positions the moving lines are read in, as indices into the block below its
 * header. Each key decides in turn; lines that tie on every key keep their order.
 */
export function planSortOrder(
  keyValues: readonly unknown[][],
  keys: readonly SortKey[],
  caseSensitive = false
): number[] {
  const lists = keys.map((key) => (key.list ? listOrder(key.list) : undefined));
  return keyValues
    .map((_, index) => index)
    .sort((a, b) => {
      for (let level = 0; level < keys.length; level++) {
        const result = compareForSort(
          keyValues[a][level],
          keyValues[b][level],
          keys[level].direction,
          caseSensitive,
          lists[level]
        );
        if (result !== 0) return result;
      }
      return 0;
    });
}
