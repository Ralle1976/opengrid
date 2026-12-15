import type { HyperFormula } from 'hyperformula';
import { normalizeRange, styleKey } from './address';
import { clearKeyed } from './cellMeta';
import { capturePayload, type ClipboardPayload } from './clipboard';
import { clearSheetRange } from './clearRange';
import { sameRect } from './mergeCarry';
import type { PasteRequest } from './paste';
import type { CellBounds, CellRange, MergeRect, SheetMeta } from '../types/grid';

/**
 * What a move leaves of its source.
 *
 * A cut that waits for its paste is a move: once the copy has landed, the source
 * stands the way a spreadsheet leaves a moved range - without content and without
 * look. The landing is written first, so a refused landing leaves the source standing.
 *
 * The landing can reach into the source: a block that moves one column sideways lands
 * partly on itself. So the source is emptied as if it had been emptied before the copy
 * landed. What the landing wrote over keeps the aspect it brought and loses the other.
 */

/**
 * The parts of a range that lie outside a hole: up to four strips that together cover
 * the range without the hole. A hole that lies beside the range leaves all of it: the
 * cells between a source and its landing are nobody's to take.
 */
function around(range: CellBounds, hole: CellBounds): CellRange[] {
  // The part of the hole that lies inside the range.
  const top = Math.max(range.minRow, hole.minRow);
  const bottom = Math.min(range.maxRow, hole.maxRow);
  const left = Math.max(range.minCol, hole.minCol);
  const right = Math.min(range.maxCol, hole.maxCol);
  if (top > bottom || left > right) {
    return [{ start: { row: range.minRow, col: range.minCol }, end: { row: range.maxRow, col: range.maxCol } }];
  }
  const strips: CellRange[] = [];
  const add = (minRow: number, minCol: number, maxRow: number, maxCol: number) => {
    if (minRow > maxRow || minCol > maxCol) return;
    strips.push({ start: { row: minRow, col: minCol }, end: { row: maxRow, col: maxCol } });
  };
  add(range.minRow, range.minCol, top - 1, range.maxCol);
  add(bottom + 1, range.minCol, range.maxRow, range.maxCol);
  add(top, range.minCol, bottom, left - 1);
  add(top, right + 1, bottom, range.maxCol);
  return strips;
}

/** Takes the look off the rows of a range that a move may empty. */
function removeLook(sheet: SheetMeta, range: CellRange, leftOut: ReadonlySet<number>): void {
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
  for (let row = minRow; row <= maxRow; row++) {
    if (leftOut.has(row)) continue;
    for (let col = minCol; col <= maxCol; col++) delete sheet.styles[styleKey(row, col)];
  }
}

/**
 * The rows of a source that its copy did not hold. A copy leaves out the rows that were
 * hidden when it was made, so those never travelled: the move leaves them standing,
 * whether they are shown again by then or not.
 */
export function rowsNotMoved(source: CellRange, payload: ClipboardPayload): Set<number> {
  const { minRow, maxRow } = normalizeRange(source);
  const held = payload.originRows ?? Array.from({ length: payload.rows }, (_, index) => payload.origin.row + index);
  const kept = new Set(held);
  const left = new Set<number>();
  for (let row = minRow; row <= maxRow; row++) if (!kept.has(row)) left.add(row);
  return left;
}

/**
 * Empties the source of a move after its copy landed. `landing` is `null` when the
 * copy landed on another sheet, or wrote nothing at all. `leftOut` holds the rows the
 * copy did not bring; the source loses what it brought, and only that.
 */
export function emptyMovedSource(
  hf: HyperFormula,
  sheet: SheetMeta | undefined,
  sheetId: number,
  source: CellRange,
  landing: CellBounds | null,
  leftOut: ReadonlySet<number>,
  request: PasteRequest
): void {
  // What the landing left of the source: all of it when the landing is not on this sheet.
  const left: CellRange[] = landing ? around(normalizeRange(source), landing) : [source];
  // A move of the look alone brings no content, so the whole source loses its content;
  // a move of the values alone brings no look, so the whole source loses its look.
  const losesContent = request.mode === 'formats' ? [source] : left;
  const losesLook = request.mode === 'values' ? [source] : left;
  for (const rect of losesContent) clearSheetRange(hf, sheetId, rect, leftOut);
  if (sheet) {
    for (const rect of losesLook) removeLook(sheet, rect, leftOut);
    // A link leaves its cell with the content the move took; a note leaves only with a
    // move that took everything, for only such a move brought it to the landing.
    for (const rect of losesContent) {
      const bounds = normalizeRange(rect);
      sheet.hyperlinks = clearKeyed(sheet.hyperlinks, bounds, leftOut);
      if (request.mode === 'all') sheet.comments = clearKeyed(sheet.comments, bounds, leftOut);
    }
  }
}

