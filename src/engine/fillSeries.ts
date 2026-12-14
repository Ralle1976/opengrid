// The Auto-Fill pattern brain.
//
// A fill extends a selection across its neighbouring cells the way the big
// desktop spreadsheets do: a linear number strip continues as a series, a text
// strip that ends in a number keeps counting ("Item 1", "Item 2", ...), a
// formula keeps its relative references pointing at each target cell's own
// neighbours, and everything else repeats. The workbook stores formulas in the
// canonical English spelling, so the translation runs on that spelling and
// never sees the localized one.

import type { CellAddress, CellRange, RawCellValue } from '../types/grid';
import { extensionRegistry } from '../extensions/registry';
import { normalizeRange } from './address';
import { translateFormula } from './fillTranslate';

export type FillDirection = 'down' | 'up' | 'left' | 'right';

/** One source cell as the fill sees it: what it stores and what it evaluates to. */
export interface FillSourceCell {
  /** The canonical content: an engine formula starting with '=' or the plain input text. */
  raw: string;
  /** The evaluated value that drives the pattern detection. */
  value: unknown;
}

export interface FillSummary {
  filledCells: number;
  translatedFormulas: number;
}

const TEXT_NUMBER = /^(.*[^\d])(\d+)$/;

/** Reads the trailing number of "Item 42" without touching plain text. */
export function splitTextNumber(text: string): { prefix: string; number: number; digits: string } | null {
  const match = TEXT_NUMBER.exec(text);
  if (!match) return null;
  return { prefix: match[1], number: Number(match[2]), digits: match[2] };
}

function isPlainNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isFormula(raw: string): boolean {
  return raw.startsWith('=');
}

/** Where the pattern repeats: forward cycles 0,1,2...; backward cycles from the end. */
function phaseOf(len: number, distance: number, forward: boolean): number {
  if (forward) return (len + distance - 1) % len;
  return ((len - distance) % len + len) % len;
}

export interface StripFiller {
  /** The canonical content for the target cell `distance` steps from the source edge. */
  valueAt(distance: number): RawCellValue;
  /** The source position whose style moves with this target cell. */
  phaseAt(distance: number): number;
}

/**
 * Builds the continuation of one strip of source cells. `axis` says whether the
 * strip runs along rows (a column) or columns (a row); `forward` distinguishes
 * filling down/right from filling up/left.
 */
export function createStripFiller(cells: FillSourceCell[], axis: 'row' | 'col', forward: boolean): StripFiller {
  // A strategy of an extension that knows this strip continues it; the patterns
  // below only see a strip none of them took.
  for (const strategy of extensionRegistry.autoFillStrategies) {
    if (strategy.matches(cells)) return strategy.create(cells, axis, forward);
  }
  const len = Math.max(cells.length, 1);
  const phase = (distance: number) => phaseOf(len, distance, forward);
  const formulas = cells.filter((cell) => isFormula(cell.raw)).length;

  // A numeric strip continues its arithmetic series; a strip that is not linear
  // in itself repeats, because there is no honest step to extrapolate.
  const numbers = cells.map((cell) => cell.value);
  const allNumbers = cells.length > 0 && numbers.every(isPlainNumber) && formulas === 0;
  let seriesStep: number | null = null;
  if (allNumbers && len >= 2) {
    const step = (numbers[1] as number) - (numbers[0] as number);
    const linear =
      step !== 0 && numbers.slice(1).every((v, i) => (v as number) - (numbers[i] as number) === step);
    if (linear) seriesStep = step;
  }

  // A text strip that ends in a number keeps counting. Every cell must share
  // the same prefix, or there is no pattern worth continuing.
  const textNumbers = cells.map((cell) => (isFormula(cell.raw) ? null : splitTextNumber(String(cell.value ?? cell.raw))));
  const allTextNumbers =
    formulas === 0 &&
    cells.length > 0 &&
    textNumbers.every((t) => t !== null) &&
    textNumbers.every((t) => (t as { prefix: string }).prefix === textNumbers[0]?.prefix);
  let textStep: number | null = null;
  if (allTextNumbers && len >= 2) {
    const step = (textNumbers[1] as { number: number }).number - (textNumbers[0] as { number: number }).number;
    const linear =
      step !== 0 &&
      textNumbers.slice(1).every(
        (t, i) => (t as { number: number }).number - (textNumbers[i] as { number: number }).number === step
      );
    if (linear) textStep = step;
  } else if (allTextNumbers && len === 1) {
    textStep = 1;
  }

  const anchor = forward ? numbers[len - 1] : numbers[0];
  const textAnchor = forward ? textNumbers[len - 1] : textNumbers[0];

  return {
    phaseAt: phase,
    valueAt(distance: number): RawCellValue {
      if (seriesStep !== null) {
        const next = (anchor as number) + (forward ? 1 : -1) * seriesStep * distance;
        return Number(next.toFixed(10));
      }
      if (textStep !== null && textAnchor) {
        const digits = (textAnchor as { digits: string }).digits;
        const width = digits.length;
        const next = (textAnchor as { number: number }).number + (forward ? 1 : -1) * textStep * distance;
        const shown = String(Math.abs(next));
        const padded = shown.length < width ? shown.padStart(width, '0') : shown;
        return (textAnchor as { prefix: string }).prefix + (next < 0 ? `-${padded}` : padded);
      }
      const cell = cells[phase(distance)] ?? { raw: '', value: null };
      if (isFormula(cell.raw)) {
        // The whole cycles a target sits past the strip, so its formula moves by
        // exactly that span and lands on the neighbours it would have had.
        const repeats = Math.floor((len + distance - 1) / len) * len;
        const shift = forward ? repeats : -repeats;
        return translateFormula(cell.raw, axis === 'row' ? shift : 0, axis === 'col' ? shift : 0);
      }
      if (cell.raw === '') return null;
      return cell.raw;
    },
  };
}

