import type { HyperFormula, RawCellContent } from 'hyperformula';
import { styleKey } from './address';
import { readsOwnColumnSpan, readsOwnRowSpan } from './formulaShift';
import { toCanonicalFormula } from './formulaLocale';
import type { CellBounds, CellStyle, SheetMeta } from '../types/grid';

/** At most this many lines at the top of a block stay where they are. */
const MAX_HEADER_LINES = 3;

function isTextOrEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === '' || typeof value === 'string';
}

/**
 * The rows at the top of a block that stay where it is while it is sorted: the leading
 * rows whose cells are all text or empty, such as a title and a row of column headers.
 * A block of nothing but text has no header of its own, so only a bold first row counts
 * as one there. At most three rows stay, so the rule never empties a block.
 */
export function headerLineCount(lines: readonly unknown[][], firstLineBold = false): number {
  if (lines.length < 2) return 0;
  let count = 0;
  while (count < lines.length && lines[count].every(isTextOrEmpty)) count++;
  if (count === lines.length) return firstLineBold ? 1 : 0;
  return Math.min(count, MAX_HEADER_LINES);
}

/**
 * How many lines at the top of a block read like a title and a row of headers. A line is
 * a row - or a column, for a sort from left to right; `firstLine` is where the first one
 * stands, and `firstPlace` where the first cell along it does.
 */
export function headerLinesOf(
  lines: readonly RawCellContent[][],
  sheet: SheetMeta,
  firstLine: number,
  firstPlace: number,
  across = false
): number {
  // A bold cell anywhere in the first line marks it, whichever place the sort goes by.
  const firstLineBold = lines[0].some(
    (_, offset) =>
      sheet.styles[across ? styleKey(firstPlace + offset, firstLine) : styleKey(firstLine, firstPlace + offset)]
        ?.bold === true
  );
  return headerLineCount(lines, firstLineBold);
}

/**
 * How many lines at the top of a region read like a title and a row of headers: its
 * rows, or - from left to right - the columns at its left that read like names of the rows.
 */
export function headerLinesOfRegion(
  hf: HyperFormula,
  sheetId: number,
  sheet: SheetMeta,
  bounds: CellBounds,
  across = false
): number {
  const { minRow, maxRow, minCol, maxCol } = bounds;
  if ((across ? maxCol - minCol : maxRow - minRow) < 1) return 0;
  const lines = readLines(hf, sheetId, minRow, maxRow, minCol, maxCol, across);
  return headerLinesOf(lines, sheet, across ? minCol : minRow, across ? minRow : minCol, across);
}

/**
 * Whether a sort of the block would cut through a filtered table: it takes some of the
 * rows or columns of the filter's range and leaves the rest, so the rows the filter shows
 * would no longer stand in one order. A block that holds the range whole, or lies beside
 * it, sorts.
 */
export function splitsFilter(filter: CellBounds | undefined, block: CellBounds): boolean {
  if (!filter) return false;
  const beside =
    block.minRow > filter.maxRow ||
    block.maxRow < filter.minRow ||
    block.minCol > filter.maxCol ||
    block.maxCol < filter.minCol;
  if (beside) return false;
  return (
    block.minRow > filter.minRow ||
    block.maxRow < filter.maxRow ||
    block.minCol > filter.minCol ||
    block.maxCol < filter.maxCol
  );
}

/**
 * Whether a block touches the range of a filter at all. A sort from left to right moves
 * whole columns, the rows the filter hides among them, so it takes a block beside the
 * table.
 */
export function touchesFilter(filter: CellBounds | undefined, block: CellBounds): boolean {
  if (!filter) return false;
  return (
    block.minRow <= filter.maxRow &&
    block.maxRow >= filter.minRow &&
    block.minCol <= filter.maxCol &&
    block.maxCol >= filter.minCol
  );
}

/**
 * The lines at the bottom of a block that stay where it is while it is sorted: the
 * trailing lines whose cells read a span of lines before them, such as a total. An empty
 * line ends the run, and so does a plain line of data.
 */
export function footerLineCount(
  lines: readonly RawCellContent[][],
  headerLines: number,
  firstPlace: number,
  across = false
): number {
  const dataLines = lines.length - headerLines;
  let count = 0;
  for (let line = lines.length - 1; line >= headerLines; line--) {
    const isTotal = lines[line].some(
      (content, place) =>
        typeof content === 'string' &&
        content.startsWith('=') &&
        (across ? readsOwnRowSpan(content, firstPlace + place) : readsOwnColumnSpan(content, firstPlace + place))
    );
    if (!isTotal) break;
    count++;
  }
  // A run that takes half the block or more is not a total but data that happens to hold sums.
  return count * 2 <= dataLines ? count : 0;
}

/**
 * The content of the lines of a region, as the workbook stores it: its rows, or - for a
 * sort from left to right - its columns. A line is the run of cells a sort moves as one.
 */
export function readLines(
  hf: HyperFormula,
  sheetId: number,
  minRow: number,
  maxRow: number,
  minCol: number,
  maxCol: number,
  across = false
): RawCellContent[][] {
  const read = (row: number, col: number): RawCellContent => {
    const serialized = hf.getCellSerialized({ sheet: sheetId, row, col });
    if (serialized === null || serialized === undefined) return null;
    return typeof serialized === 'string' && serialized.startsWith('=')
      ? toCanonicalFormula(serialized)
      : serialized;
  };
  const along = (line: number): RawCellContent[] =>
    across
      ? Array.from({ length: maxRow - minRow + 1 }, (_, place) => read(minRow + place, line))
      : Array.from({ length: maxCol - minCol + 1 }, (_, place) => read(line, minCol + place));
  return Array.from({ length: (across ? maxCol - minCol : maxRow - minRow) + 1 }, (_, offset) =>
    along((across ? minCol : minRow) + offset)
  );
}

/** How many formulas the lines from `fromLine` to `toLine` hold. */
export function countFormulas(lines: RawCellContent[][], fromLine: number, toLine: number): number {
  let count = 0;
  for (let line = fromLine; line <= toLine; line++) {
    for (const content of lines[line]) {
      if (typeof content === 'string' && content.startsWith('=')) count++;
    }
  }
  return count;
}

/**
 * The look of a line travels with it: the styles of the sorted cells move to the lines
 * that took their place, and the cells that had none lose their style.
 */
export function moveStyles(
  sheet: SheetMeta,
  block: { firstLine: number; lastLine: number; minPlace: number; maxPlace: number },
  order: number[],
  across = false
): void {
  const keyOf = (line: number, place: number) =>
    across ? styleKey(place, line) : styleKey(line, place);
  const carried = order.map((pos) => {
    const source = block.firstLine + pos;
    const styles: (CellStyle | undefined)[] = [];
    for (let place = block.minPlace; place <= block.maxPlace; place++) {
      styles.push(sheet.styles[keyOf(source, place)]);
    }
    return styles;
  });
  for (let line = block.firstLine; line <= block.lastLine; line++) {
    for (let place = block.minPlace; place <= block.maxPlace; place++) delete sheet.styles[keyOf(line, place)];
  }
  carried.forEach((styles, index) => {
    const target = block.firstLine + index;
    styles.forEach((style, offset) => {
      if (style) sheet.styles[keyOf(target, block.minPlace + offset)] = style;
    });
  });
}
