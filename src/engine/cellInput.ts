import type { NumberFormat, RawCellValue } from '../types/grid';
import { parseUserInput } from './address';
import { parseDateInput, parseTimeInput } from './dateFormat';
import { toCanonicalFormula, type FormulaLocale } from './formulaLocale';

/**
 * What a cell takes from what the user typed. A cell that is formatted as a date takes
 * the text as a date and holds the number of that day, so the format has something to
 * show; a cell formatted as a time does the same with the time of day. A German formula
 * enters canonically, so the engine, the display and every export see one spelling.
 *
 * The write and the check before it read the same content here, so a rule of validation
 * judges exactly what the cell would hold.
 */
export function inputContent(
  raw: string,
  numFmt: NumberFormat | undefined,
  locale: FormulaLocale,
  formatCode?: string
): RawCellValue {
  if (formatCode === '@' && raw !== '') {
    return raw.startsWith("'") ? raw : `'${raw}`;
  }
  const asDate = numFmt === 'date' || numFmt === 'datetime' ? parseDateInput(raw, locale) : null;
  if (asDate !== null) return asDate;
  const asTime = numFmt === 'time' ? parseTimeInput(raw) : null;
  if (asTime !== null) return asTime;
  return parseUserInput(toCanonicalFormula(raw, locale), locale);
}
