import type { CellAddress, CellRange, NumberFormat } from '../types/grid';
import { CURRENCY_BY_LOCALE } from './currency';
import { formatDateTimeValue, formatDateValue, formatTimeValue } from './dateFormat';
import { formatExcelCode } from './excelFormat';
import type { FormulaLocale } from './formulaLocale';
import { excelNumFmt } from './io/formats';

export function colIndexToLabel(col: number): string {
  let label = '';
  let n = col;
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

/** The column a label names: A is 0, B is 1, AA is 26. */
export function colLabelToIndex(label: string): number {
  let index = 0;
  for (const ch of label.toUpperCase()) {
    const code = ch.charCodeAt(0);
    if (code < 65 || code > 90) return -1;
    index = index * 26 + (code - 64);
  }
  return index - 1;
}

export function formatCellRef(row: number, col: number): string {
  return `${colIndexToLabel(col)}${row + 1}`;
}

export function styleKey(row: number, col: number): string {
  return `${row}:${col}`;
}

export function normalizeRange(range: CellRange): {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
} {
  return {
    minRow: Math.min(range.start.row, range.end.row),
    maxRow: Math.max(range.start.row, range.end.row),
    minCol: Math.min(range.start.col, range.end.col),
    maxCol: Math.max(range.start.col, range.end.col),
  };
}

/** A range as a user writes it, such as `A2:F8`; the dollar signs of a copy are allowed. */
const RANGE_TEXT = /^\s*\$?([A-Za-z]{1,3})\$?(\d+)(?:\s*:\s*\$?([A-Za-z]{1,3})\$?(\d+))?\s*$/;

/** The range a user typed; `null` when the text is not a range. */
export function parseRangeText(text: string): CellRange | null {
  const parts = RANGE_TEXT.exec(text);
  if (!parts) return null;
  const start = { row: Number(parts[2]) - 1, col: colLabelToIndex(parts[1]) };
  const end = parts[3] ? { row: Number(parts[4]) - 1, col: colLabelToIndex(parts[3]) } : start;
  if (start.row < 0 || end.row < 0 || start.col < 0 || end.col < 0) return null;
  return { start, end };
}

export function formatRangeRef(range: CellRange): string {
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
  const startRef = formatCellRef(minRow, minCol);
  if (minRow === maxRow && minCol === maxCol) {
    return startRef;
  }
  return `${startRef}:${formatCellRef(maxRow, maxCol)}`;
}

export function isCellInRange(addr: CellAddress, range: CellRange): boolean {
  const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
  return (
    addr.row >= minRow &&
    addr.row <= maxRow &&
    addr.col >= minCol &&
    addr.col <= maxCol
  );
}

/** Parses a range like "A1:F8" into bounds, or throws if invalid. */
export function decodeRange(text: string) {
  const range = parseRangeText(text);
  if (!range) throw new Error(`Invalid range: ${text}`);
  return normalizeRange(range);
}

/**
 * The currency a locale writes: the euro in German, the dollar in English. The
 * formatter is built once per locale, because building it is the expensive part.
 */
const CURRENCY_FORMATTER: Record<FormulaLocale, Intl.NumberFormat> = {
  de: new Intl.NumberFormat('de-DE', {
    style: 'currency',
    currency: CURRENCY_BY_LOCALE.de.code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }),
  en: new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: CURRENCY_BY_LOCALE.en.code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }),
};

/** The plain digits a locale writes, for a money whose code the formatter cannot speak. */
const PLAIN_FORMATTER: Record<FormulaLocale, Intl.NumberFormat> = {
  de: new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  en: new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
};

/**
 * The formatter of a named money, built once per money and language. A currency carries
 * its own count of decimals in the browser, the way a spreadsheet writes it: the yen
 * rounds to none, the euro and the dollar to two.
 */
const CODE_FORMATTERS = new Map<string, Intl.NumberFormat | null>();
/** The language tag `Intl` speaks for a language of the grid. */
export const INTL_LOCALE: Record<FormulaLocale, string> = { de: 'de-DE', en: 'en-US' };

