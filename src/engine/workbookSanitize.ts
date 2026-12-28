import type {
  CellBorders,
  CellStyle,
  HorizontalAlign,
  NumberFormat,
  ParsedSheetData,
  VerticalAlign,
} from '../types/grid';
import { sanitizeKeyed } from './cellMeta';
import { isCurrencyCode } from './currency';
import { MAX_COL_WIDTH, MIN_COL_WIDTH } from './gridDefaults';
import { MAX_COLUMNS, MAX_ROWS } from './limits';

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

/**
 * Computes the farthest row and column reached by valid sheet metadata so template
 * styles, row heights, wide columns, merges, and sibling features stay visible after
 * reload without letting whole-column bands bloat a small sheet to MAX_ROWS.
 */
export function metadataExtent(
  sheetData: ParsedSheetData,
  sanitized: {
    styles: Record<string, CellStyle>;
    colWidths: Record<number, number>;
    rowHeights?: Record<number, number>;
    comments?: Record<string, unknown>;
    hyperlinks?: Record<string, unknown>;
    validations: readonly { minRow: number; maxRow: number; minCol: number; maxCol: number }[];
  }
): { rows: number; cols: number } {
  let rows = 0;
  let cols = 0;
  const extendKeyed = (record: Record<string, unknown> | undefined) => {
    if (!record) return;
    for (const key of Object.keys(record)) {
      const [r, c] = key.split(':').map(Number);
      if (r + 1 > rows) rows = r + 1;
      if (c + 1 > cols) cols = c + 1;
    }
  };
  const extendRange = (candidate: unknown, skipFullAxis: boolean) => {
    if (!candidate || typeof candidate !== 'object') return;
    const { minRow, maxRow, minCol, maxCol } = candidate as Record<string, unknown>;
    if (
      typeof minRow !== 'number' || typeof maxRow !== 'number' ||
      typeof minCol !== 'number' || typeof maxCol !== 'number' ||
      !Number.isInteger(minRow) || !Number.isInteger(maxRow) ||
      !Number.isInteger(minCol) || !Number.isInteger(maxCol) ||
      minRow < 0 || minCol < 0 || maxRow < minRow || maxCol < minCol ||
      minRow >= MAX_ROWS || minCol >= MAX_COLUMNS
    ) {
      return;
    }
    const rowEnd = skipFullAxis && maxRow >= MAX_ROWS - 1 ? minRow + 1 : Math.min(MAX_ROWS, maxRow + 1);
    const colEnd = skipFullAxis && maxCol >= MAX_COLUMNS - 1 ? minCol + 1 : Math.min(MAX_COLUMNS, maxCol + 1);
    if (rowEnd > rows) rows = rowEnd;
    if (colEnd > cols) cols = colEnd;
  };

  extendKeyed(sanitized.styles);
  extendKeyed(sanitized.comments);
  extendKeyed(sanitized.hyperlinks);
  for (const col of Object.keys(sanitized.colWidths).map(Number)) {
    if (col + 1 > cols) cols = col + 1;
  }
  if (sanitized.rowHeights) {
    for (const row of Object.keys(sanitized.rowHeights).map(Number)) {
      if (row + 1 > rows) rows = row + 1;
    }
  }
  for (const rule of sanitized.validations) extendRange(rule, true);
  if (Array.isArray(sheetData.merges)) {
    for (const merge of sheetData.merges) {
      if (
        merge && typeof merge === 'object' &&
        Number.isInteger(merge.maxRow) && merge.maxRow < MAX_ROWS &&
        Number.isInteger(merge.maxCol) && merge.maxCol < MAX_COLUMNS
      ) {
        extendRange(merge, false);
      }
    }
  }
  if (Array.isArray(sheetData.conditionalFormats)) {
    for (const rule of sheetData.conditionalFormats) extendRange(rule, true);
  }
  if (Array.isArray(sheetData.charts)) {
    for (const chart of sheetData.charts) extendRange(chart, false);
  }
  extendRange(sheetData.filter, true);
  extendRange(sheetData.pageSetup?.area, false);
  return { rows, cols };
}
