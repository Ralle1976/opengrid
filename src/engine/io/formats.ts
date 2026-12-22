import type { NumberFormat } from '../../types/grid';
import { sheetPrefix } from '../sheetNames';
import {
  CURRENCY_BY_LOCALE,
  CURRENCY_CODES,
  currencyCodeFromSymbol,
  currencyCodeFromTag,
  isCurrencyCode,
} from '../currency';
import type { FormulaLocale } from '../formulaLocale';

const NUM_FMT_TO_EXCEL: Record<Exclude<NumberFormat, 'general' | 'currency'>, string> = {
  percent: '0.0%',
  number: '#,##0.00',
  date: 'yyyy-mm-dd',
  datetime: 'yyyy-mm-dd hh:mm:ss',
  time: 'hh:mm:ss',
  scientific: '0.00E+00',
  // The spelling of the ledger: the coin at the left edge, a negative sum in brackets and a dash for zero.
  accounting: '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)',
};

/** The digits and separators a currency format carries; only the money part differs. */
const CURRENCY_NUMBER_PART = '#,##0.00';

/** The symbols a format code may name the money with. */
const CURRENCY_SYMBOLS = ['$', '€', '£', '¥', '₩', '₹', '₺', '₽'] as const;

/**
 * The format code a file carries. The currency follows the language of the interface,
 * so a German sheet is written in euros and an English one in dollars — except where the
 * cell names a money of its own, which is written in the bracket spelling every reader
 * understands (`[$¥-411]#,##0.00`). A code the catalog does not know travels as a quoted
 * literal, which every reader keeps.
 */
export function excelNumFmt(
  fmt: Exclude<NumberFormat, 'general'>,
  locale: FormulaLocale,
  currencyCode?: string,
  decimals?: 0 | 2
): string {
  if (fmt === 'number') {
    return decimals === 0 ? '#,##0' : NUM_FMT_TO_EXCEL.number;
  }
  if (fmt !== 'currency') return NUM_FMT_TO_EXCEL[fmt];
  const code = currencyCode?.toUpperCase();
  if (!code || code === CURRENCY_BY_LOCALE[locale].code) {
    return CURRENCY_BY_LOCALE[locale].excelFormat;
  }
  const spec = CURRENCY_CODES[code];
  if (spec) return `[$${spec.symbol}-${spec.tag}]${CURRENCY_NUMBER_PART}`;
  // A code that is not three letters cannot travel in quotes: it would tear the format code.
  if (!isCurrencyCode(code)) return CURRENCY_BY_LOCALE[locale].excelFormat;
  return `"${code}" ${CURRENCY_NUMBER_PART}`;
}

/**
 * Whether a format code names a date. The years are the sure sign; a code that names
 * only months and days counts as well, and one that names the hours holds a time.
 */
function isDateCode(code: string): boolean {
  return /y{2,4}/i.test(code) || /d{1,4}[-/]/i.test(code) || /(^|[^a-z])m{3,}/i.test(code);
}

/** Whether a format code names a time of the day. */
function isTimeCode(code: string): boolean {
  return /h{1,2}\s*:/i.test(code) || /(^|[^a-z])m{1,2}\s*:/i.test(code);
}

/**
 * The money a format code names, or `undefined` when it names none the grid knows.
 * The bracket spelling carries both a symbol and a tag (`[$¥-411]`, `[$€-de-DE]`), and the
 * tag names the money where two codes share a symbol; a bare symbol or a quoted ISO code
 * (`"EUR"`) names it on its own.
 */
export function currencyCodeFromExcelFormat(z: unknown): string | undefined {
  if (typeof z !== 'string' || !z) return undefined;
  const bracket = /\[\$([^-\]]+)?(?:-([^\]]+))?\]/.exec(z);
  if (bracket) {
    const symbol = (bracket[1] ?? '').replace(/^"|"$/g, '');
    const tag = bracket[2];
    return (tag ? currencyCodeFromTag(tag) : undefined) ?? currencyCodeFromSymbol(symbol);
  }
  const quoted = /"([A-Z]{3})"/.exec(z)?.[1];
  if (quoted && isCurrencyCode(quoted) && CURRENCY_CODES[quoted]) return quoted;
  for (const symbol of CURRENCY_SYMBOLS) {
    if (z.includes(symbol)) return currencyCodeFromSymbol(symbol);
  }
  return undefined;
}

/**
 * The number format a format code asks for; a code the grid does not know is no format.
 * A date is read before a number, because a code like `mm/dd/yyyy` also carries digits.
 */
