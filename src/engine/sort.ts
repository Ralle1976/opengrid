import type { HyperFormula, RawCellContent } from 'hyperformula';
import { colIndexToLabel, formatCellRef, normalizeRange } from './address';
import { moveLineExtras } from './sheetExtras';
import { formulaReadsCell, ownSheetLinesRead, shiftFormulaRefs, type MovingLines } from './formulaShift';
import { planSortOrder } from './sortOrder';
import type { CellRange, SheetMeta } from '../types/grid';
import {
  countFormulas,
  footerLineCount,
  headerLinesOf,
  moveStyles,
  readLines,
  splitsFilter,
  touchesFilter,
} from './sortStructure';

export type SortDirection = 'asc' | 'desc';

/**
 * Which way the lines of a range run that a sort moves. `topToBottom` is the sort of
 * every day: the rows of the range take the order of a column. `leftToRight` moves the
 * columns by the values of a row.
 */
export type SortOrientation = 'topToBottom' | 'leftToRight';

/** Why a sort was refused, so the interface can say it in its own language. */
export type SortProblemCode =
  | 'need-range'
  | 'need-data'
  | 'no-key'
  | 'key-outside'
  | 'merged'
  | 'filter-range'
  | 'filter-across';

/** A sort that was refused before it wrote a cell. */
export class SortProblem extends Error {
  constructor(
    readonly code: SortProblemCode,
    message: string
  ) {
    super(message);
  }
}

export interface SortKey {
  /**
   * The place along every line whose values give the order: a column when the sort
   * moves rows, a row when it moves columns.
   */
  by: number;
  direction: SortDirection;
  /**
   * The entries of a custom list, in their order. The lines whose values are on it come
   * first, in the order of the list; every other line comes after them, in its own order.
   */
  list?: readonly string[];
}

export interface SortOptions {
  orientation?: SortOrientation;
  /** Whether upper and lower case are two letters, `a` before `A`. Off, they are one. */
  caseSensitive?: boolean;
}

/** What a sort is asked to do: the lines of a range by the values along them, one after the other. */
export interface SortRequest extends SortOptions {
  range: CellRange;
  keys: SortKey[];
  /** Whether the lines at the top or the left of the range stay where they are; `undefined` lets the sort guess. */
  hasHeader?: boolean;
}

export interface SortSummary {
  /** The lines that took part in the order. */
  sortedLines: number;
  /** The lines that changed their place; `0` when the lines were already in order and nothing was written. */
  movedLines: number;
  /** The lines at the top, or the left, of the range that stayed where they are, such as a title and a row of headers. */
  headerLines: number;
  /** The formulas that travelled with their lines. */
  movedFormulas: number;
  /** The carried formulas that read other lines of the block than before the sort. */
  changedReads: number;
  /** The lines at the bottom, or the right, of the range that stayed where they are, such as a total. */
  footerLines: number;
}

/**
 * A sort that would give a moved formula a broken reference. It is thrown before the
 * first cell is written, so the sheet is as it was.
 */
export class SortRefusal extends Error {
  constructor(
    /** The cell whose formula would break. */
    readonly cell: string,
    /** The formula as it would stand in that cell. */
    readonly formula: string
  ) {
    super(`Sorting would break the formula in ${cell}: ${formula}. Leave its line out of the range and sort again.`);
  }
}

