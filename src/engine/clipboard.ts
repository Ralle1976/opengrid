import type { HyperFormula } from 'hyperformula';
import { normalizeRange, parseUserInput, styleKey } from './address';
import { toCanonicalFormula, type FormulaLocale } from './formulaLocale';
import { mergesWithin } from './mergeCarry';
import { rangeTouchesMerge } from './merges';
import type { CellComment, CellHyperlink, CellRange, CellStyle, MergeRect, SheetMeta } from '../types/grid';
import type { CellContent } from './history';

/**
 * The clipboard of the grid.
 *
 * A range leaves the grid twice: as the tab separated text the system clipboard
 * takes, so that other programs can read it, and as a payload that keeps what only
 * the grid knows - the formulas of the cells and the look of the cells. A paste
 * inside the grid uses the payload, so a formula stays a formula and moves its
 * references the way a spreadsheet moves them.
 */

/** One cell of the clipboard: its content as the workbook stores it, its look, and what it carries. */
export interface ClipboardCell {
  /** The formula of the cell, or the value it holds. */
  raw: CellContent;
  /** What a formula has come to, so that a paste of values has one to write. */
  value?: CellContent;
  /** The look of the cell, so a paste brings the format with it. */
  style?: CellStyle;
  /** The link of the cell; it lands with a paste, the way the look does. */
  link?: CellHyperlink;
  /** The note of the cell; only a move carries it, the way a spreadsheet keeps its notes. */
  note?: CellComment;
}

/** What a copy holds: the cells, their shape, and where they came from. */
export interface ClipboardPayload {
  rows: number;
  cols: number;
  /** The cell the copy started at, so a paste knows how far it travels. */
  origin: { row: number; col: number };
  /**
   * The sheet row each kept row came from, set only when rows were left out. A paste
   * moves every formula by the distance its cell really traveled, so a formula that
   * read its own row reads its own row again after the paste.
   */
  originRows?: number[];
  cells: ClipboardCell[][];
  /**
   * The merged blocks the copy holds whole, counted from the copy's top left corner.
   * Only blocks that lie complete in the range with none of their rows hidden are kept,
   * so a cut of a merged block carries the merge along and a move can land it whole.
   * A paste of a copy lays no merge down; only the move of a cut does.
   */
  merges?: MergeRect[];
}

/** What the grid holds in its clipboard, as far as the interface needs to know. */
export interface ClipboardInfo {
  /** How many rows and columns the copy has. */
  rows: number;
  cols: number;
  /** Whether the copy carries a look that can be pasted on its own. */
  hasFormats: boolean;
}

