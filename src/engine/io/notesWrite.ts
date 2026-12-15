import * as XLSX from 'xlsx';
import { NOTE_AUTHOR } from '../comments';
import type { SheetMeta } from '../../types/grid';

/**
 * Puts the notes and the links of a sheet onto the cells the library writes from. A
 * cell that carries only a note or a link gets a cell of its own, for the library
 * writes an element for a cell it knows and nothing for a hole. A note goes in with its
 * box closed - the library writes every box as always visible, where the grid shows a
 * marker in the corner of the cell.
 */

/**
 * What such a cell takes. The spreadsheet format keeps an empty cell that names a
 * format; the text document drops an empty cell together with what it carries, so
 * there a cell of empty text stands in.
 */
const stubFor = (format: 'xlsx' | 'ods'): XLSX.CellObject =>
  format === 'xlsx' ? { t: 'z', z: 'General' } : { t: 's', v: '' };

export function attachNotesAndLinks(
  ws: XLSX.WorkSheet,
  meta: SheetMeta,
  format: 'xlsx' | 'ods'
): void {
  const notes = Object.entries(meta.comments ?? {});
  const links = Object.entries(meta.hyperlinks ?? {});
  if (notes.length === 0 && links.length === 0) return;

  const range = ws['!ref']
    ? XLSX.utils.decode_range(ws['!ref'])
    : { s: { r: 0, c: 0 }, e: { r: 0, c: 0 } };
  const cellAt = (key: string): XLSX.CellObject | null => {
    const [row, col] = key.split(':').map(Number);
    if (!Number.isInteger(row) || !Number.isInteger(col)) return null;
    const address = XLSX.utils.encode_cell({ r: row, c: col });
    const existing = ws[address];
    if (existing) return existing;
    range.e.r = Math.max(range.e.r, row);
    range.e.c = Math.max(range.e.c, col);
    ws[address] = stubFor(format);
    return ws[address];
  };
  for (const [key, note] of notes) {
    const cell = cellAt(key);
    if (cell) cell.c = Object.assign([{ a: note.author ?? NOTE_AUTHOR, t: note.text }], { hidden: true });
  }
  for (const [key, link] of links) {
    const cell = cellAt(key);
    if (cell) cell.l = { Target: link.target, ...(link.tooltip ? { Tooltip: link.tooltip } : {}) };
  }
  ws['!ref'] = XLSX.utils.encode_range(range);
  // The notes of the spreadsheet format travel with a drawing of their own; the library writes it when asked.
  if (format === 'xlsx' && notes.length > 0) ws['!legacy'] = true;
}
