import type { WorkbookEngine } from '../workbookEngine';

// Text that a spreadsheet would run as a formula (CSV injection: = + - @, tab, carriage return).
export const FORMULA_PREFIX = /^(?:\s*[=+\-@]|[\t\r\n])/;
// The reader guesses the separator from the characters outside quotes, so a field that holds any
// of the candidates is quoted: alone in a column, a tab or a semicolon would outweigh the comma.
const NEEDS_QUOTES = /["\r\n,\t;|]/;

// Strictly safe formatted signed numbers, currencies, percents and scientific notation.
// Any other leading `+`/`-` (e.g. `+1+1`, `-2+3`, `-SUM(A1)`, `-A1`, `-cmd|...`) is neutralized.
const SAFE_SIGNED_NUMBER =
  /^[+-](?:(?:(?:[A-Z]{1,2})?[$€£¥₹₩]|(?:[A-Z]{3}|kr|zł)[\u0020\u00A0\u202F])[\u0020\u00A0\u202F]?)?\d+(?:[.,\u0020\u00A0\u202F]\d+)*(?:[eE][+-]?\d+)?(?:[\u0020\u00A0\u202F]?(?:%|(?:[A-Z]{1,2})?[$€£¥₹₩])|[\u0020\u00A0\u202F](?:[A-Z]{3}|kr|zł))?$/;

function csvField(shown: string, isNumberValue: boolean): string {
  if (shown === '') return '';
  const needsNeutralizing =
    FORMULA_PREFIX.test(shown) && !(isNumberValue && SAFE_SIGNED_NUMBER.test(shown));
  const safe = needsNeutralizing ? `'${shown}` : shown;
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
            : csvField(engine.cellDisplay(sheetIndex, r, c), typeof raw === 'number')
        )
        .join(',')
    )
    .join('\n')}\n`;
}
