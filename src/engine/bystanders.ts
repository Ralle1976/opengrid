import type { HyperFormula } from 'hyperformula';
import { colIndexToLabel } from './address';
import {
  cellOf,
  formulaReferences,
  isCellReference,
  ownSheetBangs,
  referenceParts,
  type FormulaReference,
} from './formulaRefs';
import { sheetPrefix } from './sheetNames';
import type { CellBounds, SheetMeta } from '../types/grid';
import type { ClipboardPayload } from './clipboard';

/**
 * The formulas around a move that read it.
 *
 * When a cut lands, the formulas that travelled shift their own references; the
 * formulas that stood still and read a moved cell follow it the way a spreadsheet
 * moves them: `=A1` reads the place A1 came to, whether the reference was written
 * with dollars or without, for a move adjusts every reference to it. A formula that
 * the landing overwrote is gone and reads nothing; a cell of the source whose row
 * the copy never carried stays and reads the move like a bystander does.
 */

/** Where the cells of a cut went when their paste landed. */
export interface LandingMap {
  /** The address a cell of the source stands at now, or `null` when it never travelled. */
  at: (row: number, col: number) => { row: number; col: number } | null;
}

/**
 * The map of a move: which sheet cell of the copy stands where. A row the copy left
 * out - hidden at the cut - never travelled, and a column outside the copy belongs to
 * no cell of it. Mirrored, a cell lands across: its column becomes the row of the
 * landing and its row the column.
 */
export function landingMapOf(
  payload: ClipboardPayload,
  target: CellBounds,
  transpose: boolean
): LandingMap {
  const keptRows = payload.originRows ?? Array.from({ length: payload.rows }, (_, index) => payload.origin.row + index);
  const indexOf = new Map<number, number>();
  keptRows.forEach((row, index) => indexOf.set(row, index));
  const firstCol = payload.origin.col;
  const lastCol = payload.origin.col + payload.cols - 1;
  if (transpose) {
    return {
      at: (row, col) => {
        const index = indexOf.get(row);
        if (index === undefined || col < firstCol || col > lastCol) return null;
        return { row: target.minRow + (col - firstCol), col: target.minCol + index };
      },
    };
  }
  return {
    at: (row, col) => {
      const index = indexOf.get(row);
      if (index === undefined || col < firstCol || col > lastCol) return null;
      return { row: target.minRow + index, col: target.minCol + (col - firstCol) };
    },
  };
}

/** A formula outside the move that reads it, with the text it comes to. */
export interface BystanderRewrite {
  /** Where the formula stands. */
  sheetIndex: number;
  row: number;
  col: number;
  /** The formula with its references to the moved cells rewritten. */
  formula: string;
}

/** The address of a rewritten reference, written with the dollars it carried. */
export function tokenAt(cell: { row: number; col: number }, parts: { columnFixed: boolean; rowFixed: boolean }): string {
  return `${parts.columnFixed ? '$' : ''}${colIndexToLabel(cell.col)}${parts.rowFixed ? '$' : ''}${cell.row + 1}`;
}

/**
 * The formula with every reference to a moved cell rewritten. A reference names the
 * source sheet when it stands on it without a bang, or names the sheet in front of
 * the bang; a reference to a sheet the move never touches keeps its place. A range
 * moves endpoint by endpoint: one that names a moved cell follows it, one that names
 * a cell that stood still keeps it, and endpoints that cross through the rewrite
 * stand the way the reader expects them, smaller address first. An endpoint that
 * lands on another sheet carries the name of that sheet in front of it.
 *
 * Returns `null` when no reference of the formula moved.
 */
/** A part of the formula that the rewrite replaces, and what stands there now. */
interface SpanRewrite {
  start: number;
  end: number;
  text: string;
}

/** Where the name in front of a bang stands: a quoted name, or a bare word. */
export function sheetNameStartAt(formula: string, bang: number): number {
  let i = bang - 1;
  if (formula[i] === "'") {
    i -= 1;
    while (i >= 0) {
      if (formula[i] === "'") {
        if (i > 0 && formula[i - 1] === "'") {
          i -= 2;
          continue;
        }
        break;
      }
      i -= 1;
    }
    return Math.max(0, i);
  }
  while (i >= 0 && /[\p{L}\p{N}_$]/u.test(formula[i])) i -= 1;
  return i + 1;
}

