import { keepIsEnabled } from './keepSetting';

/** The most one entry of a list may be long, as in the reference spreadsheet. */
export const MAX_ENTRY_LENGTH = 255;

// The lists the user makes belong to the browser and not to a file, the way the reference
// spreadsheet keeps them: made once, there for every workbook. A list can be taken from the
// cells of a sheet, so it is content: it is kept only while the local copy is, and goes with it.
const STORAGE_KEY = 'opengrid:sortLists';

/** The lists that come with the grid, in the language of the interface. */
export function builtInLists(locale: 'en' | 'de'): string[][] {
  return locale === 'de'
    ? [
        ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'],
        [
          'Januar',
          'Februar',
          'März',
          'April',
          'Mai',
          'Juni',
          'Juli',
          'August',
          'September',
          'Oktober',
          'November',
          'Dezember',
        ],
        ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
        ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
      ]
    : [
        ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
        [
          'January',
          'February',
          'March',
          'April',
          'May',
          'June',
          'July',
          'August',
          'September',
          'October',
          'November',
          'December',
        ],
        ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      ];
}

/**
 * The entries of a list as the user typed them, one per line: trimmed, without the
 * empty lines, and without an entry that is on the list twice - a match pays no heed
 * to case, so two spellings of one word are one entry.
 */
export function parseList(text: string): string[] {
  const entries: string[] = [];
  for (const line of text.split('\n')) {
    const entry = line.trim();
    if (entry !== '') addOnce(entries, entry);
  }
  return entries;
}

/** Appends an entry that is not on the list yet, whatever the case of its letters. */
function addOnce(entries: string[], entry: string): void {
  const known = entries.some((other) => other.toLowerCase() === entry.toLowerCase());
  if (!known) entries.push(entry);
}

/** What a list took from the cells of a range: its entries, and the cells left out. */
export interface ListFromCells {
  entries: string[];
  /** The cells that hold no text - a number, a truth value, an error - and were left out. */
  leftOut: number;
}

/**
 * The entries a list takes from the values of cells: text only, as in the reference
 * spreadsheet - a cell that holds a number, a truth value or an error is left out, for
 * a list never matches one of them in a sort. The entries are trimmed, and one that is
 * on the list twice, whatever its case, counts once.
 */
export function listFromCellValues(values: readonly unknown[]): ListFromCells {
  const entries: string[] = [];
  let leftOut = 0;
  for (const value of values) {
    if (typeof value === 'string') {
      const entry = value.trim();
      if (entry !== '') addOnce(entries, entry);
    } else if (value !== '' && value !== null && value !== undefined) {
      leftOut += 1;
    }
  }
  return { entries, leftOut };
}

/** The name of a list where there is room for its first entries only. */
export function listLabel(list: readonly string[]): string {
  const shown = list.slice(0, 3).join(', ');
  return list.length > 3 ? `${shown}, …` : shown;
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // Storage blocked: the lists last as long as the page is open.
    return null;
  }
}

// What a list is: entries that are text, not empty and not longer than the dialog takes.
const isList = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.every((entry) => typeof entry === 'string' && entry !== '' && entry.length <= MAX_ENTRY_LENGTH);

/** The lists the user made. What the storage holds in another shape is not a list. */
export function readOwnLists(): string[][] {
  // A list can be taken from the cells of a sheet, so it can hold their values.
  // Without the user's go-ahead none of it is read either.
  if (!isKeepEnabled()) return [];
  try {
    const raw = storage()?.getItem(STORAGE_KEY);
    const stored: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(stored) ? stored.filter(isList) : [];
  } catch {
    return [];
  }
}

/**
 * Keeps the lists of the user in the storage of the browser, where they are there for every
 * workbook. Says whether it took them: a full or blocked storage keeps them for this page only.
 */
export function storeOwnLists(lists: readonly (readonly string[])[]): boolean {
  // The lists can hold the values of cells; they are kept only with the user's go-ahead.
  if (!isKeepEnabled()) return false;
  try {
    const place = storage();
    if (!place) return false;
    place.setItem(STORAGE_KEY, JSON.stringify(lists));
    return true;
  } catch {
    return false;
  }
}

/** Removes the lists of the user from the storage of the browser. */
export function discardOwnLists(): void {
  // If keeping is currently enabled, do not discard the lists — the user may have
  // turned the switch back on while a wipe was pending (issue #118).
  if (!keepIsEnabled()) return;
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked; nothing of ours can be there to remove.
  }
}
