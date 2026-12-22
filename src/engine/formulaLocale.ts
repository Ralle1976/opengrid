// The language of a formula's function names.
//
// The workbook stores every formula in the canonical English spelling — that is
// what HyperFormula evaluates and what the OpenXML files carry. German is a
// boundary language: input is rewritten to the canonical form before it reaches
// the engine, and display is rewritten back when the interface speaks German.
// The name table comes with HyperFormula's own deDE package, so all of its
// functions are translated, not a hand-picked few.

import { LanguageAlreadyRegisteredError, HyperFormula } from 'hyperformula';
import { deDE } from 'hyperformula/i18n/languages';

import { isBareSheetName } from './sheetNames';

export type FormulaLocale = 'de' | 'en';

/** The HyperFormula language pack that belongs to a locale. */
export const LANGUAGE_PACK: Record<FormulaLocale, 'deDE' | 'enGB'> = { de: 'deDE', en: 'enGB' };

const TRANSLATIONS = deDE.functions;

/** German spelling → canonical English spelling, without the identity pairs. */
const TO_CANONICAL: Record<string, string> = {};
/** Canonical English spelling → German spelling, without the identity pairs. */
const TO_LOCALIZED: Record<string, string> = {};

for (const [canonical, localized] of Object.entries(TRANSLATIONS)) {
  // The German pack leaves a few names untranslated; an empty translation is
  // no translation, so the canonical name stays.
  if (!localized || localized === canonical) continue;
  TO_LOCALIZED[canonical] = localized;
  TO_LOCALIZED[localized.toUpperCase()] = localized;
  TO_CANONICAL[localized.toUpperCase()] = canonical;
}

// The engine knows the booleans as calls: a bare TRUE is a name it cannot resolve.
const BOOLEAN_GERMAN_CALL = { WAHR: 'WAHR()', FALSCH: 'FALSCH()' } as const;
const BOOLEAN_CALL = { TRUE: 'TRUE()', FALSE: 'FALSE()' } as const;

const IDENTIFIER = /[A-Za-z_][A-Za-z0-9_.äöüßÄÖÜ]*/gy;

// A sheet name a formula carries bare has no dot and no leading digit: a dotted
// or numeric name would read as a decimal number before the `!`, so it goes in
// quotes. `2025!A1` is the way it is written, never the way it is read.
const DIGIT_NAME = /[0-9][A-Za-z0-9_.]*(?=!)/y;
// Error literals (#DIV/0!, #N/A, #REF!, #NUM!, #VALUE!, #NAME?, #NULL!) must pass through verbatim.
const ERROR_LITERAL = /#(?:DIV\/0!|N\/A|[A-Za-z0-9_]+[!?])/y;
const DE_NUMBER = /\d+(?:,\d+|\.\d*)?(?:[Ee][+-]?\d+)?/y;
const EN_NUMBER = /\d+(?:\.\d*)?(?:[Ee][+-]?\d+)?/y;
const DE_LEADING_DECIMAL = /[.,]\d+(?:[Ee][+-]?\d+)?/y;
const EN_LEADING_DECIMAL = /\.\d+(?:[Ee][+-]?\d+)?/y;
const EXPR_VALUE_END = /[A-Za-z0-9_.)"\]%]$/;

/**
 * Rewrite `=SUMME(A1;B1)` as `=SUM(A1,B1)`. Text in double quotes, sheet
 * names and unknown names survive untouched; an input that is not a formula
 * comes back as it was. When `locale` is `'de'`, decimal commas in numbers
 * are converted to canonical dots instead of becoming argument separators.
 */
export function toCanonicalFormula(raw: string, locale: FormulaLocale = 'en'): string {
  if (!raw.startsWith('=')) return raw;
  return rewrite(raw, {
    localize: false,
    // A formula the user typed: the semicolon a German locale writes becomes a comma.
    separators: true,
    decimalComma: locale === 'de',
  });
}

/**
 * The formula as the locale writes it: German names and German separators, or
 * the canonical English. An engine that already speaks the language comes back
 * unchanged apart from the separators.
 */
export function toLocalizedFormula(raw: string, locale: FormulaLocale): string {
  if (!raw.startsWith('=')) return raw;
  if (locale === 'de') return rewrite(raw, { localize: true, separators: true, decimalComma: false });
  // English is the canonical spelling: an engine that still speaks German is
  // asked for the English names and the English separator.
  return rewrite(raw, { localize: false, separators: true, decimalComma: false });
}

/** The localized name of one function, e.g. SUM → SUMME. */
export function localizedFunctionName(canonical: string, locale: FormulaLocale): string {
  return locale === 'de' ? (TO_LOCALIZED[canonical] || canonical) : canonical;
}

/** The canonical name behind a localized (or already canonical) spelling. */
export function canonicalFunctionName(name: string): string {
  return TO_CANONICAL[name.toUpperCase()] ?? name.toUpperCase();
}

interface RewriteOptions {
  localize: boolean;
  separators: boolean;
  decimalComma: boolean;
}

function rewriteNumber(literal: string, options: RewriteOptions, braceDepth: number): string {
  let out = literal;
  if (options.decimalComma && braceDepth === 0) {
    out = out.replace(',', '.');
  } else if (options.localize && braceDepth === 0) {
    out = out.replace('.', ',');
  }
  // HyperFormula's lexer only accepts lowercase 'e' in numeric scientific literals (1e2, not 1E2).
  return options.localize ? out : out.replace('E', 'e');
}

