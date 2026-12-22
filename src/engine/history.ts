import type { HyperFormula } from 'hyperformula';
import { styleKey } from './address';
import { copyChart } from './chartFormat';
import { toCanonicalFormula } from './formulaLocale';
import { copyPivot } from './pivot/pivotDefinition';
import type { CellStyle, DefinedName, PageSetup, SheetMeta } from '../types/grid';

/**
 * The undo history of the workbook.
 *
 * Every change the user makes is one step of the history: what the cells held
 * before and after, what the sheet's own meta held before and after, the defined
 * names before and after, and the sheet list itself when sheets were added,
 * removed or renamed. A step is undone by putting the "before" back and redone by
 * putting the "after" back.
 *
 * The cells are stored the way the workbook stores them: a formula as its text, a
 * value as its value. Only the cells that hold something are kept, so a step costs
 * as much as the change did and not as much as the sheet.
 */

/** The content of a cell as the workbook stores it: the formula, or the value. */
export type CellContent = string | number | boolean | Date | null;

/** The content of a range, keyed by "row:col"; the empty cells are left out. */
export type CellMap = Record<string, CellContent>;

export interface CellDelta {
  /** The id of the sheet the cells live on; the id survives a rename of the sheet. */
  sheetId: string;
  before: CellMap;
  after: CellMap;
}

export interface MetaDelta {
  sheetId: string;
  before: SheetMeta;
  after: SheetMeta;
}

export interface HistoryEntry {
  cells: CellDelta[];
  meta: MetaDelta[];
  /** The sheet list before and after, when sheets were added, removed or renamed. */
  sheets: { before: SheetMeta[]; after: SheetMeta[] } | null;
  /**
   * The defined names before and after, when a step moved one: a name that was
   * defined, changed or taken away, and the ones the engine moved on its own when
   * a sheet was renamed or a row was inserted in the middle of a named range.
   */
  names: { before: DefinedName[]; after: DefinedName[] } | null;
  /**
   * The gesture the step belongs to. The steps of one drag share it, so that a column
   * pulled over a hundred pointer moves is one step of the history and not a hundred.
   */
  coalesce?: string;
}

/**
 * The content of the cells of a region. A formula is kept in the canonical
 * spelling, the way the workbook stores every formula.
 */
export function captureCells(
  hf: HyperFormula,
  sheetId: number,
  minRow: number,
  maxRow: number,
  minCol: number,
  maxCol: number
): CellMap {
  const cells: CellMap = {};
  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      const raw = hf.getCellSerialized({ sheet: sheetId, row, col });
      if (raw === null || raw === undefined) continue;
      cells[styleKey(row, col)] =
        typeof raw === 'string' && raw.startsWith('=') ? toCanonicalFormula(raw) : raw;
    }
  }
  return cells;
}

/** The content of every cell a sheet holds. */
export function captureSheetCells(hf: HyperFormula, sheetId: number): CellMap {
  const { height, width } = hf.getSheetDimensions(sheetId);
  if (height === 0 || width === 0) return {};
  return captureCells(hf, sheetId, 0, height - 1, 0, width - 1);
}

/** The cells that hold something and changed: what they held before and after. */
export function diffCells(before: CellMap, after: CellMap): { before: CellMap; after: CellMap } {
  const changedBefore: CellMap = {};
  const changedAfter: CellMap = {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    const was = before[key] ?? null;
    const now = after[key] ?? null;
    if (was === now) continue;
    changedBefore[key] = was;
    changedAfter[key] = now;
  }
  return { before: changedBefore, after: changedAfter };
}

/** Writes the content of a cell map into the sheet; the empty cells are cleared. */
export function applyCells(hf: HyperFormula, sheetId: number, cells: CellMap): void {
  const entries = Object.entries(cells);
  if (entries.length === 0) return;
  hf.batch(() => {
    for (const [key, content] of entries) {
      const [rowText, colText] = key.split(':');
      const row = Number(rowText);
      const col = Number(colText);
      hf.setCellContents({ sheet: sheetId, row, col }, [[content]]);
    }
  });
}

