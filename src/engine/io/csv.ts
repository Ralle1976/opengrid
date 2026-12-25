import type { RawCellValue } from '../../types/grid';
import type { WorkbookEngine } from '../workbookEngine';

// Text that a spreadsheet would run as a formula (CSV injection: = + - @, tab, carriage return).
const FORMULA_PREFIX = /^(?:\s*[=+\-@]|[\t\r\n])/;
const NEEDS_QUOTES = /["\r\n,]/;

function csvField(shown: string, isStringValue: boolean): string {
  if (shown === '') return '';
  const safe = isStringValue && FORMULA_PREFIX.test(shown) ? `'${shown}` : shown;
  return NEEDS_QUOTES.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * Takes off the apostrophe the CSV export puts before formula-like text, and only that one: an
 * apostrophe that is part of the text, as in `'Twas`, stays. A text table is read through here,
 * so what an export wrote comes back as the text it was written from.
 */
export function unmarkFormulaText(value: RawCellValue): RawCellValue {
  if (typeof value !== 'string' || !value.startsWith("'")) return value;
  const text = value.slice(1);
  return FORMULA_PREFIX.test(text) ? text : value;
}

export function buildCsvString(engine: WorkbookEngine, sheetIndex: number): string {
  const matrix = engine.extractSheetMatrix(sheetIndex, false);
  if (matrix.length === 1 && matrix[0].length === 0) return '';
  return `${matrix
    .map((row, r) =>
      row
        .map((raw, c) =>
          raw === null || raw === undefined
            ? ''
            : csvField(engine.cellDisplay(sheetIndex, r, c), typeof raw === 'string')
        )
        .join(',')
    )
    .join('\n')}\n`;
}