function rewriteFormula(
  formula: string,
  ownSheet: boolean,
  sourceName: string,
  landingMap: LandingMap,
  landingPrefix: string
): string | null {
  const refs = formulaReferences(formula);
  if (refs.length === 0) return null;
  // A read names the source sheet when it stands bare on it, or when the name in
  // front of its bang is the source's — a formula may name its own sheet on itself.
  const bangs = ownSheetBangs(formula, sourceName);
  const rewritten: (SpanRewrite | null)[] = new Array(refs.length).fill(null);
  let changed = false;
  // The part of the formula a moved reference replaces: a bare reference is its cell,
  // a qualified one carries the sheet name in front of the bang.
  const spanOfRef = (ref: FormulaReference): { start: number; end: number } =>
    ref.before === '!'
      ? { start: sheetNameStartAt(formula, ref.start - 1), end: ref.end }
      : { start: ref.start, end: ref.end };
  for (let i = 0; i < refs.length; i++) {
    const ref = refs[i];
    if (!isCellReference(ref)) continue;
    const onSourceSheet = ref.before !== '!' ? ownSheet : bangs.has(ref.start - 1);
    if (!onSourceSheet) continue;
    const parts = referenceParts(ref.text);
    const cell = cellOf(ref.text);
    if (!parts || !cell) continue;
    const next = refs[i + 1];
    const isRangeStart = Boolean(next && formula.slice(ref.end, next.start).trim() === ':');
    const landing = landingMap.at(cell.row, cell.col);
    if (!isRangeStart) {
      if (!landing) continue;
      rewritten[i] = { ...spanOfRef(ref), text: landingPrefix + tokenAt(landing, parts) };
      changed = true;
      continue;
    }
    // A range moves endpoint by endpoint; both belong to the source sheet when the
    // first one does, for the colon binds them to the same sheet.
    const last = next;
    const lastParts = referenceParts(last.text);
    const lastCell = cellOf(last.text);
    const lastOnSource = lastParts && lastCell && isCellReference(last);
    if (!lastOnSource) {
      if (!landing) continue;
      rewritten[i] = { ...spanOfRef(ref), text: landingPrefix + tokenAt(landing, parts) };
      changed = true;
      continue;
    }
    const lastLanding = landingMap.at(lastCell!.row, lastCell!.col);
    if (!landing && !lastLanding) continue;
    const firstSpan = spanOfRef(ref);
    const lastSpan = spanOfRef(last);
    // Endpoints that cross through the rewrite are read smaller address first.
    const a = landing ?? cell;
    const b = lastLanding ?? lastCell;
    const crossed = a.row > b.row || (a.row === b.row && a.col > b.col);
    const left = crossed ? b : a;
    const right = crossed ? a : b;
    const leftLanding = crossed ? lastLanding : landing;
    const leftParts = crossed ? lastParts! : parts;
    const rightParts = crossed ? parts : lastParts!;
    // A range names its sheet in front of its first endpoint only: the sheet that endpoint
    // stands on now - the one it landed on, or the one the range named before the move.
    const prefix = leftLanding ? landingPrefix : formula.slice(firstSpan.start, ref.start);
    rewritten[i] = {
      start: firstSpan.start,
      end: lastSpan.end,
      text: `${prefix}${tokenAt(left, leftParts)}:${tokenAt(right, rightParts)}`,
    };
    changed = true;
    i += 1;
  }
  if (!changed) return null;
  let out = '';
  let copied = 0;
  for (let i = 0; i < refs.length; i++) {
    const piece = rewritten[i];
    if (!piece) continue;
    out += formula.slice(copied, piece.start);
    out += piece.text;
    copied = piece.end;
  }
  return out + formula.slice(copied);
}

const inside = (bounds: CellBounds, row: number, col: number): boolean =>
  row >= bounds.minRow && row <= bounds.maxRow && col >= bounds.minCol && col <= bounds.maxCol;

/**
 * The formulas of the workbook that read a moved cell, each once, with the text it
 * comes to. A formula is read from the state before the move: a formula the landing
 * overwrote is not read, a formula that travelled with its cell is not read, and a
 * rewrite that changes nothing is none.
 */
export function bystanderRewrites(
  hf: HyperFormula,
  sheets: SheetMeta[],
  sheetIdOf: (sheetIndex: number) => number,
  sourceSheetIndex: number,
  landingSheetIndex: number,
  landing: CellBounds | null,
  landingMap: LandingMap
): BystanderRewrite[] {
  const sourceName = sheets[sourceSheetIndex]?.name;
  if (!sourceName) return [];
  const landingName = sheets[landingSheetIndex]?.name;
  const rewrites: BystanderRewrite[] = [];
  for (let sheetIndex = 0; sheetIndex < sheets.length; sheetIndex++) {
    const sheetId = sheetIdOf(sheetIndex);
    const { height, width } = hf.getSheetDimensions(sheetId);
    if (height === 0 || width === 0) continue;
    const matrix = hf.getSheetSerialized(sheetId);
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        const raw = matrix[row]?.[col];
        if (typeof raw !== 'string' || !raw.startsWith('=')) continue;
        // The cell travelled with the move, or the landing wrote over it: it reads nothing now.
        if (sheetIndex === sourceSheetIndex && landingMap.at(row, col) !== null) continue;
        if (landing && sheetIndex === landingSheetIndex && inside(landing, row, col)) continue;
        // A formula on a sheet the landing missed needs the landing sheet named, for
        // its reference travels over the sheets.
        const prefix =
          landing && landingName && landingSheetIndex !== sheetIndex ? sheetPrefix(landingName) : '';
        const formula = rewriteFormula(
          raw,
          sheetIndex === sourceSheetIndex,
          sourceName,
          landingMap,
          prefix
        );
        if (formula && formula !== raw) rewrites.push({ sheetIndex, row, col, formula });
      }
    }
  }
  return rewrites;
}

/** Writes the rewritten formulas into the workbook, each cell's look untouched. */
export function applyBystanderRewrites(hf: HyperFormula, rewrites: BystanderRewrite[], sheetIdOf: (sheetIndex: number) => number): void {
  if (rewrites.length === 0) return;
  hf.batch(() => {
    for (const rewrite of rewrites) {
      hf.setCellContents(
        { sheet: sheetIdOf(rewrite.sheetIndex), row: rewrite.row, col: rewrite.col },
        [[rewrite.formula]]
      );
    }
  });
}

/** The one bounds that holds a list of rewrites. */
export function spanOfRewrites(rewrites: BystanderRewrite[]): CellBounds | null {
  if (rewrites.length === 0) return null;
  let minRow = Infinity;
  let minCol = Infinity;
  let maxRow = -Infinity;
  let maxCol = -Infinity;
  for (const rewrite of rewrites) {
    minRow = Math.min(minRow, rewrite.row);
    maxRow = Math.max(maxRow, rewrite.row);
    minCol = Math.min(minCol, rewrite.col);
    maxCol = Math.max(maxCol, rewrite.col);
  }
  return { minRow, maxRow, minCol, maxCol };
}