/**
 * Lets a step that stands on the stack take the state of the step that followed it in the
 * same gesture. Only a change of one sheet's meta can be joined this way: that is what a
 * drag moves, and nothing else is written while the pointer is down.
 */
export function mergeMetaSteps(into: HistoryEntry, from: HistoryEntry): boolean {
  if (into.sheets || from.sheets) return false;
  if (into.names || from.names) return false;
  if (into.cells.length > 0 || from.cells.length > 0) return false;
  if (into.meta.length !== 1 || from.meta.length !== 1) return false;
  if (into.meta[0].sheetId !== from.meta[0].sheetId) return false;
  into.meta[0].after = from.meta[0].after;
  return true;
}

/** The meta of a sheet, copied so that a later change cannot reach into it. */
export function copyMeta(sheet: SheetMeta): SheetMeta {
  return {
    ...sheet,
    colWidths: { ...sheet.colWidths },
    rowHeights: sheet.rowHeights ? { ...sheet.rowHeights } : undefined,
    styles: copyStyles(sheet.styles),
    merges: sheet.merges.map((merge) => ({ ...merge })),
    filter: sheet.filter
      ? {
          ...sheet.filter,
          columns: sheet.filter.columns.map((column) => ({
            ...column,
            values: [...column.values],
            criteria: column.criteria
              ? { ...column.criteria, conditions: column.criteria.conditions.map((c) => ({ ...c })) }
              : undefined,
          })),
        }
      : undefined,
    hiddenRows: sheet.hiddenRows ? [...sheet.hiddenRows] : undefined,
    hiddenCols: sheet.hiddenCols ? [...sheet.hiddenCols] : undefined,
    conditionalFormats: sheet.conditionalFormats?.map((rule) => ({ ...rule })),
    validations: sheet.validations?.map((rule) => ({ ...rule })),
    comments: sheet.comments ? { ...sheet.comments } : undefined,
    hyperlinks: sheet.hyperlinks ? { ...sheet.hyperlinks } : undefined,
    protection: sheet.protection ? { ...sheet.protection } : undefined,
    charts: sheet.charts?.map(copyChart),
    pageSetup: copyPageSetup(sheet.pageSetup),
    pivot: copyPivot(sheet.pivot),
  };
}

/** The page setup of a sheet, copied so that a later change cannot reach into it. */
export function copyPageSetup(setup?: PageSetup): PageSetup | undefined {
  return setup ? { ...setup, area: setup.area ? { ...setup.area } : undefined } : undefined;
}

/** The styles of a sheet, copied down to the border colours. */
export function copyStyles(styles: Record<string, CellStyle>): Record<string, CellStyle> {
  const copy: Record<string, CellStyle> = {};
  for (const [key, style] of Object.entries(styles)) {
    copy[key] = {
      ...style,
      borders: style.borders ? { ...style.borders } : undefined,
    };
  }
  return copy;
}