/** The keys of the sort, each place once. A place outside the range would read as empty. */
function checkedKeys(
  keys: readonly SortKey[],
  minPlace: number,
  maxPlace: number,
  across: boolean
): SortKey[] {
  const unique: SortKey[] = [];
  const taken = new Set<number>();
  for (const key of keys) {
    if (taken.has(key.by)) continue;
    taken.add(key.by);
    unique.push(key);
  }
  if (unique.length === 0) {
    throw new SortProblem('no-key', `Choose a ${across ? 'row' : 'column'} to sort by, then run the sort again.`);
  }
  for (const key of unique) {
    if (!Number.isInteger(key.by) || key.by < minPlace || key.by > maxPlace) {
      const place = across
        ? String(key.by + 1)
        : Number.isInteger(key.by) && key.by >= 0
          ? colIndexToLabel(key.by)
          : String(key.by);
      throw new SortProblem(
        'key-outside',
        `${across ? 'Row' : 'Column'} ${place} is outside the range to sort. Choose a ${across ? 'row' : 'column'} of the range to sort by.`
      );
    }
  }
  return unique;
}

/** The block read the other way round - its columns as rows - for the walk the sheet takes. */
const transpose = (lines: RawCellContent[][]): RawCellContent[][] =>
  lines[0].map((_, place) => lines.map((line) => line[place]));

/**
 * Sorts the lines of a range by the evaluated values along them, one sort key after the
 * other. A line is a row, or a column when the sort goes from left to right; either way
 * the lines at the top or the left that read like a title and a row of headers stay
 * where they are - `hasHeader` says whether the range has any - and so does a total
 * line directly after the data.
 *
 * A line travels whole: its values, its formulas and the look of its cells. A relative
 * reference of a moved formula to a line of the block keeps its distance to the formula -
 * a formula that read its own line reads its new line, a difference to the line above
 * stays one - while its references to the lines around the block, to a `$` line and to
 * other sheets stay where they are. At the edge of the block a kept distance can name a
 * line outside it; the formula then reads that line, and only a `#REF!` or a formula that
 * would read itself is a refusal.
 *
 * A part of a filtered table is not sorted, and a sort from left to right takes no table
 * under a filter at all: it moves whole columns, the rows the filter hides among them.
 * The summary counts the carried formulas that read other lines of the block than before:
 * a reference to another line of the block keeps its distance, and so meets the line that
 * took that place.
 */