function codeFormatterOf(code: string, locale: FormulaLocale): Intl.NumberFormat | null {
  const upper = code.toUpperCase();
  const key = `${locale}:${upper}`;
  if (CODE_FORMATTERS.has(key)) return CODE_FORMATTERS.get(key) ?? null;
  let formatter: Intl.NumberFormat | null = null;
  try {
    formatter = new Intl.NumberFormat(INTL_LOCALE[locale], { style: 'currency', currency: upper });
  } catch {
    // A code that is no money shows as digits and the code itself, rather than throwing.
  }
  CODE_FORMATTERS.set(key, formatter);
  return formatter;
}

const NUMBER_FMT: Record<FormulaLocale, Intl.NumberFormat> = {
  de: new Intl.NumberFormat('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: 2 }),
  en: new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }),
};

const NUMBER_INT_FMT: Record<FormulaLocale, Intl.NumberFormat> = {
  de: new Intl.NumberFormat('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  en: new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
};

const NUMBER_DEC2_FMT: Record<FormulaLocale, Intl.NumberFormat> = {
  de: new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  en: new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
};

const PERCENT_FMT: Record<FormulaLocale, Intl.NumberFormat> = {
  de: new Intl.NumberFormat('de-DE', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  en: new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }),
};

const SIMPLE_PERCENT_CODE = /^0(?:\.(0+))?%$/;
const PERCENT_CODE_FORMATTERS = new Map<string, Intl.NumberFormat>();

function percentCodeFormatter(locale: FormulaLocale, decimals: number): Intl.NumberFormat {
  const key = `${locale}:${decimals}`;
  let formatter = PERCENT_CODE_FORMATTERS.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(INTL_LOCALE[locale], {
      style: 'percent',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: false,
    });
    PERCENT_CODE_FORMATTERS.set(key, formatter);
  }
  return formatter;
}

export function isFormulaErrorValue(val: unknown): boolean {
  return (
    typeof val === 'object' &&
    val !== null &&
    'value' in val &&
    typeof (val as { value: unknown }).value === 'string' &&
    (val as { value: string }).value.startsWith('#')
  );
}

function isCanonicalFormatCode(
  formatCode: string,
  numFmt: NumberFormat | undefined,
  currencyCode?: string,
  decimals?: 0 | 2
): boolean {
  if (!numFmt || numFmt === 'general') return false;
  return (
    formatCode === excelNumFmt(numFmt, 'en', currencyCode, decimals) ||
    formatCode === excelNumFmt(numFmt, 'de', currencyCode, decimals)
  );
}