function excelFormatToNumFmt(z: unknown): NumberFormat | undefined {
  if (typeof z !== 'string' || !z) return undefined;
  const trimmed = z.trim();
  if (trimmed === 'General' || trimmed === '@') return undefined;
  const date = isDateCode(trimmed);
  const time = isTimeCode(trimmed);
  if (date && time) return 'datetime';
  if (date) return 'date';
  // A code that names no day holds a time of the day on its own.
  if (time) return 'time';
  // The bracket spelling is the currency grammar of the format codes; a bare money symbol
  // or a quoted ISO code says it just as plainly.
  if (trimmed.includes('[$')) return 'currency';
  if (CURRENCY_SYMBOLS.some((symbol) => trimmed.includes(symbol))) return 'currency';
  const quoted = /"([A-Z]{3})"/.exec(trimmed)?.[1];
  if (quoted && CURRENCY_CODES[quoted]) return 'currency';
  if (trimmed.includes('%')) return 'percent';
  // A number in two parts behind the letter E is written in the language of the powers of ten.
  if (/\d?\.?\d+e[+-]0/i.test(trimmed)) return 'scientific';
  // The ledger format lines its column up with a blank of the width of a bracket.
  if (/_\(\*/.test(trimmed)) return 'accounting';
  if (trimmed.includes('#,##0') || trimmed.includes('0.00')) return 'number';
  return undefined;
}

/** Whether an Excel number format code specifies integer (0 decimal places) display. */
export function excelFormatDecimals(z: unknown): 0 | 2 | undefined {
  if (typeof z !== 'string' || !z) return undefined;
  const trimmed = z.trim();
  if (/^#,##0(?![.\d])/.test(trimmed)) return 0;
  return undefined;
}

function normalizeOdfSheetPrefix(rawSheet: string): string {
  if (rawSheet.startsWith("'") && rawSheet.endsWith("'")) return `${rawSheet}!`;
  const unquoted =
    rawSheet.startsWith('"') && rawSheet.endsWith('"')
      ? rawSheet.slice(1, -1).replace(/""/g, '"')
      : rawSheet;
  return sheetPrefix(unquoted);
}

const ODF_SHEET = `(?:'(?:[^']|'')+'|"[^"]+"|[^.\\[\\]#$"]+)`;
const ODF_CELL = `\\$?[A-Za-z]+\\$?\\d+`;
const ODF_CROSS_RANGE = new RegExp(
  `\\[\\$?(${ODF_SHEET})\\.(${ODF_CELL}):(?:\\$?(?:${ODF_SHEET})?\\.)?(${ODF_CELL})\\]`,
  'g'
);
const ODF_CROSS_CELL = new RegExp(`\\[\\$?(${ODF_SHEET})\\.(${ODF_CELL})\\]`, 'g');

function rewriteOutsideQuotes(expr: string, transform: (chunk: string) => string): string {
  let out = '';
  let start = 0;
  for (let i = 0; i < expr.length; i++) {
    if (expr[i] !== '"') continue;
    if (i > start) out += transform(expr.slice(start, i));
    let end = i + 1;
    while (end < expr.length) {
      if (expr[end] === '"' && expr[end + 1] === '"') {
        end += 2;
        continue;
      }
      if (expr[end] === '"') {
        end++;
        break;
      }
      end++;
    }
    out += expr.slice(i, end);
    start = end;
    i = end - 1;
  }
  if (start < expr.length) out += transform(expr.slice(start));
  return out;
}

/**
 * Normalizes imported formula strings from SheetJS / ODF (`of:=...` or `oooc:=...`).
 * Strips leading `of:=` / `oooc:=` / `=` prefixes and converts any residual ODF
 * bracketed cell references (`[.B3:.B7]`, `['Sheet 1'.A1]`, `['Q1''25'.A1]`) to Excel/HyperFormula syntax.
 */
export function normalizeImportedFormula(rawFormula: string): string {
  let expr = rawFormula.trim();
  let isOdf = false;

  if (/^(?:of|oooc):=/i.test(expr)) {
    isOdf = true;
    expr = expr.replace(/^(?:of|oooc):=/i, '');
    // A name whose letters are no identifier of the format travels quoted behind two dollars; the engine spells a name by its letters alone.
    expr = expr.replace(/\$\$'((?:[^']|'')+)'/g, (_, name: string) => name.split("''").join("'"));
    // A name a file wrapped in brackets, `[.Revenue]`; the grammar of the format has no such spelling, but the letters are read all the same.
    expr = expr.replace(/\[\.([A-Za-z_\\][A-Za-z0-9_.\\]*)\]/g, '$1');
  } else if (expr.startsWith('=')) {
    expr = expr.slice(1);
  }

  let matchedOdfRef = false;
  expr = rewriteOutsideQuotes(expr, (chunk) => {
    let next = chunk;
    next = next.replace(ODF_CROSS_RANGE, (_, sheet: string, near: string, far: string) => {
      matchedOdfRef = true;
      return `${normalizeOdfSheetPrefix(sheet)}${near}:${far}`;
    });
    next = next.replace(ODF_CROSS_CELL, (_, sheet: string, cell: string) => {
      matchedOdfRef = true;
      return `${normalizeOdfSheetPrefix(sheet)}${cell}`;
    });
    next = next.replace(/\[\.(\$?[A-Za-z]+\$?\d+):\.(\$?[A-Za-z]+\$?\d+)\]/g, (_, near: string, far: string) => {
      matchedOdfRef = true;
      return `${near}:${far}`;
    });
    next = next.replace(/\[\.(\$?[A-Za-z]+\$?\d+)\]/g, (_, cell: string) => {
      matchedOdfRef = true;
      return cell;
    });
    return next;
  });
  if (matchedOdfRef) isOdf = true;

  if (isOdf && expr.includes(';')) {
    let out = '';
    let inQuote: string | null = null;
    let braceDepth = 0;
    for (let i = 0; i < expr.length; i++) {
      const ch = expr[i];
      if ((ch === '"' || ch === "'") && expr[i - 1] !== '\\') {
        if (inQuote === ch && expr[i + 1] === ch) {
          out += ch + ch;
          i++;
          continue;
        }
        if (inQuote === ch) inQuote = null;
        else if (inQuote === null) inQuote = ch;
        out += ch;
      } else if (inQuote === null && ch === '{') {
        braceDepth++;
        out += ch;
      } else if (inQuote === null && ch === '}' && braceDepth > 0) {
        braceDepth--;
        out += ch;
      } else if (ch === ';' && inQuote === null && braceDepth === 0) {
        out += ',';
      } else {
        out += ch;
      }
    }
    expr = out;
  }

  return `=${expr}`;
}

export { excelFormatToNumFmt };
