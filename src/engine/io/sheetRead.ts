import * as XLSX from 'xlsx';
import type {
  AutoFilter,
  CellStyle,
  ConditionalFormatRule,
  MergeRect,
  ParsedSheetData,
  PageSetup,
  RawCellValue,
  UnsafeCell,
} from '../../types/grid';
import type { SheetChart } from '../../types/chart';
import { styleKey } from '../address';
import { sheetSizeProblem } from '../limits';
import { clampRowHeight } from '../rowHeights';
import { currencyCodeFromExcelFormat, excelFormatToNumFmt, normalizeImportedFormula } from './formats';
import { ImportError } from './errors';
import { inspectFormula } from './formulaSafety';
import type { OdsSheetExtras } from './odsStyles';
import { fillColorFromXlsxStyle } from './xlsxStyle';

function valueOf(cell: XLSX.CellObject): RawCellValue {
  if (cell.f) return normalizeImportedFormula(cell.f);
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
  fileStyles?: Record<string, CellStyle>,
  fileFilter?: AutoFilter,
  fileRules?: ConditionalFormatRule[],
  fileCharts?: SheetChart[],
  fileHiddenRows?: number[],
  fileHiddenCols?: number[],
  filePageSetup?: PageSetup,
  inOds = false
): ParsedSheetData {
  const sheet = workbook.Sheets[rawName];
  // The declared !ref may claim the whole grid; only real cells decide the size.
  let rows = 0;
  let cols = 0;
  for (const address of Object.keys(sheet)) {
    if (address.startsWith('!') || sheet[address]?.t === 'z') continue;
    const cell = XLSX.utils.decode_cell(address);
    rows = Math.max(rows, cell.r + 1);
    cols = Math.max(cols, cell.c + 1);
  }
  const styles: Record<string, CellStyle> = { ...(extra?.styles ?? {}), ...(fileStyles ?? {}) };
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
  const unsafeCells: UnsafeCell[] = [];
  for (let r = 0; r < rows; r++) {
    const row: RawCellValue[] = [];
    for (let c = 0; c < cols; c++) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      row.push(keptValueOf(cell ? valueOf(cell) : null, r, c, unsafeCells, inOds));
      const key = styleKey(r, c);
      // The file's own styles part knows more than the library hands over; it comes first.
      const style: CellStyle = { ...(styles[key] ?? {}) };
      const numFmt = excelFormatToNumFmt(cell?.z);
      if (numFmt && !style.numFmt) style.numFmt = numFmt;
      // A money the styles part could not name may still be named by the library's format code.
      const currencyCode = currencyCodeFromExcelFormat(cell?.z);
      if (currencyCode && style.numFmt === 'currency') style.currencyCode = style.currencyCode ?? currencyCode;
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
  return {
    name,
    data,
    styles,
    colWidths,
    rowHeights,
    merges,
    frozenRows: extra?.freeze?.rows ?? 0,
    frozenCols: extra?.freeze?.cols ?? 0,
    filter: fileFilter ?? extra?.filter,
    conditionalFormats: fileRules ?? extra?.conditionalFormats,
    charts: fileCharts ?? extra?.charts,
    ...(unsafeCells.length > 0 ? { unsafeCells } : {}),
    hiddenRows: fileHiddenRows ?? extra?.hiddenRows,
    hiddenCols: fileHiddenCols ?? extra?.hiddenCols,
    pageSetup: filePageSetup,
  };
}
