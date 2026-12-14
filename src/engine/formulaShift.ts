import {
  cellOf,
  formulaReferences,
  isCellReference,
  moveReference,
  ownSheetBangs,
  referenceParts,
  type FormulaReference,
} from './formulaRefs';
import type { CellAddress, CellBounds } from '../types/grid';

/**
 * The shift of the references of a formula.
 *
 * When a formula moves - copied somewhere else, or carried along by a sort - its
 * references follow it: a relative row and column move by the same distance, an
 * absolute one stays where it is. The text in quotes is not a reference and stays
 * as it is.
 */

/**
 * The lines a sort moves: rows, or columns when the sort goes from left to right.
 * Only a reference to one of them follows the formula the sort carries; the lines
 * around the block, and every other sheet, stay where they are.
 */
export interface MovingLines {
  /** Whether a line is a row or a column. */
  axis: 'row' | 'col';
  min: number;
  max: number;
  /** The name of the sheet the sorted lines stand on; its own named references follow them. */
  sheetName?: string;
}

/** The cells and the ranges of the sheet the formula stands on that the formula reads. */
function ownSheetReads(formula: string, sheetName?: string) {
  const bangs = sheetName ? ownSheetBangs(formula, sheetName) : undefined;
  const refs = formulaReferences(formula).filter(
    (ref) => isCellReference(ref) && (ref.before !== '!' || bangs?.has(ref.start - 1))
  );
  const cells: CellAddress[] = [];
  const ranges: CellBounds[] = [];
  for (let i = 0; i < refs.length; i++) {
    const first = cellOf(refs[i].text);
    if (!first) continue;
    const second = refs[i + 1];
    if (second && formula.slice(refs[i].end, second.start).trim() === ':') {
      const last = cellOf(second.text);
      if (last) {
        ranges.push({
          minRow: Math.min(first.row, last.row),
          maxRow: Math.max(first.row, last.row),
          minCol: Math.min(first.col, last.col),
          maxCol: Math.max(first.col, last.col),
        });
      }
      i += 1;
      continue;
    }
    cells.push(first);
  }
  return { cells, ranges };
}

/** Where a cell lies along the axis the lines run: its row, or its column. */
const placeOf = (cell: CellAddress, axis: 'row' | 'col'): number =>
  axis === 'row' ? cell.row : cell.col;

/**
 * Whether a formula reads the cell at `row`/`col` of the sheet it stands on: a reference
 * to that cell, or a range of the sheet that covers it.
 */
export function formulaReadsCell(
  formula: string,
  row: number,
  col: number,
  sheetName?: string
): boolean {
  const { cells, ranges } = ownSheetReads(formula, sheetName);
  return (
    cells.some((cell) => cell.row === row && cell.col === col) ||
    ranges.some(
      (range) => row >= range.minRow && row <= range.maxRow && col >= range.minCol && col <= range.maxCol
    )
  );
}

/**
 * The lines of the block that the formula reads on the sheet it stands on, each once
 * and in order. A single cell counts when it lies in the block, a range by the lines
 * of its span that lie in it.
 */
export function ownSheetLinesRead(
  formula: string,
  block: MovingLines,
  sheetName?: string
): number[] {
  const { cells, ranges } = ownSheetReads(formula, sheetName);
  const lines = new Set<number>();
  for (const cell of cells) {
    const place = placeOf(cell, block.axis);
    if (place >= block.min && place <= block.max) lines.add(place);
  }
  for (const range of ranges) {
    const first = block.axis === 'row' ? range.minRow : range.minCol;
    const last = block.axis === 'row' ? range.maxRow : range.maxCol;
    for (let line = Math.max(first, block.min); line <= Math.min(last, block.max); line++) {
      lines.add(line);
    }
  }
  return [...lines].sort((a, b) => a - b);
}

/** Whether a formula reads a span across the lines of the axis, through the line `at`. */
function readsOwnSpan(formula: string, axis: 'row' | 'col', at: number): boolean {
  return ownSheetReads(formula).ranges.some((range) =>
    axis === 'col'
      ? range.maxRow > range.minRow && at >= range.minCol && at <= range.maxCol
      : range.maxCol > range.minCol && at >= range.minRow && at <= range.maxRow
  );
}

/** Whether a formula reads a span of rows of the column `col`, the way a total sums the rows above it. */
export function readsOwnColumnSpan(formula: string, col: number): boolean {
  return readsOwnSpan(formula, 'col', col);
}

/** Whether a formula reads a span of columns of the row `row`, the way a total sums the columns before it. */
export function readsOwnRowSpan(formula: string, row: number): boolean {
  return readsOwnSpan(formula, 'row', row);
}

/** Whether a reference names a line of the moving block, so it follows the formula a sort carries. */
function travelsWithSort(
  ref: FormulaReference,
  moving: MovingLines,
  ownBangs: Set<number> | undefined
): boolean {
  if (ref.before === '!' && !ownBangs?.has(ref.start - 1)) return false;
  const cell = cellOf(ref.text);
  const parts = referenceParts(ref.text);
  if (!cell || !parts) return false;
  // A fixed row, or column, stays where it is, whatever moves around it.
  if (moving.axis === 'row' ? parts.rowFixed : parts.columnFixed) return false;
  const place = placeOf(cell, moving.axis);
  return place >= moving.min && place <= moving.max;
}

/**
 * The formula with its references moved: `dRow` and `dCol` say how far the formula
 * travels. A formula that is not a formula comes back as it was.
 *
 * While a sort carries the formula, `moving` names the lines the sort moves: only a
 * reference to one of them follows, the way a spreadsheet keeps the rest in place.
 */
export function shiftFormulaRefs(
  formula: string,
  dRow: number,
  dCol: number,
  moving?: MovingLines
): string {
  if (!formula.startsWith('=')) return formula;
  if (dRow === 0 && dCol === 0) return formula;

  const ownBangs = moving?.sheetName ? ownSheetBangs(formula, moving.sheetName) : undefined;
  let out = '';
  let copied = 0;
  for (const ref of formulaReferences(formula)) {
    out += formula.slice(copied, ref.start);
    copied = ref.end;
    const staysPut = !isCellReference(ref) || (Boolean(moving) && !travelsWithSort(ref, moving!, ownBangs));
    out += staysPut ? ref.text : moveReference(ref.text, dRow, dCol);
  }
  return out + formula.slice(copied);
}
