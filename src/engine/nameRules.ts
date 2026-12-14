import type { DefinedName } from '../types/grid';
import { sheetPrefix } from './sheetNames';

/**
 * The rules a defined name keeps to, told apart from the engine that holds the names:
 * what a name may be called, and how the expression under it is spelled.
 */

/** The longest name the file formats are sure to carry; the engine alone would take more. */
export const NAME_MAX_LENGTH = 255;

/** Why a name was not taken; the interface turns the code into a sentence. */
export type NameRefusal =
  | 'name.empty'
  | 'name.characters'
  | 'name.cell'
  | 'name.long'
  | 'name.taken'
  | 'name.missing'
  | 'expression.empty'
  | 'expression.parse'
  | 'expression.relative'
  | 'expression.columns'
  | 'sheet.missing';

/** The reason the letters of a name cannot be used. */
export type NameProblem = 'name.empty' | 'name.characters' | 'name.cell' | 'name.long';

/** A name on its way into the workbook. */
export interface NameInput {
  name: string;
  expression: string;
  /** The sheet a local name belongs to; a name without it belongs to the whole workbook. */
  sheetId?: string;
  comment?: string;
  /** The sheet a reference without one of its own is read against. */
  contextSheetId?: string;
}

/** What tells one name from another: its letters, whatever their case, and its sheet. */
export type NameKey = Pick<DefinedName, 'name' | 'sheetId'>;

// The engine's own rules for a name, written out here so that a refusal comes with a reason.
const ENGINE_NAME = /^[A-Za-z_\u00C0-\u02AF][A-Za-z\u00C0-\u02AF0-9_.]*$/;
const CELL_NAME = /^[A-Za-z]+[0-9]+$/;
const R1C1_NAME = /^[rR][0-9]*[cC][0-9]*$/;

// What can hold a reference inside an expression: a sheet in front of one (it may wear
// quotes of either kind), a string, a span of columns, or a cell. A function stays out
// of it: a letter or a bracket follows its digits.
const PARTS =
  /(?:"(?:[^"]|"")*"|'(?:[^']|'')*'|[^'"\s!()+\-*/^&=<>%,;]+)!|"(?:[^"]|"")*"|\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}(?![A-Za-z0-9_(])|\$?[A-Za-z]{1,3}\$?[0-9]+(?![A-Za-z0-9_(])/g;

// A word of a formula: a string, a sheet in quotes, or a run of the letters a name is made of.
const WORDS = /"(?:[^"]|"")*"|'(?:[^']|'')*'|[A-Za-z_\\\u00C0-\u02AF][A-Za-z0-9_.\\\u00C0-\u02AF]*/g;

// A letter or a digit in front of a word makes it part of another one, such as the E of 2E3.
const GLUED = /[A-Za-z0-9._$]/;

const DOLLARS = /(\$?)([A-Za-z]+)(\$?)([0-9]+)/g;

const COLUMN_SPAN = /\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}(?![A-Za-z0-9_(])/;

const STRING = /"(?:[^"]|"")*"/g;

/** The name and its scope as one key: the same letters, whatever their case, on the same sheet. */
export function keyOf(name: NameKey): string {
  return `${name.sheetId ?? ''}\u0000${name.name.toLowerCase()}`;
}

/** The reason a name cannot be used, or null when it can. */
export function nameProblem(raw: string): NameProblem | null {
  const name = raw.trim();
  if (!name) return 'name.empty';
  if (name.length > NAME_MAX_LENGTH) return 'name.long';
  if (!ENGINE_NAME.test(name)) return 'name.characters';
  if (CELL_NAME.test(name) || R1C1_NAME.test(name)) return 'name.cell';
  return null;
}

/**
 * Spells every reference of an expression absolute and with a sheet in front: a name
 * must not depend on the cell it is read from, and the engine refuses one that does.
 * Strings and the names of functions stay as they are.
 */
export function absolutizeExpression(expression: string, contextSheet?: string): string {
  const prefix = contextSheet ? sheetPrefix(contextSheet) : '';
  return expression.replace(PARTS, (token: string, offset: number) => {
    // A sheet stays as it is. A reference that broke spells its error with the same closing letter.
    if (token.endsWith('!')) return token;
    const before = letterBefore(expression, offset);
    // A string is not a reference, and a letter in front makes the token part of another word.
    if (token.startsWith('"') || (before && GLUED.test(before))) return token;
    const absolute = token.replace(DOLLARS, '$$$2$$$4');
    // A reference behind a sheet keeps it, and the far end of a span stands on the sheet of its near end.
    return before === '!' || before === ':' ? absolute : `${prefix}${absolute}`;
  });
}

/** Whether an expression reads whole columns, which the engine cannot work out under a name. */
export function usesColumnSpan(expression: string): boolean {
  return COLUMN_SPAN.test(expression.replace(STRING, '""'));
}

/** Whether a formula reads a name: not a string that spells it, not a sheet, not a function. */
export function usesName(formula: string, name: string): boolean {
  const folded = name.toLowerCase();
  for (const match of formula.matchAll(WORDS)) {
    if (match[0].toLowerCase() === folded && standsAlone(formula, match[0], match.index)) return true;
  }
  return false;
}

/** Points every read of a name at its new name; strings and sheets stay as they are. */
export function renameNameInFormula(formula: string, from: string, to: string): string {
  const folded = from.toLowerCase();
  return formula.replace(WORDS, (token: string, offset: number) =>
    token.toLowerCase() === folded && standsAlone(formula, token, offset) ? to : token
  );
}

// A word is a name where it stands alone: not in quotes, not in front of a reference of
// its sheet, not called as a function, not the tail of another word.
function standsAlone(formula: string, token: string, offset: number): boolean {
  if (token.startsWith("'")) return false;
  if (offset > 0 && GLUED.test(formula[offset - 1])) return false;
  const after = formula[offset + token.length];
  return after !== '!' && after !== '(';
}

// The letter in front of a token, past the blanks; empty at the start of the expression.
function letterBefore(text: string, offset: number): string {
  let index = offset - 1;
  while (index >= 0 && text[index] === ' ') index--;
  return index >= 0 ? text[index] : '';
}
