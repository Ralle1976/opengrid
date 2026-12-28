import { HyperFormula } from 'hyperformula';
import type {
  CellBorders,
  CellStyle,
  HorizontalAlign,
  NumberFormat,
  ParsedDefinedName,
  ParsedSheetData,
  RawCellValue,
  SheetMeta,
  VerticalAlign,
} from '../types/grid';
import { styleKey } from './address';
import { sanitizeKeyed } from './cellMeta';
import { isCurrencyCode } from './currency';
import { toCanonicalFormula } from './formulaLocale';
import { registerFormulaParity } from './formulaParity';
import { sanitizeFilter } from './autofilter';
import { sanitizeConditionalRules } from './conditionalFormat';
import { sanitizeCharts } from './chartFormat';
import { sanitizeComments } from './comments';
import {
  COLUMN_BUFFER,
  DEFAULT_COLS,
  DEFAULT_ROWS,
  MAX_COL_WIDTH,
  MIN_COL_WIDTH,
  ROW_BUFFER,
} from './gridDefaults';
import { clampFreeze } from './freezePanes';
import { sanitizeHidden } from './hidden';
import { sanitizeHyperlinks } from './hyperlinks';
import { MAX_COLUMNS, MAX_ROWS, MAX_SHEETS, sheetSizeProblem } from './limits';
import { sanitizeMerges } from './merges';
import { sanitizeRowHeights } from './rowHeights';
import { sanitizePageSetup } from './pageSetup';
import { sanitizeProtection } from './protection';
import { loadNames } from './names';
import { sanitizePivot } from './pivot/pivotDefinition';
import { rewriteSheetReferences, uniqueSheetNames } from './sheetNames';
import { renameRuleSheets, sanitizeRules } from './validation';

/** What loading leaves behind: an engine that holds the sheets and the names, and the names it could not take. */
export interface LoadedEngine {
  hf: HyperFormula;
  sheets: SheetMeta[];
  refusedNames: string[];
}

/**
 * Builds a fresh engine that holds the given sheets and names. When a sheet is refused,
 * nothing comes back: the engine is dropped and with it every trace of the failed load.
 */
export function buildWorkbook(source: ParsedSheetData[], definedNames: ParsedDefinedName[]): LoadedEngine {
  registerFormulaParity();
  const hf = HyperFormula.buildEmpty({ licenseKey: 'gpl-v3', precisionRounding: 14 });
  try {
    const { renames } = planSheetNames(source);
    const sheets = fillWorkbook(hf, source);
    const refusedNames = loadNames(hf, sheets, definedNames, renames);
    // Loading is the first entry of the new history; undoing it would empty every sheet.
    hf.clearUndoStack();
    return { hf, sheets, refusedNames };
  } catch (error) {
    // Only half filled, so the engine is dropped.
    hf.destroy();
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${reason} The open workbook was not changed.`);
  }
}

function loadCellContent(
  cell: RawCellValue,
  renames: Map<string, string>,
  keepAsText: boolean
): RawCellValue {
  if (typeof cell !== 'string') return cell;
  if (keepAsText && cell !== '') return `'${cell}`;
  if (cell.startsWith('=')) {
    const canonical = toCanonicalFormula(cell);
    return `=${rewriteSheetReferences(canonical.slice(1), renames)}`;
  }
  return cell;
}

function planSheetNames(source: ParsedSheetData[]): { names: string[]; renames: Map<string, string> } {
  const names = uniqueSheetNames(
    source.map((sheet, index) =>
      typeof sheet?.name === 'string' && sheet.name.trim() ? sheet.name : `Sheet${index + 1}`
    )
  );
  const renames = new Map<string, string>();
  source.forEach((sheet, index) => {
    if (typeof sheet?.name === 'string' && names[index] !== sheet.name) {
      renames.set(sheet.name, names[index]);
    }
  });
  return { names, renames };
}

const HORIZONTAL_ALIGNS = new Set<HorizontalAlign>(['auto', 'left', 'center', 'right']);
const VERTICAL_ALIGNS = new Set<VerticalAlign>(['top', 'middle', 'bottom']);
const NUMBER_FORMATS = new Set<NumberFormat>([
  'general',
  'currency',
  'percent',
  'number',
  'date',
  'datetime',
  'time',
  'scientific',
  'accounting',
]);
const XML_CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

function sanitizeHexColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const match = /^#?([0-9a-fA-F]{6})$/.exec(value.trim());
  return match ? match[1].toUpperCase() : undefined;
}

