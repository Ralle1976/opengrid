// A note on a cell: the text it keeps and the name it is signed with. What the grid does
// with the note — show it beside the cell, list it in a drawer — is decided where the grid
// shows it; this file says what a sheet keeps.

import { styleKey } from './address';
import { sanitizeKeyed, setKeyed } from './cellMeta';
import type { CellComment } from '../types/comments';
import type { CellBounds, SheetMeta } from '../types/grid';

/** The name a note written in the grid is signed with; a file asks every note for an author. */
export const NOTE_AUTHOR = 'OpenGrid';

/** The longest note a cell keeps; a longer one from a file is cut, so no cell carries a whole document. */
export const MAX_NOTE_LENGTH = 4000;

/** The text of a note as a user or a file gives it, without blanks at its ends; `null` when nothing is left. */
export function cleanNote(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim().slice(0, MAX_NOTE_LENGTH);
  return trimmed ? trimmed : null;
}

/** Puts a note on a cell, or takes it off when the note has no text. */
export function setComment(sheet: SheetMeta, row: number, col: number, note: CellComment | undefined): void {
  const text = note ? cleanNote(note.text) : null;
  const author = note?.author?.trim();
  sheet.comments = setKeyed(
    sheet.comments,
    styleKey(row, col),
    text === null ? undefined : { text, ...(author ? { author } : {}) }
  );
}

export function commentAt(sheet: SheetMeta | undefined, row: number, col: number): CellComment | undefined {
  return sheet?.comments?.[styleKey(row, col)];
}

/** The notes of a sheet, from the top left to the bottom right. */
export function listComments(sheet: SheetMeta | undefined): (CellComment & { row: number; col: number })[] {
  return Object.entries(sheet?.comments ?? {})
    .map(([key, note]) => {
      const [row, col] = key.split(':').map(Number);
      return { row, col, ...note };
    })
    .sort((a, b) => a.row - b.row || a.col - b.col);
}

/** Whether a range holds a note; a paste that lays cells down over it tells the user. */
export function rangeHasComment(sheet: SheetMeta | undefined, bounds: CellBounds): boolean {
  return Object.keys(sheet?.comments ?? {}).some((key) => {
    const [row, col] = key.split(':').map(Number);
    return row >= bounds.minRow && row <= bounds.maxRow && col >= bounds.minCol && col <= bounds.maxCol;
  });
}

/** The notes a file or a saved session carries: a note without text, or on no cell of the sheet, is left out. */
export function sanitizeComments(
  raw: unknown,
  sheet: { rows: number; cols: number }
): Record<string, CellComment> | undefined {
  return sanitizeKeyed(raw, sheet, (value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const text = cleanNote((value as CellComment).text);
    if (text === null) return null;
    const author = cleanNote((value as CellComment).author);
    return author ? { text, author } : { text };
  });
}