/**
 * Where a drag that hovers over `hovered` would extend `source`, clamped to the
 * sheet. A hover inside the source band extends nothing.
 */
export function fillExtensionRange(
  source: CellRange,
  hovered: CellAddress,
  maxRows: number,
  maxCols: number
): { range: CellRange; direction: FillDirection } | null {
  const s = normalizeRange(source);
  const rowLimit = Math.max(maxRows - 1, 0);
  const colLimit = Math.max(maxCols - 1, 0);

  if (hovered.row > s.maxRow) {
    const endRow = Math.min(hovered.row, rowLimit);
    if (endRow <= s.maxRow) return null;
    return {
      range: { start: { row: s.maxRow + 1, col: s.minCol }, end: { row: endRow, col: s.maxCol } },
      direction: 'down',
    };
  }
  if (hovered.row < s.minRow) {
    const startRow = Math.max(hovered.row, 0);
    if (startRow >= s.minRow) return null;
    return {
      range: { start: { row: startRow, col: s.minCol }, end: { row: s.minRow - 1, col: s.maxCol } },
      direction: 'up',
    };
  }
  if (hovered.col > s.maxCol) {
    const endCol = Math.min(hovered.col, colLimit);
    if (endCol <= s.maxCol) return null;
    return {
      range: { start: { row: s.minRow, col: s.maxCol + 1 }, end: { row: s.maxRow, col: endCol } },
      direction: 'right',
    };
  }
  if (hovered.col < s.minCol) {
    const startCol = Math.max(hovered.col, 0);
    if (startCol >= s.minCol) return null;
    return {
      range: { start: { row: s.minRow, col: startCol }, end: { row: s.maxRow, col: s.minCol - 1 } },
      direction: 'left',
    };
  }
  return null;
}

/** Names the direction a target extends a source in, or rejects a non-adjacent or overlapping one. */
export function fillDirectionOf(
  source: ReturnType<typeof normalizeRange>,
  target: ReturnType<typeof normalizeRange>
): FillDirection | null {
  const s = source;
  const t = target;
  const sameCols = t.minCol === s.minCol && t.maxCol === s.maxCol;
  const sameRows = t.minRow === s.minRow && t.maxRow === s.maxRow;
  if (sameCols && t.minRow === s.maxRow + 1) return 'down';
  if (sameCols && t.maxRow === s.minRow - 1) return 'up';
  if (sameRows && t.minCol === s.maxCol + 1) return 'right';
  if (sameRows && t.maxCol === s.minCol - 1) return 'left';
  return null;
}