export function sortSheetRange(
  hf: HyperFormula,
  sheetId: number,
  sheet: SheetMeta,
  range: CellRange,
  keys: readonly SortKey[],
  hasHeader?: boolean,
  options: SortOptions = {}
): SortSummary {
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
  const across = options.orientation === 'leftToRight';
  // A place is where along a line a value stands: a column, or a row from left to right.
  const minLine = across ? minCol : minRow;
  const maxLine = across ? maxCol : maxRow;
  const minPlace = across ? minRow : minCol;
  const maxPlace = across ? maxRow : maxCol;
  const rowOf = (line: number, place: number): number => (across ? place : line);
  const colOf = (line: number, place: number): number => (across ? line : place);

  if (maxLine - minLine < 1) {
    throw new SortProblem(
      'need-range',
      `Select at least two ${across ? 'columns' : 'rows'} of the range to sort, then run the sort again.`
    );
  }
  const block = { minRow, maxRow, minCol, maxCol };
  if (across ? touchesFilter(sheet.filter, block) : splitsFilter(sheet.filter, block)) {
    if (across) {
      throw new SortProblem(
        'filter-across',
        'A sort from left to right does not sort a table under a filter. Clear the filter, or sort a block beside the table.'
      );
    }
    throw new SortProblem(
      'filter-range',
      'Sorting takes the whole range of a filtered table. Select the range of the filter, or a block beside it, and sort again.'
    );
  }
  const sortKeys = checkedKeys(keys, minPlace, maxPlace, across);
  const lines = readLines(hf, sheetId, minRow, maxRow, minCol, maxCol, across);
  const guessed = headerLinesOf(lines, sheet, minLine, minPlace, across);
  const headerLines = hasHeader === false ? 0 : hasHeader === true ? Math.max(1, guessed) : guessed;
  const footerLines = footerLineCount(lines, headerLines, minPlace, across);
  const firstDataLine = minLine + headerLines;
  const lastMovingLine = maxLine - footerLines;
  if (lastMovingLine - firstDataLine < 1) {
    throw new SortProblem(
      'need-data',
      `Select at least two ${across ? 'columns' : 'rows'} of data to sort, then run the sort again.`
    );
  }

  const keyValues: unknown[][] = [];
  for (let line = firstDataLine; line <= lastMovingLine; line++) {
    keyValues.push(
      sortKeys.map((key) => hf.getCellValue({ sheet: sheetId, row: rowOf(line, key.by), col: colOf(line, key.by) }))
    );
  }
  const order = planSortOrder(keyValues, sortKeys, options.caseSensitive);
  if (order.every((pos, index) => pos === index)) {
    return { sortedLines: order.length, movedLines: 0, headerLines, movedFormulas: 0, changedReads: 0, footerLines };
  }

  // Everything is built before the first cell is written, so a refused sort writes nothing.
  const moving: MovingLines = {
    axis: across ? 'col' : 'row',
    min: firstDataLine,
    max: lastMovingLine,
    sheetName: sheet.name,
  };
  // Where each line of the block lands.
  const landing = new Map<number, number>();
  order.forEach((pos, index) => landing.set(firstDataLine + pos, firstDataLine + index));
  const blockLines: RawCellContent[][] = lines.slice(0, headerLines);
  let changedReads = 0;
  order.forEach((pos, index) => {
    const sourceLine = firstDataLine + pos;
    const targetLine = firstDataLine + index;
    blockLines.push(
      lines[pos + headerLines].map((content, offset) => {
        if (typeof content !== 'string' || !content.startsWith('=')) return content;
        const place = minPlace + offset;
        const moved = shiftFormulaRefs(
          content,
          rowOf(targetLine, place) - rowOf(sourceLine, place),
          colOf(targetLine, place) - colOf(sourceLine, place),
          moving
        );
        const broke =
          (moved.includes('#REF!') && !content.includes('#REF!')) ||
          (formulaReadsCell(moved, rowOf(targetLine, place), colOf(targetLine, place), sheet.name) &&
            !formulaReadsCell(content, rowOf(sourceLine, place), colOf(sourceLine, place), sheet.name));
        if (broke) throw new SortRefusal(formatCellRef(rowOf(targetLine, place), colOf(targetLine, place)), moved);
        if (readsOtherLines(content, moved, landing, moving, sheet.name)) changedReads += 1;
        return moved;
      })
    );
  });
  blockLines.push(...lines.slice(headerLines + order.length));

  hf.setCellContents({ sheet: sheetId, row: minRow, col: minCol }, across ? transpose(blockLines) : blockLines);
  const sorted = { firstLine: firstDataLine, lastLine: lastMovingLine, minPlace, maxPlace };
  moveStyles(sheet, sorted, order, across);
  // A note or a link on a sorted cell travels with its line, the way its look does.
  moveLineExtras(sheet, sorted, order, across);

  return {
    sortedLines: order.length,
    movedLines: order.filter((pos, index) => pos !== index).length,
    headerLines,
    movedFormulas: countFormulas(lines, headerLines, lastMovingLine - minLine),
    changedReads,
    footerLines,
  };
}

const sameLines = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((line, index) => line === b[index]);

/**
 * Whether a carried formula reads other lines of the block than before the sort. A formula
 * that read its own line goes on reading it, and one that read a line outside the block goes
 * on reading that; a reference to another line of the block keeps its distance to the
 * formula and so meets the line that took that place.
 */
function readsOtherLines(
  before: string,
  after: string,
  landing: ReadonlyMap<number, number>,
  block: MovingLines,
  sheetName: string
): boolean {
  // Reading the lines it read, where they stand now, is reading what it read before.
  const was = ownSheetLinesRead(before, block, sheetName)
    .map((line) => landing.get(line) ?? line)
    .sort((a, b) => a - b);
  return !sameLines(was, ownSheetLinesRead(after, block, sheetName));
}
