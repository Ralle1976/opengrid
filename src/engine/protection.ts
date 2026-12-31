// The lock of a sheet. A locked sheet keeps what its cells hold and where they stand: no
// value is written into a locked cell, no row or column moves, no line is sorted. The
// look, the notes, the links and the rules may still change. Every cell is locked until
// its style opens it.

import { styleKey } from './address';
import type { CellBounds, CellStyle, SheetMeta, SheetProtection } from '../types/grid';

/** What a write into a locked cell is refused with; the grid shows the refusal in the words of its language. */
export class ProtectedSheetError extends Error {
  constructor() {
    super('This sheet is protected. Take the protection off to change its cells.');
    this.name = 'ProtectedSheetError';
  }
}

export function isProtected(sheet: SheetMeta | undefined): boolean {
  return sheet?.protection?.enabled === true;
}

/** Whether a value may be written into the cell: an open sheet lets every cell take one. */
export function cellIsLocked(sheet: SheetMeta | undefined, row: number, col: number): boolean {
  return sheet?.protection?.enabled === true && sheet.styles[styleKey(row, col)]?.locked !== false;
}

/**
 * Refuses a write over a range when a locked cell lies in it. Only the cells the style
 * opened are counted, so a range as large as a sheet costs no more than its styled cells.
 */
export function assertOpen(sheet: SheetMeta | undefined, bounds: CellBounds): void {
  if (!sheet?.protection?.enabled) return;
  let open = 0;
  for (const [key, style] of Object.entries(sheet.styles)) {
    if (style.locked !== false || !inRange(key, bounds)) continue;
    open += 1;
  }
  const cells = (bounds.maxRow - bounds.minRow + 1) * (bounds.maxCol - bounds.minCol + 1);
  if (open < cells) throw new ProtectedSheetError();
}

function inRange(key: string, bounds: CellBounds): boolean {
  const [row, col] = key.split(':').map(Number);
  return row >= bounds.minRow && row <= bounds.maxRow && col >= bounds.minCol && col <= bounds.maxCol;
}

/**
 * Writes the look of a copy into a cell of a locked sheet. The lock of the cell stays what it was,
 * whichever cells the copy came from: a paste of the look never opens a cell and never closes one.
 * The lock of a cell changes through the format of the cell alone, a step the user takes on purpose.
 */
export function setLookUnderLock(sheet: SheetMeta, key: string, look: CellStyle | undefined): void {
  const lock = sheet.styles[key]?.locked;
  if (lock === undefined) {
    if (!look) {
      delete sheet.styles[key];
      return;
    }
    const without = { ...look };
    delete without.locked;
    sheet.styles[key] = without;
    return;
  }
  sheet.styles[key] = { ...look, locked: lock };
}

/** Locks the sheet, or opens it again; the lock of each cell stays as its style says. */
export function setProtection(sheet: SheetMeta, protection: SheetProtection | undefined): void {
  sheet.protection = protection?.enabled ? { enabled: true } : undefined;
}

/** The lock as a file or a saved session carries it; only a lock that is on counts. */
export function sanitizeProtection(raw: unknown): SheetProtection | undefined {
  return !!raw && typeof raw === 'object' && (raw as SheetProtection).enabled === true
    ? { enabled: true }
    : undefined;
}
