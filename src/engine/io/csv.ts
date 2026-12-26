import type { WorkbookEngine } from '../workbookEngine';

// Text that a spreadsheet would run as a formula (CSV injection: = + - @, tab, carriage return).
export const FORMULA_PREFIX = /^(?:\s*[=+\-@]|[\t\r\n])/;
// The reader guesses the separator from the characters outside quotes, so a field that holds any
// of the candidates is quoted: alone in a column, a tab or a semicolon would outweigh the comma.
const NEEDS_QUOTES = /["\r\n,\t;|]/;

function csvField(shown: string, isStringValue: boolean): string {
  if (shown === '') return '';
  const safe = isStringValue && FORMULA_PREFIX.test(shown) ? `'${shown}` : shown;
  return NEEDS_QUOTES.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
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
