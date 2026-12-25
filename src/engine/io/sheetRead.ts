import * as XLSX from 'xlsx';
import type {
  AutoFilter,
  CellComment,
  CellHyperlink,
  CellStyle,
  ConditionalFormatRule,
  MergeRect,
  ParsedSheetData,
  PageSetup,
  RawCellValue,
  UnsafeCell,
  ValidationRule,
} from '../../types/grid';
import type { SheetChart } from '../../types/chart';
import { styleKey } from '../address';
import { date1904To1900, parseDateInput } from '../dateFormat';
import { sheetSizeProblem } from '../limits';
import { clampRowHeight } from '../rowHeights';
import { unmarkFormulaText } from './csv';
import { currencyCodeFromExcelFormat, excelFormatToNumFmt, normalizeImportedFormula } from './formats';
import { ImportError } from './errors';
import { inspectFormula } from './formulaSafety';
import type { OdsSheetExtras } from './odsStyles';
import { fillColorFromXlsxStyle } from './xlsxStyle';
import { decodeXmlEntities } from './xml';

/**
 * What the package of the spreadsheet format says of a sheet that the library
 * leaves out. Each part is read by its own reader and handed over beside the
 * library's read of the sheet.
 */
export interface FileSheetExtras {
  styles?: Record<string, CellStyle>;
  filter?: AutoFilter;
  rules?: ConditionalFormatRule[];
  charts?: SheetChart[];
  hiddenRows?: number[];
  hiddenCols?: number[];
  pageSetup?: PageSetup;
  /** The validation rules the worksheet names. */
  validations?: ValidationRule[];
  /** Comments on cells. */
  comments?: Record<string, CellComment>;
  /** Hyperlinks on cells. */
  hyperlinks?: Record<string, CellHyperlink>;
  /** Set when the lock of the sheet is on. */
  protected?: boolean;
  /** Frozen row and column counts read from the worksheet view. */
  freeze?: { rows: number; cols: number };
  /** Sheet visibility; absent means visible. */
  hidden?: 'hidden' | 'veryHidden';
}

const DMY_TEXT_DATE = /^\d{1,2}\.\d{1,2}\.\d{4}(?:[T ]\d{1,2}:\d{2}(?::\d{2})?)?$/;

const ERROR_TEXT_BY_CODE: Record<number, string> = {
  0x00: '#NULL!',
  0x07: '#DIV/0!',
  0x0f: '#VALUE!',
  0x17: '#REF!',
  0x1d: '#NAME?',
  0x24: '#NUM!',
  0x2a: '#N/A',
};

const US_THOUSANDS_INT = /^-?\d{1,3}(?:,\d{3})+$/;
const US_THOUSANDS_MULTI = /^-?\d{1,3}(?:,\d{3}){2,}$/;
const US_THOUSANDS_DEC = /^-?\d{1,3}(?:,\d{3})+\.\d+(?:[eE][+-]?\d+)?$/;
const EN_DECIMAL_HINT = /^-?\d+\.(?:\d{1,2}|\d{4,})(?:[eE][+-]?\d+)?$/;
const EN_PERCENT_HINT = /^-?\d+(?:\.\d+)?\s*%$/;
const DE_DECIMAL_NUMBER = /^-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d+(?:[eE][+-]?\d+)?$/;
const DE_LEADING_DECIMAL = /^-?,\d+(?:[eE][+-]?\d+)?$/;
const DE_THOUSANDS_INT = /^-?\d{1,3}(?:\.\d{3}){2,}$/;
const DE_PERCENT_NUMBER = /^-?(?:(?:\d{1,3}(?:\.\d{3})+|\d+),\d+|,\d+)\s*%$/;

function detectTextLocale(sheet: XLSX.WorkSheet): { preferDeNumbers: boolean; hasEnNumbers: boolean } {
  let hasDeSignal = false;
  let hasEnSignal = false;
  for (const address of Object.keys(sheet)) {
    if (address.startsWith('!')) continue;
    const cell = sheet[address];
    if (!cell || cell.f) continue;
    const raw = (typeof cell.w === 'string' ? cell.w : typeof cell.v === 'string' ? cell.v : '').trim();
    if (!raw) continue;
    if (
      DMY_TEXT_DATE.test(raw) ||
      DE_THOUSANDS_INT.test(raw) ||
      DE_LEADING_DECIMAL.test(raw) ||
      (DE_DECIMAL_NUMBER.test(raw) && !US_THOUSANDS_INT.test(raw)) ||
      DE_PERCENT_NUMBER.test(raw)
    ) {
      hasDeSignal = true;
    } else if (
      US_THOUSANDS_DEC.test(raw) ||
      US_THOUSANDS_MULTI.test(raw) ||
      EN_DECIMAL_HINT.test(raw) ||
      EN_PERCENT_HINT.test(raw)
    ) {
      hasEnSignal = true;
    }
  }
  return { preferDeNumbers: hasDeSignal && !hasEnSignal, hasEnNumbers: hasEnSignal };
}