/** Validates and clamps column widths from a file or stored session to valid column indices. */
export function sanitizeColWidths(raw: unknown, cols: number): Record<number, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const next: Record<number, number> = {};
  for (const [rawIndex, rawWidth] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d+$/.test(rawIndex)) continue;
    const index = Number(rawIndex);
    if (!Number.isInteger(index) || index < 0 || index >= cols) continue;
    if (typeof rawWidth !== 'number' || !Number.isFinite(rawWidth) || rawWidth <= 0) continue;
    next[index] = Math.max(MIN_COL_WIDTH, Math.min(MAX_COL_WIDTH, Math.round(rawWidth)));
  }
  return next;
}

/** Validates cell styles field by field against strict allowlists and grid bounds. */
export function sanitizeStyles(
  raw: unknown,
  sheet: { rows: number; cols: number }
): Record<string, CellStyle> {
  return (
    sanitizeKeyed(raw, sheet, (candidate) => {
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;
      const src = candidate as Record<string, unknown>;
      const clean: CellStyle = {};
      if (src.bold === true) clean.bold = true;
      if (src.italic === true) clean.italic = true;
      if (src.underline === true) clean.underline = true;
      if (src.strike === true) clean.strike = true;
      if (src.wrap === true) clean.wrap = true;
      if (typeof src.locked === 'boolean') clean.locked = src.locked;
      if (typeof src.align === 'string' && HORIZONTAL_ALIGNS.has(src.align as HorizontalAlign)) {
        clean.align = src.align as HorizontalAlign;
      }
      if (typeof src.valign === 'string' && VERTICAL_ALIGNS.has(src.valign as VerticalAlign)) {
        clean.valign = src.valign as VerticalAlign;
      }
      if (typeof src.numFmt === 'string' && NUMBER_FORMATS.has(src.numFmt as NumberFormat)) {
        clean.numFmt = src.numFmt as NumberFormat;
      }
      if (
        typeof src.formatCode === 'string' &&
        src.formatCode.length > 0 &&
        src.formatCode.length <= 256 &&
        !XML_CONTROL_CHARS.test(src.formatCode)
      ) {
        clean.formatCode = src.formatCode;
      }
      if (src.decimals === 0 || src.decimals === 2) clean.decimals = src.decimals;
      if (typeof src.currencyCode === 'string') {
        const code = src.currencyCode.toUpperCase();
        if (isCurrencyCode(code)) clean.currencyCode = code;
      }
      const fontColor = sanitizeHexColor(src.fontColor);
      if (fontColor) clean.fontColor = fontColor;
      const fillColor = sanitizeHexColor(src.fillColor);
      if (fillColor) clean.fillColor = fillColor;
      if (src.borders && typeof src.borders === 'object' && !Array.isArray(src.borders)) {
        const b = src.borders as Record<string, unknown>;
        const borders: CellBorders = {};
        const top = sanitizeHexColor(b.top);
        const right = sanitizeHexColor(b.right);
        const bottom = sanitizeHexColor(b.bottom);
        const left = sanitizeHexColor(b.left);
        if (top) borders.top = top;
        if (right) borders.right = right;
        if (bottom) borders.bottom = bottom;
        if (left) borders.left = left;
        if (Object.keys(borders).length > 0) clean.borders = borders;
      }
      return Object.keys(clean).length > 0 ? clean : null;
    }) ?? {}
  );
}

