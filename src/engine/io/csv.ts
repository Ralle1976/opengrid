import type { RawCellValue } from '../../types/grid';
import type { WorkbookEngine } from '../workbookEngine';

// Text that a spreadsheet would run as a formula (CSV injection: = + - @, tab, carriage return).
const FORMULA_PREFIX = /^(?:\s*[=+\-@]|[\t\r\n])/;
const NEEDS_QUOTES = /["\r\n,]/;

function csvField(value: RawCellValue): string {
  if (value === null || value === undefined) return '';
  const text = typeof value === 'boolean' ? String(value).toUpperCase() : String(value);
  const safe = typeof value === 'string' && FORMULA_PREFIX.test(value) ? `'${value}` : text;
  return NEEDS_QUOTES.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function buildCsvString(engine: WorkbookEngine, sheetIndex: number): string {
  const matrix = engine.extractSheetMatrix(sheetIndex, false);
  if (matrix.length === 1 && matrix[0].length === 0) return '';
  return `${matrix.map((row) => row.map(csvField).join(',')).join('\n')}\n`;
}