function parseTextLocaleValue(
  rawText: string,
  locale: { preferDeNumbers: boolean; hasEnNumbers: boolean }
): { value: number; numFmt?: 'percent' } | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  if (DE_PERCENT_NUMBER.test(trimmed)) {
    const body = trimmed.replace(/\s*%$/, '');
    if (US_THOUSANDS_INT.test(body) && !locale.preferDeNumbers) return null;
    const num = Number(body.replace(/\./g, '').replace(',', '.')) / 100;
    return Number.isFinite(num) ? { value: num, numFmt: 'percent' } : null;
  }
  if (DE_DECIMAL_NUMBER.test(trimmed) || DE_LEADING_DECIMAL.test(trimmed)) {
    if (US_THOUSANDS_INT.test(trimmed) && !locale.preferDeNumbers) return null;
    const num = Number(trimmed.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(num) ? { value: num } : null;
  }
  if (DE_THOUSANDS_INT.test(trimmed) && !locale.hasEnNumbers) {
    const num = Number(trimmed.replace(/\./g, ''));
    return Number.isFinite(num) ? { value: num } : null;
  }
  return null;
}

function textDateTimeFmt(serial: number, rawText?: string): 'date' | 'datetime' | 'time' {
  if (Math.trunc(serial) === 0) return 'time';
  if (Math.abs(serial % 1) > 1e-9 || (rawText && /[T ]\d{1,2}:\d{2}/.test(rawText))) return 'datetime';
  return 'date';
}

function valueOf(cell: XLSX.CellObject): RawCellValue {
  if (cell.f) {
    const formula = normalizeImportedFormula(cell.f);
    return /^=#NULL!$/i.test(formula) ? '#NULL!' : formula;
  }
  if (cell.t === 'e') {
    return (
      (typeof cell.w === 'string' && cell.w.startsWith('#') ? cell.w : undefined) ??
      (typeof cell.v === 'number' ? ERROR_TEXT_BY_CODE[cell.v] : undefined) ??
      '#VALUE!'
    );
  }
  if (cell.t === 'n' && typeof cell.v === 'number') return cell.v;
  if (cell.t === 'b' && typeof cell.v === 'boolean') return cell.v;
  return cell.v === undefined || cell.v === null ? null : String(cell.v);
}

/**
 * The value of a cell, kept as text where its formula would make another program act. The
 * grid runs none of it, but a file written from here would carry the formula on; the text
 * stays what the file says, and the address goes to the notice. It covers a formula cell and
 * a text cell that begins with `=` alike, for the grid would write either as a formula.
 */
function keptValueOf(
  value: RawCellValue,
  row: number,
  col: number,
  unsafeCells: UnsafeCell[],
  inOds: boolean
): RawCellValue {
  if (typeof value !== 'string' || !value.startsWith('=')) return value;
  const verdict = inspectFormula(value, { inOds });
  if (verdict.safe) return value;
  unsafeCells.push({ row, col, risk: verdict.risk });
  return `'${value}`;
}

/**
 * Reads one sheet of the workbook the library made of the file. What the library
 * leaves out — the look of the cells, the frozen band, the filter, the rules, the
 * charts, the hidden lines — is read from the package by the callers and handed over
 * beside it, each for its own format. `inOds` says the file is of the text document, whose
 * pipe the library hands over as a semicolon.
 */