/** Fills a fresh formula engine from the given sheets; throws before returning anything unusable. */
export function fillWorkbook(hf: HyperFormula, source: ParsedSheetData[]): SheetMeta[] {
  if (source.length > MAX_SHEETS) {
    throw new Error(
      `The workbook has ${source.length} sheets, which is more than the ${MAX_SHEETS} sheets supported.`
    );
  }
  // Names are fixed first: a formula may point at a sheet whose name changes on the way.
  const { names, renames } = planSheetNames(source);
  const stamp = Date.now();

  return source.map((sheetData, index) => {
    const name = names[index];
    if (!sheetData || !Array.isArray(sheetData.data) || sheetData.data.some((row) => !Array.isArray(row))) {
      throw new Error(`Sheet "${name}" is not a table of rows and columns.`);
    }
    const cols = sheetData.data.reduce((widest, row) => Math.max(widest, row.length), 0);
    const problem = sheetSizeProblem(`Sheet "${name}"`, sheetData.data.length, cols);
    if (problem) throw new Error(problem);

    const added = hf.addSheet(name);
    const sheetId = hf.getSheetId(added);
    if (sheetId === undefined) throw new Error(`Sheet "${name}" could not be created.`);
    const textCellSet = new Set(sheetData.textCells ?? []);
    const unsafeCellSet = new Set((sheetData.unsafeCells ?? []).map((cell) => styleKey(cell.row, cell.col)));
    if (sheetData.data.length > 0) {
      hf.setSheetContent(
        sheetId,
        sheetData.data.map((row, r) =>
          row.map((cell, c) => {
            const key = styleKey(r, c);
            const isUnsafe = unsafeCellSet.has(key);
            const keepText =
              !isUnsafe &&
              (textCellSet.has(key) || sheetData.styles?.[key]?.formatCode === '@');
            const safeCell =
              isUnsafe && typeof cell === 'string' && cell.startsWith('=') ? `'${cell}` : cell;
            return loadCellContent(safeCell, renames, keepText);
          })
        )
      );
    }
    const rows = Math.min(MAX_ROWS, Math.max(DEFAULT_ROWS, sheetData.data.length + ROW_BUFFER));
    const columns = Math.min(MAX_COLUMNS, Math.max(DEFAULT_COLS, cols + COLUMN_BUFFER));
    // A saved band belongs to the sheet it was saved from; the grid may have grown or shrunk since.
    const freeze = clampFreeze(sheetData.frozenRows, sheetData.frozenCols, { rows, cols: columns });
    const sheet = {
      id: `sheet-${index + 1}-${stamp}`,
      name: added,
      rows,
      cols: columns,
      colWidths: sanitizeColWidths(sheetData.colWidths, MAX_COLUMNS),
      rowHeights: sanitizeRowHeights(sheetData.rowHeights, rows),
      styles: sanitizeStyles(sheetData.styles, { rows: MAX_ROWS, cols: MAX_COLUMNS }),
      frozenRows: freeze.rows,
      frozenCols: freeze.cols,
      merges: sanitizeMerges(sheetData.merges, { rows, cols: columns, frozenRows: freeze.rows, frozenCols: freeze.cols }),
    };
    const charts = sanitizeCharts(sheetData.charts, sheet);
    const redirectedRules =
      renames.size > 0 && sheetData.conditionalFormats
        ? sheetData.conditionalFormats.map((rule) => ({
            ...rule,
            value: rule.value.startsWith('=')
              ? `=${rewriteSheetReferences(rule.value.slice(1), renames)}`
              : rule.value,
            ...(rule.value2?.startsWith('=')
              ? { value2: `=${rewriteSheetReferences(rule.value2.slice(1), renames)}` }
              : {}),
          }))
        : sheetData.conditionalFormats;
    // A list from a range, or a bound that is a formula, follows a renamed sheet the same way.
    const validations = sanitizeRules(renameRuleSheets(sheetData.validations, renames), sheet);
    return {
      ...sheet,
      // A filter, its rules and the charts come from a file or a saved session, so they are cut to the sheet.
      filter: sanitizeFilter(sheetData.filter, sheet),
      hiddenRows: sanitizeHidden(sheetData.hiddenRows, rows),
      hiddenCols: sanitizeHidden(sheetData.hiddenCols, columns),
      conditionalFormats: sanitizeConditionalRules(redirectedRules, sheet),
      validations: validations.length > 0 ? validations : undefined,
      // A note and a link stay with the cells of the sheet; what lies beyond it is left out.
      comments: sanitizeComments(sheetData.comments, sheet),
      hyperlinks: sanitizeHyperlinks(sheetData.hyperlinks, sheet, renames),
      protection: sanitizeProtection(sheetData.protection),
      charts: charts.length > 0 ? charts : undefined,
      pageSetup: sanitizePageSetup(sheetData.pageSetup, sheet),
      // A source sheet that got another name on the way in is found under that name again.
      pivot: sanitizePivot(sheetData.pivot, renames),
      ...(sheetData.hidden ? { hidden: sheetData.hidden } : {}),
    };
  });
}
