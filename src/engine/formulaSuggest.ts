// The logic behind the formula bar's suggestions: which function a half-typed
// formula asks for, which completions fit, and which argument the caret sits
// in. Pure string work, so the tests need no DOM.

import { allEngineCatalogEntries, signatureText, type CatalogEntry, type FunctionDoc } from './formulaDocs';
import { canonicalFunctionName, localizedFunctionName, type FormulaLocale } from './formulaLocale';

export interface Suggestion {
  /** The name the locale writes, e.g. SUMME. */
  displayName: string;
  /** The canonical name behind it, the way the workbook stores the formula. */
  canonical: string;
  doc: FunctionDoc;
}

export interface WordAtCaret {
  /** The trailing identifier the caret sits in, lower case. */
  prefix: string;
  /** Where the identifier begins; a completion replaces from here. */
  start: number;
}

/** The trailing identifier before the caret, while the text is a formula at all. */
export function wordAtCaret(text: string, caret: number): WordAtCaret | null {
  if (!text.startsWith('=') || caret <= 0) return null;
  const before = text.slice(0, caret);
  // A word that already carries its "(" is a finished call, not a completion.
  const match = before.match(/[A-Za-z_][A-Za-z0-9_.äöüßÄÖÜ]*$/);
  if (!match) return null;
  const start = caret - match[0].length;
  const after = text.slice(caret).match(/^\s*\(/);
  if (after) return null;
  return { prefix: match[0].toLowerCase(), start };
}

/** The completions for a prefix, the best fit first: the locale's spelling leads. */
export function suggestFunctions(prefix: string, locale: FormulaLocale, limit = 8): Suggestion[] {
  const wanted = prefix.toLowerCase();
  if (!wanted) return [];
  // A word such as "c2" names a cell. A function that merely contains it (DEC2BIN) is no
  // completion of a reference: offered, it would take the Enter that commits the formula.
  const loose = /^[a-z]{1,3}[0-9]+$/.test(wanted) ? -1 : 2;
  const scored: { entry: CatalogEntry; rank: number }[] = [];

  for (const entry of allEngineCatalogEntries(locale)) {
    const display = entry.displayName.toLowerCase();
    const canonical = entry.canonical.toLowerCase();
    let rank = -1;
    if (display.startsWith(wanted)) rank = 0;
    else if (canonical.startsWith(wanted)) rank = 1;
    else if (display.includes(wanted) || canonical.includes(wanted)) rank = loose;
    if (rank < 0) continue;
    scored.push({ entry, rank });
  }

  return scored
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        Number(Boolean(b.entry.curated)) - Number(Boolean(a.entry.curated)) ||
        a.entry.displayName.length - b.entry.displayName.length ||
        a.entry.displayName.localeCompare(b.entry.displayName)
    )
    .slice(0, limit)
    .map(({ entry }) => ({
      displayName: entry.displayName,
      canonical: entry.canonical,
      doc: entry.doc,
    }));
}

export interface ArgumentAtCaret {
  /** The canonical name of the function the caret argues inside. */
  canonical: string;
  /** Zero based index of the argument the caret sits in. */
  index: number;
}

/**
 * The function call the caret argues in, and which argument it writes: the
 * commas of the enclosing call, at the top level, count the arguments.
 */
export function argumentAtCaret(
  text: string,
  caret: number,
  locale: FormulaLocale = 'en'
): ArgumentAtCaret | null {
  const before = text.slice(0, caret);
  const open = enclosingCall(before);
  if (!open) return null;

  const argSep = locale === 'de' ? ';' : ',';
  let args = 0;
  let depth = 0;
  let braceDepth = 0;
  let inString = false;
  for (let i = open.index + 1; i < before.length; i++) {
    const ch = before[i];
    if (inString) {
      if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      braceDepth += 1;
    } else if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
    } else if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      depth -= 1;
    } else if (ch === argSep && depth === 0 && braceDepth === 0) {
      args += 1;
    }
  }
  return { canonical: open.canonical, index: args };
}

interface EnclosingCall {
  canonical: string;
  /** Position of the call's opening paren in the text. */
  index: number;
}

/** The innermost call whose argument list the caret is inside. */
function enclosingCall(before: string): EnclosingCall | null {
  let depth = 0;
  let inString = false;
  let current: EnclosingCall | null = null;

  for (let i = 0; i < before.length; i++) {
    const ch = before[i];
    if (inString) {
      if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '(') {
      const name = before.slice(0, i).match(/[A-Za-z_][A-Za-z0-9_.äöüßÄÖÜ]*$/);
      if (name) current = { canonical: canonicalFunctionName(name[0]), index: i };
      depth += 1;
    } else if (ch === ')') {
      depth -= 1;
      // The call closed in front of the caret; the caret is outside it.
      if (depth === 0) current = null;
    }
  }
  return current && depth > 0 ? current : null;
}

/** The parameter hint of the argument the caret writes, or null while outside a call. */
export function parameterHint(
  text: string,
  caret: number,
  locale: FormulaLocale
): { signature: string; index: number; description: string } | null {
  const argument = argumentAtCaret(text, caret, locale);
  if (!argument) return null;
  const doc = allEngineCatalogEntries(locale).find((entry) => entry.canonical === argument.canonical)?.doc;
  if (!doc) return null;
  return {
    signature: signatureText(doc, locale),
    index: argument.index,
    description: locale === 'de' ? doc.description.de : doc.description.en,
  };
}

/** The localized display name of one function. */
export function suggestionDisplayName(canonical: string, locale: FormulaLocale): string {
  return localizedFunctionName(canonical, locale);
}