export function readSheet(
  workbook: XLSX.WorkBook,
  rawName: string,
  name: string,
  filename: string,
  extra?: OdsSheetExtras,
  file: FileSheetExtras = {},
  options: { inOds?: boolean; inText?: boolean; date1904?: boolean } = {}
): ParsedSheetData {
  const { inOds = false, inText = false, date1904 = false } = options;
  const sheet = workbook.Sheets[rawName];
  // The declared !ref may claim the whole grid; only real cells decide the size.
  // An uncached formula (`t === 'z'` with `f`) or a note/link cell still counts; one kept for a style alone does not.
  let rows = 0;
  let cols = 0;
  for (const address of Object.keys(sheet)) {
    if (address.startsWith('!')) continue;
    const cell = sheet[address];
    if (cell?.t === 'z' && !cell.f && !cell.c && !cell.l) continue;
    const at = XLSX.utils.decode_cell(address);
    rows = Math.max(rows, at.r + 1);
    cols = Math.max(cols, at.c + 1);
  }
  const styles: Record<string, CellStyle> = { ...(extra?.styles ?? {}), ...(file.styles ?? {}) };
  // A cell that only wears a style reaches beyond the values; the sheet is that big.
  for (const key of Object.keys(styles)) {
    const [row, col] = key.split(':').map(Number);
    if (!Number.isInteger(row) || !Number.isInteger(col)) continue;
    rows = Math.max(rows, row + 1);
    cols = Math.max(cols, col + 1);
  }
  const problem = sheetSizeProblem(`Sheet "${name}" of file "${filename}"`, rows, cols);
  if (problem) throw new ImportError('limit', `${problem} The open workbook was not changed.`);

  const colWidths: Record<number, number> = { ...(extra?.colWidths ?? {}) };
  sheet['!cols']?.forEach((column, index) => {
    if (!column) return;
    const px =
      typeof column.wpx === 'number' ? column.wpx : typeof column.wch === 'number' ? column.wch * 7 : undefined;
    if (px !== undefined && Number.isFinite(px)) {
      colWidths[index] = Math.max(56, Math.min(480, Math.round(px)));
    }
  });

  // A row a file drew taller than the rest carries its height in points; the grid draws
  // in pixels, and a point is 4/3 of a pixel. The library fills both names from the one
  // number of the file, so the points win; a producer that names pixels only still counts.
  const rowHeights: Record<number, number> = { ...(extra?.rowHeights ?? {}) };
  sheet['!rows']?.forEach((row, index) => {
    if (!row) return;
    // A height that is not a number falls through to the other name, and a file that
    // asks for any height at all still stops at the range a row may take.
    const px =
      typeof row.hpt === 'number' && Number.isFinite(row.hpt)
        ? (row.hpt * 4) / 3
        : typeof row.hpx === 'number' && Number.isFinite(row.hpx)
          ? row.hpx
          : undefined;
    if (px !== undefined) rowHeights[index] = clampRowHeight(px);
  });

  const data: RawCellValue[][] = [];
  const textCells: string[] = [];
  const unsafeCells: UnsafeCell[] = [];
  const comments: Record<string, CellComment> = {};
  const hyperlinks: Record<string, CellHyperlink> = {};
  const textLocale = inText ? detectTextLocale(sheet) : null;
  for (let r = 0; r < rows; r++) {
    const row: RawCellValue[] = [];
    for (let c = 0; c < cols; c++) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      // A text table brings back what the CSV export wrote: an apostrophe before formula-like
      // text. It comes off the field first, so the field is read like the bare one.
      const shown = cell ? valueOf(cell) : null;
      const unsafeCountBefore = unsafeCells.length;
      let rawVal = keptValueOf(inText ? unmarkFormulaText(shown) : shown, r, c, unsafeCells, inOds);
      const isUnsafeKept = unsafeCells.length > unsafeCountBefore;
      const key = styleKey(r, c);
      // A note hangs on its cell whether or not the cell holds a value; a text document forgets who wrote it.
      const note = cell?.c?.[0];
      if (note?.t) comments[key] = note.a ? { text: note.t, author: note.a } : { text: note.t };
      const link = cell?.l;
      if (link?.Target) {
        // The library hands the tooltip of the spreadsheet format over the way the part spells it, entities and all.
        const tooltip = link.Tooltip && !inOds ? decodeXmlEntities(link.Tooltip) : link.Tooltip;
        hyperlinks[key] = tooltip ? { target: link.Target, tooltip } : { target: link.Target };
      }
      // The file's own styles part knows more than the library hands over; it comes first.
      const style: CellStyle = { ...(styles[key] ?? {}) };
      if (inText && cell && !cell.f) {
        const rawText = typeof cell.w === 'string' ? cell.w : typeof rawVal === 'string' ? rawVal : '';
        const parsedTextNum = textLocale ? parseTextLocaleValue(rawText, textLocale) : null;
        if (parsedTextNum) {
          rawVal = parsedTextNum.value;
          if (parsedTextNum.numFmt && !style.numFmt) style.numFmt = parsedTextNum.numFmt;
        } else if (cell.t === 'n' && typeof rawVal === 'number') {
          // Text tables have no stored Excel format; map detected dates/times to locale-aware numFmt.
          const inferred = excelFormatToNumFmt(cell.z);
          if ((inferred === 'date' || inferred === 'datetime' || inferred === 'time') && !style.numFmt) {
            style.numFmt = textDateTimeFmt(rawVal, cell.w);
          } else if (inferred && !style.numFmt) {
            style.numFmt = inferred;
          }
        } else if (cell.t === 's' && typeof rawVal === 'string' && DMY_TEXT_DATE.test(rawVal.trim())) {
          const serial = parseDateInput(rawVal, 'de');
          if (serial !== null && serial >= 1) {
            const text = rawVal;
            rawVal = serial;
            if (!style.numFmt) style.numFmt = textDateTimeFmt(serial, text);
          }
        }
      } else {
        if (!inOds && !style.formatCode && typeof cell?.z === 'string' && cell.z && cell.z !== 'General') {
          style.formatCode = cell.z;
        }
        const numFmt = excelFormatToNumFmt(cell?.z);
        if (numFmt && !style.numFmt) style.numFmt = numFmt;
        // A money the styles part could not name may still be named by the library's format code.
        const currencyCode = currencyCodeFromExcelFormat(cell?.z);
        if (currencyCode && style.numFmt === 'currency') style.currencyCode = style.currencyCode ?? currencyCode;
        if (date1904 && !cell?.f && typeof rawVal === 'number' && (style.numFmt === 'date' || style.numFmt === 'datetime')) {
          rawVal = date1904To1900(rawVal);
        }
      }
      row.push(rawVal);
      if (
        cell &&
        !cell.f &&
        !isUnsafeKept &&
        (cell.t === 's' || cell.t === 'str') &&
        typeof rawVal === 'string' &&
        rawVal !== ''
      ) {
        textCells.push(key);
      }
      if (Object.keys(style).length === 0) {
        // The library hands over the fill of a foreign cell and nothing else.
        const fillColor = fillColorFromXlsxStyle(cell?.s);
        if (fillColor) style.fillColor = fillColor;
      }
      if (Object.keys(style).length > 0) styles[key] = style;
    }
    data.push(row);
  }
  // ODS carries its blocks in the anchor cells' spans; Excel's sheets in the !merges ranges.
  // SheetJS parses those spans for ODS files too, so the two sources agree and only merge once.
  const merges: MergeRect[] = [...(extra?.merges ?? [])];
  for (const span of sheet['!merges'] ?? []) {
    const rect = { minRow: span.s.r, maxRow: span.e.r, minCol: span.s.c, maxCol: span.e.c };
    if (!merges.some((m) => m.minRow === rect.minRow && m.maxRow === rect.maxRow && m.minCol === rect.minCol && m.maxCol === rect.maxCol)) {
      merges.push(rect);
    }
  }
  const protectedSheet = file.protected || extra?.protection?.enabled;
  const hidden = file.hidden ?? extra?.hidden;
  return {
    name,
    data,
    styles,
    colWidths,
    rowHeights,
    merges,
    frozenRows: file.freeze?.rows ?? extra?.freeze?.rows ?? 0,
    frozenCols: file.freeze?.cols ?? extra?.freeze?.cols ?? 0,
    filter: file.filter ?? extra?.filter,
    conditionalFormats: file.rules ?? extra?.conditionalFormats,
    charts: file.charts ?? extra?.charts,
    ...(textCells.length > 0 ? { textCells } : {}),
    ...(unsafeCells.length > 0 ? { unsafeCells } : {}),
    hiddenRows: file.hiddenRows ?? extra?.hiddenRows,
    hiddenCols: file.hiddenCols ?? extra?.hiddenCols,
    pageSetup: file.pageSetup,
    validations: file.validations ?? extra?.validations,
    comments: Object.keys(comments).length > 0 ? comments : undefined,
    hyperlinks: Object.keys(hyperlinks).length > 0 ? hyperlinks : undefined,
    protection: protectedSheet ? { enabled: true } : undefined,
    ...(hidden ? { hidden } : {}),
  };
}
