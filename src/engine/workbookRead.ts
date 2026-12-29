import { HyperFormula } from 'hyperformula';
import type { ColumnTextSample, RawCellValue, RowTextSample, SheetMeta } from '../types/grid';
import { formatEvaluatedValue, styleKey } from './address';
import { toCanonicalFormula, toLocalizedFormula, type FormulaLocale } from './formulaLocale';
import { columnWidth } from './freezePanes';

/**
 * The read side of the workbook: cell text, evaluated values and the matrix an export
 * walks. Free functions around the engine, so the engine class stays the mutation core
 * - the same seam the sort, fill and structure modules follow.
 */

/** The formula engine numbers sheets its own way; the sheet list holds the name to look it up. */
export function sheetIdOf(hf: HyperFormula, sheets: SheetMeta[], sheetIndex: number): number {
  const sheet = sheets[sheetIndex];
  const sheetId = sheet ? hf.getSheetId(sheet.name) : undefined;
  if (sheetId === undefined) throw new Error(`There is no sheet ${sheetIndex + 1} in this workbook.`);
  return sheetId;
}

/** The text of a cell that holds a value rather than a formula. */
function valueTextOf(hf: HyperFormula, address: { sheet: number; row: number; col: number }): string {
  const val = hf.getCellValue(address);
  if (val === null || val === undefined) return '';
  if (typeof val === 'object' && 'value' in val) return String(val.value);
  return String(val);
}

/** The cell's content in the canonical spelling, the way the workbook stores it. */
export function rawInputOf(
  hf: HyperFormula,
  sheets: SheetMeta[],
  sheetIndex: number,
  row: number,
  col: number
): string {
  const address = { sheet: sheetIdOf(hf, sheets, sheetIndex), row, col };
  const formula = hf.getCellFormula(address);
  if (formula !== undefined) return toCanonicalFormula(formula);
  return valueTextOf(hf, address);
}

/**
 * The cell's content for a fill or a replacement, which write back what they read: a text
 * literal keeps the apostrophe the engine stores it with, so `'=1+1` does not become a formula
 * and `'00123` not a number on the way back.
 */
export function literalInputOf(
  hf: HyperFormula,
  sheets: SheetMeta[],
  sheetIndex: number,
  row: number,
  col: number
): string {
  const address = { sheet: sheetIdOf(hf, sheets, sheetIndex), row, col };
  const raw = rawInputOf(hf, sheets, sheetIndex, row, col);
  const serialized = hf.getCellSerialized(address);
  return typeof serialized === 'string' && serialized.startsWith("'") && !raw.startsWith("'") ? `'${raw}` : raw;
}

/** The cell's content as the interface shows it. */
export function displayInputOf(
  hf: HyperFormula,
  sheets: SheetMeta[],
  sheetIndex: number,
  row: number,
  col: number,
  locale: FormulaLocale
): string {
  const address = { sheet: sheetIdOf(hf, sheets, sheetIndex), row, col };
  const formula = hf.getCellFormula(address);
  if (formula !== undefined) return toLocalizedFormula(formula, locale);
  const val = hf.getCellValue(address);
  if (typeof val === 'number' && locale === 'de') {
    return String(val).replace('.', ',');
  }
  return valueTextOf(hf, address);
}

/** The bounding box of the cells a sheet holds, which is often smaller than its visible grid. */
export function contentSizeOf(hf: HyperFormula, sheets: SheetMeta[], sheetIndex: number): { rows: number; cols: number } {
  const { height, width } = hf.getSheetDimensions(sheetIdOf(hf, sheets, sheetIndex));
  return { rows: height, cols: width };
}

/**
 * What a column shows, row by row, for as far as the sheet holds data. A column that is
 * fitted reads its content from here, so it never walks the empty rest of the grid.
 */
export function columnTextSamplesOf(
  hf: HyperFormula,
  sheets: SheetMeta[],
  sheetIndex: number,
  col: number,
  locale: FormulaLocale = 'en'
): ColumnTextSample[] {
  const sheet = sheets[sheetIndex];
  if (!sheet) return [];
  const { rows, cols } = contentSizeOf(hf, sheets, sheetIndex);
  if (col >= cols) return [];
  const samples: ColumnTextSample[] = [];
  for (let r = 0; r < rows; r++) {
    const style = sheet.styles[styleKey(r, col)];
    const { display, isNumeric } = formatEvaluatedValue(
      hf.getCellValue({ sheet: sheetIdOf(hf, sheets, sheetIndex), row: r, col }),
      style?.numFmt,
      locale,
      style?.currencyCode,
      style?.decimals,
      style?.formatCode
    );
    samples.push({ text: display, numeric: isNumeric });
  }
  return samples;
}

