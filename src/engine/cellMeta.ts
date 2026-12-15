// What single cells carry besides their look — a note, a link — stands under the key of
// its cell, the way the styles do. So it moves the same way when rows and columns are
// inserted or taken away, and a file or a saved session hands it over under those keys.

import { styleKey } from './address';
import type { CellBounds } from '../types/grid';
import type { StructureAxis, StructureOp } from './structure';

/** A record keyed "row:col", the way a sheet keeps what belongs to one cell. */
export type Keyed<T> = Record<string, T>;

const inBounds = (key: string, bounds: CellBounds): boolean => {
  const [row, col] = key.split(':').map(Number);
  return row >= bounds.minRow && row <= bounds.maxRow && col >= bounds.minCol && col <= bounds.maxCol;
};

/**
 * The entries after rows or columns were inserted or deleted: an entry on a line that
 * was taken away goes with it, the others move the way their cells do. Nothing is given
 * back when nothing is left.
 */
export function shiftKeyed<T>(
  record: Keyed<T> | undefined,
  axis: StructureAxis,
  at: number,
  count: number,
  op: StructureOp
): Keyed<T> | undefined {
  if (!record) return undefined;
  const next: Keyed<T> = {};
  for (const [key, value] of Object.entries(record)) {
    const [rawRow, rawCol] = key.split(':');
    let row = Number(rawRow);
    let col = Number(rawCol);
    const index = axis === 'row' ? row : col;
    if (op === 'delete' && index >= at && index < at + count) continue;
    if (op === 'insert' && index >= at) {
      if (axis === 'row') row += count;
      else col += count;
    } else if (op === 'delete' && index >= at + count) {
      if (axis === 'row') row -= count;
      else col -= count;
    }
    next[styleKey(row, col)] = value;
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

/**
 * Where a line lands once the lines in `gone` - named from the smallest on - were taken
 * away: -1 when the line itself was among them.
 */
export function placeAfterRemoval(gone: readonly number[], line: number): number {
  let low = 0;
  let high = gone.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (gone[mid] < line) low = mid + 1;
    else high = mid;
  }
  return gone[low] === line ? -1 : line - low;
}

/**
 * The entries after lines were taken away at many places in one go; `gone` names them from
 * the smallest on, the way `placeAfterRemoval` reads it. An entry on a line that went goes
 * with it, the others move down by the number of lines that went before them.
 */
export function removeKeyedLines<T>(
  record: Keyed<T> | undefined,
  axis: StructureAxis,
  gone: readonly number[]
): Keyed<T> | undefined {
  if (!record || gone.length === 0) return record;
  const next: Keyed<T> = {};
  for (const [key, value] of Object.entries(record)) {
    const [rawRow, rawCol] = key.split(':');
    let row = Number(rawRow);
    let col = Number(rawCol);
    const landed = placeAfterRemoval(gone, axis === 'row' ? row : col);
    if (landed < 0) continue;
    if (axis === 'row') row = landed;
    else col = landed;
    next[styleKey(row, col)] = value;
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

/** Puts an entry under a cell's key, or takes it off. Nothing is given back when nothing is left. */
export function setKeyed<T>(
  record: Keyed<T> | undefined,
  key: string,
  value: T | undefined
): Keyed<T> | undefined {
  const next = { ...(record ?? {}) };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return Object.keys(next).length > 0 ? next : undefined;
}

/** A block of lines of a sheet - its rows, or its columns from left to right - between two places across. */
export interface LineBlock {
  firstLine: number;
  lastLine: number;
  minPlace: number;
  maxPlace: number;
}

/**
 * Takes every entry of a range off; the rows in `skipRows` keep theirs, the way a move
 * leaves the rows standing that its copy did not bring. The record itself comes back
 * when none stood there.
 */
export function clearKeyed<T>(
  record: Keyed<T> | undefined,
  bounds: CellBounds,
  skipRows?: ReadonlySet<number>
): Keyed<T> | undefined {
  if (!record) return undefined;
  const hit = (key: string): boolean => {
    const row = Number(key.split(':')[0]);
    return !skipRows?.has(row) && inBounds(key, bounds);
  };
  if (!Object.keys(record).some(hit)) return record;
  const next: Keyed<T> = {};
  for (const [key, value] of Object.entries(record)) {
    if (!hit(key)) next[key] = value;
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

/**
 * The entries of a block after its lines changed places: `order` names, for every line
 * of the block from its first on, the line that stood there before, counted from the
 * block's first line; a line that no older line came to is emptied. `across` reads a
 * block sorted from left to right, where a line is a column. What lies outside the
 * block stands still.
 */
export function moveKeyedLines<T>(
  record: Keyed<T> | undefined,
  block: LineBlock,
  order: readonly number[],
  across = false
): Keyed<T> | undefined {
  if (!record) return undefined;
  const keyOf = (line: number, place: number) => (across ? styleKey(place, line) : styleKey(line, place));
  const inside = (key: string): boolean => {
    const [first, second] = key.split(':').map(Number);
    const line = across ? second : first;
    const place = across ? first : second;
    return (
      line >= block.firstLine && line <= block.lastLine && place >= block.minPlace && place <= block.maxPlace
    );
  };
  const next: Keyed<T> = {};
  for (const [key, value] of Object.entries(record)) {
    if (!inside(key)) next[key] = value;
  }
  order.forEach((stood, index) => {
    for (let place = block.minPlace; place <= block.maxPlace; place++) {
      const value = record[keyOf(block.firstLine + stood, place)];
      if (value !== undefined) next[keyOf(block.firstLine + index, place)] = value;
    }
  });
  return Object.keys(next).length > 0 ? next : undefined;
}

/**
 * A cell-keyed record as a file or a saved session carries it. An entry whose key names
 * no cell of the sheet is left out, and so is one `usable` makes nothing of.
 */
export function sanitizeKeyed<T>(
  raw: unknown,
  sheet: { rows: number; cols: number },
  usable: (value: unknown) => T | null
): Keyed<T> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const clean: Keyed<T> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d+:\d+$/.test(key)) continue;
    const [row, col] = key.split(':').map(Number);
    if (row >= sheet.rows || col >= sheet.cols) continue;
    const kept = usable(value);
    if (kept !== null) clean[key] = kept;
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}