/** The parts of the meta that make two sheets different. */
export function metaDiffers(before: SheetMeta, after: SheetMeta): boolean {
  return (
    before.name !== after.name ||
    before.rows !== after.rows ||
    before.cols !== after.cols ||
    before.frozenRows !== after.frozenRows ||
    before.frozenCols !== after.frozenCols ||
    before.id !== after.id ||
    !sameRecord(before.colWidths, after.colWidths) ||
    !sameRecord(before.rowHeights ?? {}, after.rowHeights ?? {}) ||
    !sameStyles(before.styles, after.styles) ||
    !sameMerges(before.merges, after.merges) ||
    JSON.stringify(before.filter ?? null) !== JSON.stringify(after.filter ?? null) ||
    JSON.stringify(before.hiddenRows ?? null) !== JSON.stringify(after.hiddenRows ?? null) ||
    JSON.stringify(before.hiddenCols ?? null) !== JSON.stringify(after.hiddenCols ?? null) ||
    JSON.stringify(before.conditionalFormats ?? null) !==
      JSON.stringify(after.conditionalFormats ?? null) ||
    JSON.stringify(before.comments ?? null) !== JSON.stringify(after.comments ?? null) ||
    JSON.stringify(before.hyperlinks ?? null) !== JSON.stringify(after.hyperlinks ?? null) ||
    JSON.stringify(before.validations ?? null) !== JSON.stringify(after.validations ?? null) ||
    JSON.stringify(before.protection ?? null) !== JSON.stringify(after.protection ?? null) ||
    // A chart that an edit rebuilt lists its parts in another order than one that was
    // added, so the order of the parts does not count.
    JSON.stringify(inNameOrder(before.charts ?? null)) !== JSON.stringify(inNameOrder(after.charts ?? null)) ||
    JSON.stringify(inNameOrder(before.pivot ?? null)) !== JSON.stringify(inNameOrder(after.pivot ?? null)) ||
    JSON.stringify(before.pageSetup ?? null) !== JSON.stringify(after.pageSetup ?? null) ||
    before.hidden !== after.hidden
  );
}

/** An object with its parts in the order of their names, and the same for everything inside it. */
function inNameOrder(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(inNameOrder);
  if (!value || typeof value !== 'object') return value;
  const source = value as Record<string, unknown>;
  return Object.fromEntries(Object.keys(source).sort().map((key) => [key, inNameOrder(source[key])]));
}

function sameRecord(a: Record<number, number>, b: Record<number, number>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (a[Number(key)] !== b[Number(key)]) return false;
  }
  return true;
}

function sameStyles(a: Record<string, CellStyle>, b: Record<string, CellStyle>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (JSON.stringify(a[key] ?? null) !== JSON.stringify(b[key] ?? null)) return false;
  }
  return true;
}

function sameMerges(a: SheetMeta['merges'], b: SheetMeta['merges']): boolean {
  if (a.length !== b.length) return false;
  return a.every((merge, index) => {
    const other = b[index];
    return (
      merge.minRow === other.minRow &&
      merge.maxRow === other.maxRow &&
      merge.minCol === other.minCol &&
      merge.maxCol === other.maxCol
    );
  });
}

/** Puts the meta of a sheet back the way it was. */
export function applyMeta(sheet: SheetMeta, meta: SheetMeta): void {
  sheet.name = meta.name;
  sheet.rows = meta.rows;
  sheet.cols = meta.cols;
  sheet.colWidths = { ...meta.colWidths };
  sheet.rowHeights = meta.rowHeights ? { ...meta.rowHeights } : undefined;
  sheet.styles = copyStyles(meta.styles);
  sheet.frozenRows = meta.frozenRows;
  sheet.frozenCols = meta.frozenCols;
  sheet.merges = meta.merges.map((merge) => ({ ...merge }));
  sheet.filter = meta.filter
    ? {
        ...meta.filter,
        columns: meta.filter.columns.map((column) => ({
          ...column,
          values: [...column.values],
          criteria: column.criteria
            ? { ...column.criteria, conditions: column.criteria.conditions.map((c) => ({ ...c })) }
            : undefined,
        })),
      }
    : undefined;
  sheet.hiddenRows = meta.hiddenRows ? [...meta.hiddenRows] : undefined;
  sheet.hiddenCols = meta.hiddenCols ? [...meta.hiddenCols] : undefined;
  sheet.conditionalFormats = meta.conditionalFormats?.map((rule) => ({ ...rule }));
  sheet.validations = meta.validations?.map((rule) => ({ ...rule }));
  sheet.comments = meta.comments ? { ...meta.comments } : undefined;
  sheet.hyperlinks = meta.hyperlinks ? { ...meta.hyperlinks } : undefined;
  sheet.protection = meta.protection ? { ...meta.protection } : undefined;
  sheet.charts = meta.charts?.map(copyChart);
  sheet.pageSetup = copyPageSetup(meta.pageSetup);
  sheet.pivot = copyPivot(meta.pivot);
  sheet.hidden = meta.hidden;
}