/** The rows a pasted text is written as; a trailing line break does not add a row. */
export function splitPasteLines(tsvText: string): string[] {
  const lines = tsvText.replace(/\r\n/g, '\n').split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

/**
 * Writes a pasted table into the sheet. The sheet has to grow to hold it, which the
 * `grow` callback does - it refuses the write when the limits would break. A paste over
 * a merged cell is refused, because Excel refuses it too.
 */
export function pasteBlockInto(
  hf: HyperFormula,
  sheetId: number,
  sheet: SheetMeta | undefined,
  startRow: number,
  startCol: number,
  tsvText: string,
  grow: (rows: number, cols: number) => void,
  locale: FormulaLocale = 'en'
): void {
  const lines = splitPasteLines(tsvText);
  if (lines.length === 0) return;
  // Formulas a pasted table carries are canonicalized like typed input, so
  // a German paste behaves like a German typing session.
  const block = lines.map((line) =>
    line.split('\t').map((cell) => parseUserInput(toCanonicalFormula(cell, locale), locale))
  );
  const width = block.reduce((widest, row) => Math.max(widest, row.length), 0);
  if (sheet) {
    const landing = rangeTouchesMerge(sheet.merges, {
      minRow: startRow,
      maxRow: startRow + block.length - 1,
      minCol: startCol,
      maxCol: startCol + width - 1,
    });
    if (landing) {
      throw new Error('Pasting over a merged cell is not supported. Unmerge it first.');
    }
  }
  grow(startRow + block.length, startCol + width);
  hf.setCellContents({ sheet: sheetId, row: startRow, col: startCol }, block);
}

/**
 * The text of a range, tab separated and line separated, the way the clipboard takes it.
 * A row the filter hides is left out: a copy holds the rows the user sees.
 */
export function copyRangeAsTsvText(
  hf: HyperFormula,
  sheetId: number,
  range: CellRange,
  hiddenRows: ReadonlySet<number> = new Set()
): string {
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
  const rows: string[] = [];
  for (let r = minRow; r <= maxRow; r++) {
    if (hiddenRows.has(r)) continue;
    const cols: string[] = [];
    for (let c = minCol; c <= maxCol; c++) {
      const val = hf.getCellValue({ sheet: sheetId, row: r, col: c });
      if (val === null || val === undefined) {
        cols.push('');
      } else if (typeof val === 'object' && 'value' in val) {
        cols.push(String(val.value));
      } else {
        cols.push(String(val));
      }
    }
    rows.push(cols.join('\t'));
  }
  return rows.join('\n');
}

/** What a cell comes to: the value a formula has, an error written out as its text. */
function valueOf(hf: HyperFormula, sheetId: number, row: number, col: number): CellContent {
  const value = hf.getCellValue({ sheet: sheetId, row, col });
  if (value === null || value === undefined) return null;
  if (typeof value === 'object') {
    const detail = (value as { value?: unknown }).value;
    return typeof detail === 'string' ? detail : String(detail ?? '');
  }
  return value as CellContent;
}

/**
 * What a copy of a range holds: the content of every cell, formula or value, and the
 * look of the cell. The formulas are kept in the canonical spelling, and a formula
 * brings the value it has come to, so that a paste of values has one to write.
 *
 * A row the filter hides, or that is hidden by hand, is left out, the way the text of
 * a copy is: a paste of the payload lays out the rows the user saw, not the shape the
 * source range had.
 */
export function capturePayload(
  hf: HyperFormula,
  sheetId: number,
  sheet: SheetMeta | undefined,
  range: CellRange,
  hiddenRows: ReadonlySet<number> = new Set()
): ClipboardPayload {
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
  const cells: ClipboardCell[][] = [];
  const keptRows: number[] = [];
  for (let r = minRow; r <= maxRow; r++) {
    if (hiddenRows.has(r)) continue;
    keptRows.push(r);
    const row: ClipboardCell[] = [];
    for (let c = minCol; c <= maxCol; c++) {
      const serialized = hf.getCellSerialized({ sheet: sheetId, row: r, col: c });
      const isFormula = typeof serialized === 'string' && serialized.startsWith('=');
      const raw: CellContent =
        serialized === null || serialized === undefined
          ? null
          : isFormula
            ? toCanonicalFormula(serialized)
            : serialized;
      const style = sheet?.styles[styleKey(r, c)];
      const cell: ClipboardCell = isFormula ? { raw, value: valueOf(hf, sheetId, r, c) } : { raw };
      if (style) cell.style = { ...style };
      const link = sheet?.hyperlinks?.[styleKey(r, c)];
      if (link) cell.link = { ...link };
      const note = sheet?.comments?.[styleKey(r, c)];
      if (note) cell.note = { ...note };
      row.push(cell);
    }
    cells.push(row);
  }
  const payload: ClipboardPayload = {
    rows: cells.length,
    cols: maxCol - minCol + 1,
    origin: { row: minRow, col: minCol },
    cells,
  };
  // With rows left out the payload rows no longer sit where they came from; the paste
  // reads where each of them really stood.
  if (keptRows.length !== maxRow - minRow + 1) payload.originRows = keptRows;
  // The merged blocks the copy holds whole, in the copy's own coordinates: a cut of a
  // merged block carries the merge along, and the move lands it at the target whole.
  const localMerges = mergesWithin(sheet?.merges, { minRow, maxRow, minCol, maxCol }, new Set(keptRows));
  if (localMerges.length > 0) {
    payload.merges = localMerges.map((rect) => ({
      minRow: keptRows.indexOf(rect.minRow),
      maxRow: keptRows.indexOf(rect.maxRow),
      minCol: rect.minCol - minCol,
      maxCol: rect.maxCol - minCol,
    }));
  }
  return payload;
}