/**
 * What a row shows, column by column, for as far as the sheet holds data. A row that is
 * fitted reads its content from here; a cell that wraps says how much room its column
 * leaves it, so the height can count the lines it needs.
 */
export function rowTextSamplesOf(
  hf: HyperFormula,
  sheets: SheetMeta[],
  sheetIndex: number,
  row: number,
  locale: FormulaLocale = 'en'
): RowTextSample[] {
  const sheet = sheets[sheetIndex];
  if (!sheet) return [];
  const { rows, cols } = contentSizeOf(hf, sheets, sheetIndex);
  if (row >= rows) return [];
  const samples: RowTextSample[] = [];
  for (let c = 0; c < cols; c++) {
    const style = sheet.styles[styleKey(row, c)];
    const { display, isNumeric } = formatEvaluatedValue(
      hf.getCellValue({ sheet: sheetIdOf(hf, sheets, sheetIndex), row, col: c }),
      style?.numFmt,
      locale,
      style?.currencyCode,
      style?.decimals,
      style?.formatCode
    );
    samples.push({
      text: display,
      numeric: isNumeric,
      wrap: style?.wrap === true,
      columnWidth: columnWidth(sheet, c),
    });
  }
  return samples;
}

/** How far a column's data reaches: the last occupied row, counted from one. */
export function columnExtentOf(hf: HyperFormula, sheets: SheetMeta[], sheetIndex: number, col: number): number {
  const sheet = sheets[sheetIndex];
  if (!sheet) return 0;
  const { rows } = contentSizeOf(hf, sheets, sheetIndex);
  for (let r = rows - 1; r >= 0; r--) {
    if (hf.getCellSerialized({ sheet: sheetIdOf(hf, sheets, sheetIndex), row: r, col }) !== null) return r + 1;
  }
  return 0;
}

/**
 * The sheet as a matrix of stored values, or of formulas in the canonical spelling when
 * `includeFormulas` is set. Only the stored cells decide the matrix's size.
 */
export function extractSheetMatrixOf(
  hf: HyperFormula,
  sheets: SheetMeta[],
  sheetIndex: number,
  includeFormulas = true
): RawCellValue[][] {
  const sheetId = sheetIdOf(hf, sheets, sheetIndex);
  const { height, width } = hf.getSheetDimensions(sheetId);
  let lastRow = -1;
  let lastCol = -1;
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      if (hf.getCellSerialized({ sheet: sheetId, row: r, col: c }) !== null) {
        if (r > lastRow) lastRow = r;
        if (c > lastCol) lastCol = c;
      }
    }
  }
  if (lastRow === -1 || lastCol === -1) return [[]];
  const matrix: RawCellValue[][] = [];
  for (let r = 0; r <= lastRow; r++) {
    const rowArr: RawCellValue[] = [];
    for (let c = 0; c <= lastCol; c++) {
      if (includeFormulas) {
        const formula = hf.getCellFormula({ sheet: sheetId, row: r, col: c });
        if (formula !== undefined) {
          rowArr.push(toCanonicalFormula(formula));
          continue;
        }
      }
      const val = hf.getCellValue({ sheet: sheetId, row: r, col: c });
      if (val === null || val === undefined || (includeFormulas && val === '')) rowArr.push(null);
      else if (typeof val === 'object' && 'value' in val) rowArr.push(String(val.value));
      else rowArr.push(val as RawCellValue);
    }
    matrix.push(rowArr);
  }
  return matrix;
}

/**
 * Cell keys ("row:col") stored as explicit text literals (leading apostrophe in the
 * formula engine), such as neutralized unsafe formulas or literal `'=...'` text.
 */
export function extractTextCellsOf(
  hf: HyperFormula,
  sheets: SheetMeta[],
  sheetIndex: number
): string[] {
  const sheetId = sheetIdOf(hf, sheets, sheetIndex);
  const { height, width } = hf.getSheetDimensions(sheetId);
  const keys: string[] = [];
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const raw = hf.getCellSerialized({ sheet: sheetId, row: r, col: c });
      if (typeof raw === 'string' && raw.startsWith("'") && raw.length > 1) {
        keys.push(styleKey(r, c));
      }
    }
  }
  return keys;
}
