// Excel rules that XLSX, ODS and CSV exporters rely on.
export const SHEET_NAME_MAX_LENGTH = 31;
// Excel reserves "History" (case-insensitive) for Track Changes and refuses to save it.
const RESERVED_SHEET_NAMES = new Set(['history']);

// No "g" flag here: a global regex keeps state between .test() calls.
/** The characters no sheet name may hold, in the grid or in any of the file formats. */
export const FORBIDDEN_SHEET_CHARACTERS = /[\\/?*\[\]:]/;
const EVERY_FORBIDDEN_CHARACTER = new RegExp(FORBIDDEN_SHEET_CHARACTERS.source, 'g');
const CONTROL_CHARACTERS = /[\u0000-\u001f]/;
// A name a formula may carry without quotes: no dots, no leading digit — a dotted
// or numeric name reads as a decimal number before the `!`, so it goes in quotes.
const BARE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * The `name!` prefix a formula writes in front of a reference: bare when the name
 * survives without quotes, quoted — with doubled apostrophes — when it does not.
 */
export function sheetPrefix(name: string): string {
  return BARE_NAME.test(name) ? `${name}!` : `'${name.replace(/'/g, "''")}'!`;
}

/** Whether a formula may carry the name bare, without quotes. */
export function isBareSheetName(name: string): boolean {
  return BARE_NAME.test(name);
}

function fitSheetName(name: string): string {
  return name.length > SHEET_NAME_MAX_LENGTH
    ? name.slice(0, SHEET_NAME_MAX_LENGTH).replace(/[\s']+$/, '')
    : name;
}

/** Turns arbitrary input (file names, imported sheet names) into a name every format accepts. */
export function sanitizeSheetName(input: string): string {
  const cleaned = input
    .trim()
    .replace(EVERY_FORBIDDEN_CHARACTER, '_')
    .replace(CONTROL_CHARACTERS, '_')
    .replace(/^'+|'+$/g, '')
    .trim();
  return cleaned ? fitSheetName(cleaned) : 'Sheet';
}

/** The reason a sheet name was refused; the interface turns it into a sentence. */
export type SheetNameProblem =
  | 'empty'
  | 'forbidden'
  | 'control'
  | 'apostrophe'
  | 'tooLong'
  | 'reserved'
  | 'taken';

export interface SheetNameIssue {
  code: SheetNameProblem;
  /** The longest name the formats allow, for the "too long" reason. */
  max?: number;
}

/** Thrown when a sheet name is refused; the message is the code to translate. */
export class SheetNameError extends Error {
  constructor(readonly issue: SheetNameIssue) {
    super(`sheetName.${issue.code}`);
    this.name = 'SheetNameError';
  }
}

/** Returns the reason a user supplied name is rejected, or null when it can be used. */
export function validateSheetName(
  proposed: string,
  currentNames: string[],
  selfIndex: number
): SheetNameIssue | null {
  const name = proposed.trim();
  if (!name) return { code: 'empty' };
  if (FORBIDDEN_SHEET_CHARACTERS.test(name)) {
    return { code: 'forbidden' };
  }
  if (CONTROL_CHARACTERS.test(name)) {
    return { code: 'control' };
  }
  if (name.startsWith("'") || name.endsWith("'")) {
    return { code: 'apostrophe' };
  }
  if (name.length > SHEET_NAME_MAX_LENGTH) {
    return { code: 'tooLong', max: SHEET_NAME_MAX_LENGTH };
  }
  if (RESERVED_SHEET_NAMES.has(name.toLowerCase())) {
    return { code: 'reserved' };
  }
  const taken = currentNames.some(
    (other, index) => index !== selfIndex && other.toLowerCase() === name.toLowerCase()
  );
  return taken ? { code: 'taken' } : null;
}

/** Sanitizes every name and makes them unique, ignoring case. */
export function uniqueSheetNames(names: string[]): string[] {
  const taken = new Set<string>(RESERVED_SHEET_NAMES);
  return names.map((raw) => {
    const base = sanitizeSheetName(raw);
    if (!taken.has(base.toLowerCase())) {
      taken.add(base.toLowerCase());
      return base;
    }
    for (let n = 2; ; n++) {
      const suffix = ` (${n})`;
      const candidate = fitSheetName(`${base.slice(0, SHEET_NAME_MAX_LENGTH - suffix.length)}${suffix}`);
      if (!taken.has(candidate.toLowerCase())) {
        taken.add(candidate.toLowerCase());
        return candidate;
      }
    }
  });
}

// A bare name is the way the engine stores one: letters of every alphabet, digits, the underscore
// and the dot, as in `Übersicht!A1` or `2025!B1` - the same reading as `formulaRefs.ts`.
const REFERENCE_TOKEN = /"(?:[^"]|"")*"|'((?:[^']|'')*)'!|([\p{L}_0-9\\][\p{L}\p{N}_0-9.\\]*)!/gu;

/** Points every sheet reference of a formula at the renamed sheet; string literals stay untouched. */
export function rewriteSheetReferences(formula: string, renames: Map<string, string>): string {
  if (renames.size === 0) return formula;

  // Sheet names match case-insensitively, unless two renamed names only differ in case.
  const folded = new Map<string, string>();
  for (const [from, to] of renames) {
    const key = from.toLowerCase();
    const ambiguous = [...renames.keys()].some((other) => other !== from && other.toLowerCase() === key);
    if (!ambiguous) folded.set(key, to);
  }
  const target = (name: string): string | undefined =>
    renames.get(name) ?? folded.get(name.toLowerCase());

  return formula.replace(REFERENCE_TOKEN, (token: string, quoted?: string, bare?: string) => {
    if (quoted !== undefined) {
      const next = target(quoted.replace(/''/g, "'"));
      return next === undefined ? token : `'${next.replace(/'/g, "''")}'!`;
    }
    if (bare === undefined) return token;
    const next = target(bare);
    return next === undefined ? token : sheetPrefix(next);
  });
}