/** A cell as text that does not depend on the order of the keys of its look. */
function asText(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return `[${value.map(asText).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${asText((value as Record<string, unknown>)[key])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value) ?? 'undefined';
}

/**
 * Whether the source of a cut still holds the cells that were cut. A cut waits for its
 * paste only while this holds: a sort, a replaced value or a row inserted over the
 * source puts other cells there, and the paste would take them away. The cells are
 * read by their address, hidden or not, so a row that goes out of view and comes back
 * changes nothing; a formula counts by what the user typed, not by what it comes to.
 *
 * The merged blocks the cut carried count too: a block the source no longer holds —
 * unmerged, or moved by a row that was inserted over it — leaves the cut a copy of a
 * place that is no longer there.
 */
export function sourceHoldsCopy(
  hf: HyperFormula,
  sheet: SheetMeta,
  sheetId: number,
  source: CellRange,
  payload: ClipboardPayload
): boolean {
  const now = capturePayload(hf, sheetId, sheet, source);
  for (let index = 0; index < payload.rows; index++) {
    // The sheet row this row of the copy came from, counted from the top of the source.
    const row = (payload.originRows ? payload.originRows[index] : payload.origin.row + index) - now.origin.row;
    if (row < 0 || row >= now.rows) return false;
    for (let col = 0; col < payload.cols; col++) {
      const was = payload.cells[index]?.[col];
      const is = now.cells[row]?.[col];
      if (!was || !is) return false;
      if (asText(was.raw) !== asText(is.raw) || asText(was.style) !== asText(is.style)) return false;
    }
  }
  return heldMergesStillStand(payload, sheet);
}

/**
 * Whether every merged block the cut carried still stands at the place the copy took
 * it from. A block that has gone — unmerged by hand, or moved by an insert — breaks
 * the cut the way a rewritten cell does.
 */
function heldMergesStillStand(payload: ClipboardPayload, sheet: SheetMeta): boolean {
  for (const stood of mergesOnSourceSheet(payload)) {
    if (!sheet.merges.some((rect) => sameRect(rect, stood))) return false;
  }
  return true;
}

/**
 * The merged blocks a cut carried, back at the addresses they stood at on their sheet:
 * the blocks a move takes off the source when the copy lands.
 */
export function mergesOnSourceSheet(payload: ClipboardPayload): MergeRect[] {
  const keptRows =
    payload.originRows ?? Array.from({ length: payload.rows }, (_, index) => payload.origin.row + index);
  return (payload.merges ?? []).map((local) => ({
    minRow: keptRows[local.minRow] ?? payload.origin.row + local.minRow,
    maxRow: keptRows[local.maxRow] ?? payload.origin.row + local.maxRow,
    minCol: payload.origin.col + local.minCol,
    maxCol: payload.origin.col + local.maxCol,
  }));
}

/**
 * The merged blocks a cut carried, laid over the landing: a block keeps its place in
 * the copy, and the copy's top left corner sits at the landing's top left corner.
 */
export function mergesAtLanding(payload: ClipboardPayload, once: CellBounds): MergeRect[] {
  return (payload.merges ?? []).map((local) => ({
    minRow: once.minRow + local.minRow,
    maxRow: once.minRow + local.maxRow,
    minCol: once.minCol + local.minCol,
    maxCol: once.minCol + local.maxCol,
  }));
}

/** The one range that holds the landing of a move and the source of it. */
export function spanOf(a: CellBounds, b: CellBounds): CellRange {
  return {
    start: { row: Math.min(a.minRow, b.minRow), col: Math.min(a.minCol, b.minCol) },
    end: { row: Math.max(a.maxRow, b.maxRow), col: Math.max(a.maxCol, b.maxCol) },
  };
}

/**
 * Whether a move lands where it was cut from: the target and the source name the
 * same sheet and the same area, and a transpose is never that move — mirroring a
 * block onto its own place is a real move.
 */
export function landsOnItsSource(
  sheetIndex: number,
  cutSheetIndex: number,
  target: CellBounds,
  cutRange: CellRange
): boolean {
  if (sheetIndex !== cutSheetIndex) return false;
  const source = normalizeRange(cutRange);
  return (
    target.minRow === source.minRow &&
    target.minCol === source.minCol &&
    target.maxRow === source.maxRow &&
    target.maxCol === source.maxCol
  );
}

/**
 * Whether a cut lays its block down on the target: on a single cell, or on a block
 * of its own size. Anything wider repeats the copy the way a paste of a copy does —
 * and a move is not a copy: it throws with the sentence the interface shows.
 */
export function cutFits(
  target: CellBounds,
  payload: ClipboardPayload,
  transpose: boolean
): void {
  const shape = transpose
    ? { rows: payload.cols, cols: payload.rows }
    : { rows: payload.rows, cols: payload.cols };
  const rows = target.maxRow - target.minRow + 1;
  const cols = target.maxCol - target.minCol + 1;
  if (rows === 1 && cols === 1) return;
  if (rows === shape.rows && cols === shape.cols) return;
  throw new Error(
    `A cut lands on a single cell or on a block of its own size: the selection covers ${rows} × ${cols} cells, the cut writes ${shape.rows} × ${shape.cols}.`
  );
}
