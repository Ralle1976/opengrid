import type { FormulaLocale } from './formulaLocale';

/**
 * The currency a language writes: the euro in German, the dollar in English.
 *
 * The screen and the file must name the same money, so the code, the symbol and the
 * format code live here and both layers read them.
 */
export interface CurrencySpec {
  /** The code of the currency, as ISO 4217 writes it. */
  code: string;
  /** The symbol the file carries. */
  symbol: string;
  /** The format code an `.xlsx` carries, the way the reference spreadsheet writes it. */
  excelFormat: string;
}

export const CURRENCY_BY_LOCALE: Record<FormulaLocale, CurrencySpec> = {
  de: { code: 'EUR', symbol: '€', excelFormat: '[$€-407]#,##0.00' },
  en: { code: 'USD', symbol: '$', excelFormat: '$#,##0.00' },
};

/** The money a foreign file can name, with the symbol it is written in and the tag its format code carries. */
interface CurrencyCodeSpec {
  /** The symbol the money is written with, the way the locale of the code writes it. */
  symbol: string;
  /** What an `.xlsx` format code names after the symbol: a code-page id or a language tag. */
  tag: string;
}

/**
 * The currencies the grid tells apart when a foreign file names one. The euro, the dollar,
 * the pound and the yen are the everyday cases; the rest are the neighbours. A code that is
 * not in the list still arrives as a currency when its format code says so — it shows the
 * money of the language until its code is known here.
 */
export const CURRENCY_CODES: Record<string, CurrencyCodeSpec> = {
  EUR: { symbol: '€', tag: '407' },
  USD: { symbol: '$', tag: '409' },
  GBP: { symbol: '£', tag: '809' },
  JPY: { symbol: '¥', tag: '411' },
  CNY: { symbol: '¥', tag: '804' },
  CHF: { symbol: 'CHF', tag: '807' },
  AUD: { symbol: 'A$', tag: 'C09' },
  CAD: { symbol: 'CA$', tag: '1009' },
  NZD: { symbol: 'NZ$', tag: '1409' },
  INR: { symbol: '₹', tag: '439' },
  KRW: { symbol: '₩', tag: '412' },
  SEK: { symbol: 'kr', tag: '41D' },
  NOK: { symbol: 'kr', tag: '414' },
  DKK: { symbol: 'kr', tag: '406' },
  PLN: { symbol: 'zł', tag: '415' },
};

/** The code a symbol stands for; where two codes share a symbol, the first of the list wins. */
const CODE_BY_SYMBOL: Record<string, string> = {};
for (const [code, spec] of Object.entries(CURRENCY_CODES)) {
  if (!(spec.symbol in CODE_BY_SYMBOL)) CODE_BY_SYMBOL[spec.symbol] = code;
}

/** The code an old code-page id names; the ids are the ones the reference spreadsheet writes. */
const CODE_BY_LCID: Record<string, string> = {
  '407': 'EUR',
  C07: 'EUR',
  '1007': 'EUR',
  '1809': 'EUR',
  '807': 'CHF',
  '409': 'USD',
  '809': 'GBP',
  C09: 'AUD',
  '1009': 'CAD',
  '1409': 'NZD',
  '411': 'JPY',
  '804': 'CNY',
  '412': 'KRW',
  '439': 'INR',
  '41D': 'SEK',
  '414': 'NOK',
  '406': 'DKK',
  '415': 'PLN',
};

/** The code a language tag names, for the files that write `[$€-de-DE]` instead of `[$€-407]`. */
const CODE_BY_LANGUAGE: Record<string, string> = {
  de: 'EUR',
  'de-de': 'EUR',
  'de-at': 'EUR',
  'de-lu': 'EUR',
  'de-ch': 'CHF',
  'de-li': 'CHF',
  en: 'USD',
  'en-us': 'USD',
  'en-gb': 'GBP',
  'en-au': 'AUD',
  'en-ca': 'CAD',
  'en-nz': 'NZD',
  ja: 'JPY',
  'ja-jp': 'JPY',
  zh: 'CNY',
  'zh-cn': 'CNY',
  ko: 'KRW',
  'ko-kr': 'KRW',
  hi: 'INR',
  'hi-in': 'INR',
  sv: 'SEK',
  'sv-se': 'SEK',
  no: 'NOK',
  'nb-no': 'NOK',
  'nn-no': 'NOK',
  da: 'DKK',
  'da-dk': 'DKK',
  pl: 'PLN',
  'pl-pl': 'PLN',
  fr: 'EUR',
  'fr-fr': 'EUR',
  it: 'EUR',
  'it-it': 'EUR',
  es: 'EUR',
  'es-es': 'EUR',
  nl: 'EUR',
  'nl-nl': 'EUR',
  pt: 'EUR',
};

/** The code the language of the interface writes: the euro in German, the dollar in English. */
export function currencyCodeOf(locale: FormulaLocale): string {
  return CURRENCY_BY_LOCALE[locale].code;
}

/** The code a symbol stands for, such as `€` for the euro; `¥` stands for the yen. */
export function currencyCodeFromSymbol(symbol: string): string | undefined {
  return CODE_BY_SYMBOL[symbol];
}

/**
 * The code the tag of a format code names. The old spelling is a code-page id in hex
 * (`407`), the new one a language tag (`de-DE`); both are read without regard to case.
 */
export function currencyCodeFromTag(tag: string): string | undefined {
  const upper = tag.trim().toUpperCase();
  if (CODE_BY_LCID[upper]) return CODE_BY_LCID[upper];
  return CODE_BY_LANGUAGE[tag.trim().toLowerCase()];
}

/** Whether a code reads like the three letters ISO 4217 writes. */
export function isCurrencyCode(code: string): boolean {
  return /^[A-Z]{3}$/.test(code);
}
