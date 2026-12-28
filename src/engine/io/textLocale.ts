import type { WorkSheet } from 'xlsx';

/**
 * The numbers of a text file in the language the file is written in. A text file says of `1.234`
 * neither whether it is one thousand two hundred and thirty-four nor one and a fifth; the file
 * decides, by the numbers that can mean only the one.
 */

export const DMY_TEXT_DATE = /^\d{1,2}\.\d{1,2}\.\d{4}(?:[T ]\d{1,2}:\d{2}(?::\d{2})?)?$/;

const US_THOUSANDS_INT = /^-?\d{1,3}(?:,\d{3})+$/;
const US_THOUSANDS_MULTI = /^-?\d{1,3}(?:,\d{3}){2,}$/;
const US_THOUSANDS_DEC = /^-?\d{1,3}(?:,\d{3})+\.\d+(?:[eE][+-]?\d+)?$/;
const EN_DECIMAL_HINT = /^-?\d+\.(?:\d{1,2}|\d{4,})(?:[eE][+-]?\d+)?$/;
// A percentage says English by a dot that is not a single group of three; `19%` is written alike
// in both languages, and `1.234%` may be a German thousands group as `1,234%` may be English.
const EN_PERCENT_HINT = /^-?(?:\d{1,3}(?:,\d{3})+\.\d+|(?:0|\d{4,})\.\d+|\d+\.(?:\d{1,2}|\d{4,}))\s*%$/;
const DE_DECIMAL_NUMBER = /^-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d+(?:[eE][+-]?\d+)?$/;
const DE_LEADING_DECIMAL = /^-?,\d+(?:[eE][+-]?\d+)?$/;
const DE_THOUSANDS_INT = /^-?\d{1,3}(?:\.\d{3}){2,}$/;
// A single group; a number below a thousand has none, so a leading zero rules it out.
const DE_ONE_GROUP = /^-?[1-9]\d{0,2}\.\d{3}$/;
const DE_PERCENT_NUMBER = /^-?(?:(?:\d{1,3}(?:\.\d{3})+|\d+),\d+|,\d+)\s*%$/;

/** What a text file says of its numbers: German where it gives a German and no English signal. */
export interface TextLocale {
  preferDeNumbers: boolean;
  hasEnNumbers: boolean;
}

const stripPercent = (s: string) => (s.endsWith('%') ? s.slice(0, -1).trimEnd() : s);

/**
 * A number that says German by its comma. A comma that may close a group of three, `1,234`, is
 * read either way and says nothing — in a percentage as in any number.
 */
const deCommaNumber = (raw: string) =>
  (DE_DECIMAL_NUMBER.test(raw) || DE_PERCENT_NUMBER.test(raw)) &&
  !US_THOUSANDS_INT.test(stripPercent(raw));

export function detectTextLocale(sheet: WorkSheet): TextLocale {
  let hasDeSignal = false;
  let hasEnSignal = false;
  for (const address of Object.keys(sheet)) {
    if (address.startsWith('!')) continue;
    const cell = sheet[address];
    if (!cell || cell.f) continue;
    const raw = (typeof cell.w === 'string' ? cell.w : typeof cell.v === 'string' ? cell.v : '').trim();
    if (!raw) continue;
    const rawNum = stripPercent(raw);
    if (
      DMY_TEXT_DATE.test(raw) ||
      DE_THOUSANDS_INT.test(rawNum) ||
      DE_LEADING_DECIMAL.test(raw) ||
      deCommaNumber(raw)
    ) {
      hasDeSignal = true;
    } else if (
      US_THOUSANDS_DEC.test(raw) ||
      US_THOUSANDS_MULTI.test(rawNum) ||
      EN_DECIMAL_HINT.test(raw) ||
      EN_PERCENT_HINT.test(raw)
    ) {
      hasEnSignal = true;
    }
  }
  return { preferDeNumbers: hasDeSignal && !hasEnSignal, hasEnNumbers: hasEnSignal };
}

/** The number a cell of a text file means, or null where the reading of the library stands. */
export function parseTextLocaleValue(
  rawText: string,
  locale: TextLocale
): { value: number; numFmt?: 'percent' } | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  const body = stripPercent(trimmed);
  if (body !== trimmed) {
    if (DE_PERCENT_NUMBER.test(trimmed)) {
      if (US_THOUSANDS_INT.test(body) && !locale.preferDeNumbers) return null;
      const num = Number(body.replace(/\./g, '').replace(',', '.')) / 100;
      return Number.isFinite(num) ? { value: num, numFmt: 'percent' } : null;
    }
    const deThousands =
      (DE_THOUSANDS_INT.test(body) && !locale.hasEnNumbers) ||
      (DE_ONE_GROUP.test(body) && locale.preferDeNumbers);
    if (deThousands) {
      const num = Number(body.replace(/\./g, '')) / 100;
      return Number.isFinite(num) ? { value: num, numFmt: 'percent' } : null;
    }
    return null;
  }
  if (DE_DECIMAL_NUMBER.test(trimmed) || DE_LEADING_DECIMAL.test(trimmed)) {
    if (US_THOUSANDS_INT.test(trimmed) && !locale.preferDeNumbers) return null;
    const num = Number(trimmed.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(num) ? { value: num } : null;
  }
  // One group on its own does not say whether it is a group or three decimals; a file that is
  // German throughout, and holds no English number, settles it as a group (#64).
  const deThousands =
    (DE_THOUSANDS_INT.test(trimmed) && !locale.hasEnNumbers) ||
    (DE_ONE_GROUP.test(trimmed) && locale.preferDeNumbers);
  if (deThousands) {
    const num = Number(trimmed.replace(/\./g, ''));
    return Number.isFinite(num) ? { value: num } : null;
  }
  return null;
}