export function formatEvaluatedValue(
  val: unknown,
  numFmt: NumberFormat = 'general',
  locale: FormulaLocale = 'en',
  currencyCode?: string,
  decimals?: 0 | 2,
  formatCode?: string
): { display: string; isError: boolean; isNumeric: boolean } {
  if (val === null || val === undefined || val === '') {
    return { display: '', isError: false, isNumeric: false };
  }

  if (isFormulaErrorValue(val)) {
    return {
      display: String((val as { value: string }).value),
      isError: true,
      isNumeric: false,
    };
  }

  if (typeof val === 'string' && val.startsWith('#')) {
    return { display: val, isError: true, isNumeric: false };
  }

  if (typeof val === 'number' && Number.isFinite(val)) {
    const simplePct = numFmt === 'percent' && formatCode ? SIMPLE_PERCENT_CODE.exec(formatCode) : null;
    if (simplePct) {
      return {
        display: percentCodeFormatter(locale, simplePct[1]?.length ?? 0).format(val),
        isError: false,
        isNumeric: true,
      };
    }
    if (formatCode && formatCode !== 'General' && !isCanonicalFormatCode(formatCode, numFmt, currencyCode, decimals)) {
      const formatted = formatExcelCode(formatCode, val);
      if (formatted !== null) {
        return { display: formatted, isError: false, isNumeric: true };
      }
    }
    let display: string;
    switch (numFmt) {
      case 'currency': {
        // A named money shows its own symbol; without one the money of the language shows.
        const formatter = currencyCode ? codeFormatterOf(currencyCode, locale) : null;
        display = formatter
          ? formatter.format(val)
          : currencyCode
            ? `${PLAIN_FORMATTER[locale].format(val)} ${currencyCode.toUpperCase()}`
            : CURRENCY_FORMATTER[locale].format(val);
        break;
      }
      case 'percent':
        display = PERCENT_FMT[locale].format(val);
        break;
      case 'scientific': {
        const exp = val.toExponential(decimals ?? 2).replace('e', 'E');
        display = locale === 'de' ? exp.replace('.', ',') : exp;
        break;
      }
      case 'accounting': {
        const formatter = currencyCode ? codeFormatterOf(currencyCode, locale) : null;
        const formatAbs = (n: number) =>
          formatter
            ? formatter.format(n)
            : currencyCode
              ? `${PLAIN_FORMATTER[locale].format(n)} ${currencyCode.toUpperCase()}`
              : CURRENCY_FORMATTER[locale].format(n);
        if (val === 0) {
          const sym = currencyCode ? (currencyCode.toUpperCase()) : CURRENCY_BY_LOCALE[locale].symbol;
          display = `${sym} -`;
        } else if (val < 0) {
          display = `(${formatAbs(Math.abs(val))})`;
        } else {
          display = formatAbs(val);
        }
        break;
      }
      case 'number':
        display =
          decimals === 0
            ? NUMBER_INT_FMT[locale].format(val)
            : decimals === 2
              ? NUMBER_DEC2_FMT[locale].format(val)
              : NUMBER_FMT[locale].format(val);
        break;
      case 'date':
        display = formatDateValue(val, locale);
        break;
      case 'datetime':
        display = formatDateTimeValue(val, locale);
        break;
      case 'time':
        display = formatTimeValue(val, locale);
        break;
      case 'general':
      default: {
        const text = String(Number(val.toPrecision(15)));
        display = locale === 'de' ? text.replace('.', ',') : text;
        break;
      }
    }
    return { display, isError: false, isNumeric: true };
  }

  if (typeof val === 'boolean') {
    return { display: val ? 'TRUE' : 'FALSE', isError: false, isNumeric: false };
  }

  if (typeof val === 'string' && formatCode && formatCode !== 'General') {
    const formatted = formatExcelCode(formatCode, val);
    if (formatted !== null) {
      return { display: formatted, isError: false, isNumeric: false };
    }
  }

  return { display: String(val), isError: false, isNumeric: false };
}

const DE_DECIMAL_NUMBER = /^-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d+(?:[eE][+-]?\d+)?$/;
const DE_LEADING_DECIMAL = /^-?,\d+(?:[eE][+-]?\d+)?$/;
const DE_THOUSANDS_INT = /^-?\d{1,3}(?:\.\d{3}){2,}$/;
const DE_PERCENT_INPUT = /^-?(?:(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?|,\d+)\s*%$/;

export function parseUserInput(raw: string, locale: FormulaLocale = 'en'): string | number | boolean | null {
  if (raw === '') return null;
  if (raw.startsWith('=')) return raw;
  const upper = raw.trim().toUpperCase();
  if (upper === 'TRUE') return true;
  if (upper === 'FALSE') return false;
  const trimmed = raw.trim();
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }
  if (locale === 'de') {
    if (DE_DECIMAL_NUMBER.test(trimmed) || DE_LEADING_DECIMAL.test(trimmed)) {
      const num = Number(trimmed.replace(/\./g, '').replace(',', '.'));
      if (Number.isFinite(num)) return num;
    }
    if (DE_THOUSANDS_INT.test(trimmed)) {
      const num = Number(trimmed.replace(/\./g, ''));
      if (Number.isFinite(num)) return num;
    }
    if (DE_PERCENT_INPUT.test(trimmed)) {
      return trimmed.replace(/\s+/g, '').replace(/\./g, '').replace(',', '.');
    }
  }
  return raw;
}