function rewrite(formula: string, options: RewriteOptions): string {
  let out = '';
  let i = 0;
  // Commas inside a matrix literal carry positions, not arguments: they stay commas.
  let braceDepth = 0;

  while (i < formula.length) {
    const ch = formula[i];

    if (ch === '"') {
      const end = endOfQuotedSpan(formula, i, '"');
      out += formula.slice(i, end);
      i = end;
      continue;
    }
    // A quoted sheet name carries words the locale may not rewrite: the text
    // between the apostrophes passes through, so 'SUMME' stays 'SUMME'.
    if (ch === "'") {
      const end = endOfQuotedSpan(formula, i, "'");
      out += formula.slice(i, end);
      i = end;
      continue;
    }
    if (ch === '{') braceDepth += 1;
    if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);

    if (ch === '#') {
      ERROR_LITERAL.lastIndex = i;
      const err = ERROR_LITERAL.exec(formula);
      if (err && err.index === i) {
        out += err[0];
        i += err[0].length;
        continue;
      }
    }

    IDENTIFIER.lastIndex = i;
    const match = IDENTIFIER.exec(formula);
    if (match && match.index === i) {
      const word = match[0];
      i = match.index + word.length;
      out += rewriteWord(word, formula, i, options);
      continue;
    }

    // A numeric sheet name: quoted, or the formula reads it as a number.
    DIGIT_NAME.lastIndex = i;
    const digits = DIGIT_NAME.exec(formula);
    if (digits && digits.index === i) {
      out += `'${digits[0]}'`;
      i += digits[0].length;
      continue;
    }

    const numRe = options.decimalComma && braceDepth === 0 ? DE_NUMBER : EN_NUMBER;
    numRe.lastIndex = i;
    const num = numRe.exec(formula);
    if (num && num.index === i) {
      out += rewriteNumber(num[0], options, braceDepth);
      i += num[0].length;
      continue;
    }

    if (braceDepth === 0 && (ch === '.' || (options.decimalComma && ch === ',')) && !EXPR_VALUE_END.test(out.trimEnd())) {
      const leadRe = options.decimalComma ? DE_LEADING_DECIMAL : EN_LEADING_DECIMAL;
      leadRe.lastIndex = i;
      const lead = leadRe.exec(formula);
      if (lead && lead.index === i) {
        out += rewriteNumber(lead[0], options, braceDepth);
        i += lead[0].length;
        continue;
      }
    }

    if (options.separators && ch === ';' && braceDepth === 0) {
      out += ',';
      i += 1;
      continue;
    }
    if (options.localize && ch === ',' && braceDepth === 0) {
      out += ';';
      i += 1;
      continue;
    }

    out += ch;
    i += 1;
  }
  return out;
}

/** `"a""b"` and `'It''s'` end behind the doubled quote; the quote escapes itself. */
function endOfQuotedSpan(formula: string, start: number, quote: string): number {
  let i = start + 1;
  while (i < formula.length) {
    if (formula[i] === quote) {
      if (formula[i + 1] === quote) {
        i += 2;
        continue;
      }
      return i + 1;
    }
    i += 1;
  }
  return formula.length;
}

/** One word of a formula: a function call, a boolean literal, or just a name. */
function rewriteWord(word: string, formula: string, afterWord: number, options: RewriteOptions): string {
  // A sheet reference before `!` keeps its spelling (quoted only if not bare); never turn `TRUE!A1` into `TRUE()!A1`.
  if (formula[afterWord] === '!') return isBareSheetName(word) ? word : `'${word}'`;
  const callsFunction = skipSpaces(formula, afterWord) === '(';
  const upper = word.toUpperCase();

  if (callsFunction) {
    return options.localize ? (TO_LOCALIZED[upper] ?? word) : (TO_CANONICAL[upper] ?? word);
  }
  // A boolean on its own: the engine knows the booleans as calls, so the call
  // form is what a formula has to carry in both English and German.
  if (options.localize) {
    if (upper === 'TRUE' || upper === 'WAHR') return BOOLEAN_GERMAN_CALL.WAHR;
    if (upper === 'FALSE' || upper === 'FALSCH') return BOOLEAN_GERMAN_CALL.FALSCH;
  } else {
    if (upper === 'TRUE' || upper === 'WAHR') return BOOLEAN_CALL.TRUE;
    if (upper === 'FALSE' || upper === 'FALSCH') return BOOLEAN_CALL.FALSE;
  }
  if (upper in TO_LOCALIZED || upper in TO_CANONICAL) {
    // A bare name that only happens to look like a translated function — a
    // sheet reference or a named range: it keeps its spelling.
    return word;
  }
  return word;
}

function skipSpaces(formula: string, at: number): string {
  while (at < formula.length && formula[at] === ' ') at += 1;
  return formula[at] ?? '';
}

// HyperFormula speaks English out of the box; German is registered beside it so
// the engine understands =SUMME() and =WENN() in its own right.
export function registerGermanLanguage(): void {
  try {
    HyperFormula.registerLanguage('deDE', deDE);
  } catch (error) {
    // A second registration only happens when the module is evaluated twice;
    // the pack is the same either way.
    if (!(error instanceof LanguageAlreadyRegisteredError)) throw error;
  }
}
