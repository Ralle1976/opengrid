import { HyperFormula } from 'hyperformula';
import { shiftFilter } from './autofilter';
import { shiftConditionalRules } from './conditionalFormat';
import { copyChart } from './chartFormat';
import { placeAfterRemoval, removeKeyedLines, shiftKeyed } from './cellMeta';
import { clampFreeze } from './freezePanes';
import { shiftHidden } from './hidden';
import { shiftMerges } from './merges';
import { sheetSizeProblem } from './limits';
import { shiftRules } from './validation';
import type { CellAddress, CellBounds, SheetMeta } from '../types/grid';
import type { SheetChart } from '../types/chart';

export type StructureAxis = 'row' | 'col';
export type StructureOp = 'insert' | 'delete';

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

/** The sizes after lines were taken away at many places in one go; `gone` names them from the smallest on. */
export function removeSizes(
  widths: Record<number, number>,
  gone: readonly number[]
): Record<number, number> {
  const next: Record<number, number> = {};
  for (const [rawIndex, width] of Object.entries(widths)) {
    const landed = placeAfterRemoval(gone, Number(rawIndex));
    if (landed >= 0) next[landed] = width;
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
 * The frozen band and the print area follow the lines the way the merged blocks do: what
 * lies behind the change moves with it, an edge inside a deleted span ends up in front of the
 * span, and a print area whose cells all went prints the whole sheet again.
 */
function shiftView(sheet: SheetMeta, axis: StructureAxis, at: number, count: number, op: StructureOp): void {
  const band = axis === 'row' ? 'frozenRows' : 'frozenCols';
  const before = sheet[band];
  // The band ends where its last frozen line ends: lines that come in behind that end leave it alone.
  sheet[band] = op === 'insert' ? (at < before ? before + count : before) : at >= before ? before : Math.max(at, before - count);
  // The sheet grew or shrank a moment ago, so the band is cut to what is left of the grid.
  const freeze = clampFreeze(sheet.frozenRows, sheet.frozenCols, sheet);
  sheet.frozenRows = freeze.rows;
  sheet.frozenCols = freeze.cols;
  const area = sheet.pageSetup?.area;
  if (!area) return;
  const [moved] = shiftConditionalRules([area], axis, at, count, op) as CellBounds[];
  if (moved) sheet.pageSetup!.area = moved;
  else delete sheet.pageSetup!.area;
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
  // The styles and what single cells carry - a note, a link - are keyed by "row:col"
  // and move with the cells they belong to.
  sheet.styles = shiftKeyed(sheet.styles, axis, start, moved, op) ?? {};
  if (axis === 'col') {
    sheet.colWidths = shiftSizes(sheet.colWidths, start, moved, op);
  } else if (sheet.rowHeights) {
    sheet.rowHeights = shiftSizes(sheet.rowHeights, start, moved, op);
  }
  sheet.merges = shiftMerges(sheet.merges, axis, start, moved, op);
  sheet.comments = shiftKeyed(sheet.comments, axis, start, moved, op);
  sheet.hyperlinks = shiftKeyed(sheet.hyperlinks, axis, start, moved, op);
  // The filter and the rules point at cells, so they follow the cells they cover.
  sheet.filter = shiftFilter(sheet.filter, axis, start, moved, op);
  sheet.validations = shiftRules(sheet.validations, axis, start, moved, op);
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
  shiftView(sheet, axis, start, moved, op);
  return true;
}

/**
 * Takes rows or columns away at many places in one go: `lines` names each one that goes,
 * numbered as the sheet stands before. What a single take does - moving the cells, rewriting
 * the references, moving the look and the rest of the sheet meta - happens the same way,
 * only in one pass over the sheet instead of one per line. Returns how many lines went; the
 * grid keeps at least one row and one column, the way a single take does.
 */
export function applyStructureRemoval(
  hf: HyperFormula,
  sheetId: number,
  sheet: SheetMeta,
  axis: StructureAxis,
  lines: readonly number[]
): number {
  const { height, width } = hf.getSheetDimensions(sheetId);
  const span = axis === 'row' ? height : width;
  const gone = [...new Set(lines)].filter((line) => line >= 0 && line < span).sort((a, b) => a - b);
  if (gone.length >= span) gone.pop();
  if (gone.length === 0) return 0;
  // Lines that lie next to each other go as one run.
  const runs: [number, number][] = [];
  for (const line of gone) {
    const last = runs[runs.length - 1];
    if (last && last[0] + last[1] === line) last[1] += 1;
    else runs.push([line, 1]);
  }
  if (axis === 'row') hf.removeRows(sheetId, ...runs);
  else hf.removeColumns(sheetId, ...runs);
  sheet.styles = removeKeyedLines(sheet.styles, axis, gone) ?? {};
  sheet.comments = removeKeyedLines(sheet.comments, axis, gone);
  sheet.hyperlinks = removeKeyedLines(sheet.hyperlinks, axis, gone);
  if (axis === 'col') sheet.colWidths = removeSizes(sheet.colWidths, gone);
  else if (sheet.rowHeights) sheet.rowHeights = removeSizes(sheet.rowHeights, gone);
  // The rest is short - merged blocks, the filter, the rules, the charts, the hidden lines -
  // so each run moves it the way a single take would.
  for (let index = runs.length - 1; index >= 0; index--) {
    const [start, count] = runs[index];
    sheet.merges = shiftMerges(sheet.merges, axis, start, count, 'delete');
    sheet.filter = shiftFilter(sheet.filter, axis, start, count, 'delete');
    sheet.validations = shiftRules(sheet.validations, axis, start, count, 'delete');
    sheet.conditionalFormats = shiftConditionalRules(sheet.conditionalFormats, axis, start, count, 'delete');
    sheet.charts = shiftCharts(sheet.charts, axis, start, count, 'delete');
    sheet.hiddenRows = axis === 'row' ? shiftHidden(sheet.hiddenRows, start, count, 'delete') : sheet.hiddenRows;
    sheet.hiddenCols = axis === 'col' ? shiftHidden(sheet.hiddenCols, start, count, 'delete') : sheet.hiddenCols;
  }
  if (axis === 'row') sheet.rows = Math.max(1, sheet.rows - gone.length);
  else sheet.cols = Math.max(1, sheet.cols - gone.length);
  for (let index = runs.length - 1; index >= 0; index--) shiftView(sheet, axis, ...runs[index], 'delete');
  return gone.length;
}
