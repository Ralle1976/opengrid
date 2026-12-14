import { HyperFormula } from 'hyperformula';
import { styleKey } from './address';
import { shiftFilter } from './autofilter';
import { shiftConditionalRules } from './conditionalFormat';
import { copyChart } from './chartFormat';
import { shiftHidden } from './hidden';
import { shiftMerges } from './merges';
import { sheetSizeProblem } from './limits';
import type { CellAddress, CellStyle, SheetMeta } from '../types/grid';
import type { SheetChart } from '../types/chart';

export type StructureAxis = 'row' | 'col';
export type StructureOp = 'insert' | 'delete';

/** Moves the "row:col"-keyed cell styles along when rows or columns are inserted or deleted. */
export function shiftStyles(
  styles: Record<string, CellStyle>,
  axis: StructureAxis,
  at: number,
  count: number,
  op: StructureOp
): Record<string, CellStyle> {
  const next: Record<string, CellStyle> = {};
  for (const [key, style] of Object.entries(styles)) {
    const [rawRow, rawCol] = key.split(':');
    let row = Number(rawRow);
    let col = Number(rawCol);
    const index = axis === 'row' ? row : col;
    if (op === 'delete' && index >= at && index < at + count) continue;
    if (op === 'insert' && index >= at) {
      if (axis === 'row') row += count;
      else col += count;
    } else if (op === 'delete' && index >= at + count) {
      if (axis === 'row') row -= count;
      else col -= count;
    }
    next[styleKey(row, col)] = style;
  }
  return next;
}

/** Moves the sizes keyed by row or column index the same way the rows or columns themselves move. */
export function shiftSizes(
  widths: Record<number, number>,
  at: number,
  count: number,
  op: StructureOp
): Record<number, number> {
  const next: Record<number, number> = {};
  for (const [rawIndex, width] of Object.entries(widths)) {
    const index = Number(rawIndex);
    if (op === 'delete' && index >= at && index < at + count) continue;
    let moved = index;
    if (op === 'insert' && index >= at) moved = index + count;
    else if (op === 'delete' && index >= at + count) moved = index - count;
    next[moved] = width;
  }
  return next;
}

/** Where a cursor address lands after rows or columns were inserted or deleted. */
export function remapAddress(
  addr: CellAddress,
  axis: StructureAxis,
  at: number,
  count: number,
  op: StructureOp
): CellAddress {
  const index = axis === 'row' ? addr.row : addr.col;
  let moved = index;
  if (op === 'insert' && index >= at) {
    moved = index + count;
  } else if (op === 'delete') {
    if (index >= at + count) moved = index - count;
    else if (index >= at) moved = at;
  }
  return axis === 'row' ? { ...addr, row: moved } : { ...addr, col: moved };
}

/**
 * The charts of a sheet after rows or columns moved: every chart follows the change, and
 * a chart whose cells were all removed goes with them.
 */
export function shiftCharts(
  charts: readonly SheetChart[] | undefined,
  axis: StructureAxis,
  at: number,
  count: number,
  op: StructureOp
): SheetChart[] | undefined {
  if (!charts || charts.length === 0) return charts ? [] : undefined;
  const shift = (value: number, edge: 'min' | 'max'): number => {
    if (op === 'insert') return value >= at ? value + count : value;
    if (value < at) return value;
    if (value >= at + count) return value - count;
    return edge === 'min' ? at : Math.min(value, at - 1);
  };
  return charts
    .map((chart) => {
      const next = copyChart(chart);
      if (axis === 'row') {
        next.minRow = shift(chart.minRow, 'min');
        next.maxRow = shift(chart.maxRow, 'max');
      } else {
        next.minCol = shift(chart.minCol, 'min');
        next.maxCol = shift(chart.maxCol, 'max');
      }
      return next;
    })
    .filter((chart) => chart.maxRow >= chart.minRow && chart.maxCol >= chart.minCol);
}

/**
 * Inserts or deletes rows or columns: the formula engine moves the cells and rewrites the
 * references, the sheet meta moves the styles and the column widths with them. The visible
 * grid keeps at least one row and column, and an insert that would break a limit is refused
 * before anything is written. Returns whether the sheet changed.
 */
export function applyStructureOp(
  hf: HyperFormula,
  sheetId: number,
  sheet: SheetMeta,
  axis: StructureAxis,
  op: StructureOp,
  at: number,
  count: number
): boolean {
  const { height, width } = hf.getSheetDimensions(sheetId);
  const span = axis === 'row' ? height : width;
  const start = Math.max(0, Math.min(at, span));
  const wanted = Math.max(1, Math.round(count));
  const moved = op === 'insert' ? wanted : Math.min(wanted, span - start, span - 1);
  if (op === 'delete' && moved <= 0) return false;
  if (op === 'insert') {
    const rows = axis === 'row' ? span + wanted : span;
    const cols = axis === 'col' ? span + wanted : span;
    const problem = sheetSizeProblem(`Sheet "${sheet.name}"`, rows, cols);
    if (problem) throw new Error(problem);
    if (axis === 'row') hf.addRows(sheetId, [start, wanted]);
    else hf.addColumns(sheetId, [start, wanted]);
  } else {
    if (axis === 'row') hf.removeRows(sheetId, [start, moved]);
    else hf.removeColumns(sheetId, [start, moved]);
  }
  sheet.styles = shiftStyles(sheet.styles, axis, start, moved, op);
  if (axis === 'col') {
    sheet.colWidths = shiftSizes(sheet.colWidths, start, moved, op);
  } else if (sheet.rowHeights) {
    sheet.rowHeights = shiftSizes(sheet.rowHeights, start, moved, op);
  }
  sheet.merges = shiftMerges(sheet.merges, axis, start, moved, op);
  // The filter and the rules point at cells, so they follow the cells they cover.
  sheet.filter = shiftFilter(sheet.filter, axis, start, moved, op);
  sheet.conditionalFormats = shiftConditionalRules(sheet.conditionalFormats, axis, start, moved, op);
  sheet.charts = shiftCharts(sheet.charts, axis, start, moved, op);
  // The rows and columns hidden by hand follow the ones that were hidden before the move.
  sheet.hiddenRows = axis === 'row' ? shiftHidden(sheet.hiddenRows, start, moved, op) : sheet.hiddenRows;
  sheet.hiddenCols = axis === 'col' ? shiftHidden(sheet.hiddenCols, start, moved, op) : sheet.hiddenCols;
  if (axis === 'row') {
    sheet.rows = Math.max(1, sheet.rows + (op === 'insert' ? wanted : -moved));
  } else {
    sheet.cols = Math.max(1, sheet.cols + (op === 'insert' ? wanted : -moved));
  }
  return true;
}
