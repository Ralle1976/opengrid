import { colIndexToLabel, colLabelToIndex } from './address';

/**
 * The reader of a formula: the references it names and the text around them.
 *
 * Two things need the same reading of a formula — the shift that moves a formula to
 * another place, and the transpose that mirrors it. They share this one reader, so
 * that a reference is recognised the same way in both.
 */

/** A string, a quoted sheet name, or a cell reference. */
const TOKEN = /"(?:[^"]|"")*"|'(?:[^']|'')*'|\$?[A-Za-z]{1,3}\$?\d+/g;

/** A reference on its own: the two dollar signs, the column, the row. */
const REFERENCE = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)$/;

/** The parts of a reference: what is fixed and what moves. */
export interface ReferenceParts {
  /** The column is written with a dollar sign and names a fixed column. */
  columnFixed: boolean;
  column: string;
  /** The row is written with a dollar sign and names a fixed row. */
  rowFixed: boolean;
  row: string;
}

/** The parts of a reference, or `null` when the text names no cell. */
export function referenceParts(text: string): ReferenceParts | null {
  const parts = REFERENCE.exec(text);
  return parts
    ? {
        columnFixed: parts[1] === '$',
        column: parts[2],
        rowFixed: parts[3] === '$',
        row: parts[4],
      }
    : null;
}

/** The name of a sheet in front of a reference: a bare word, or quoted when it holds spaces.
 * A bare word is what the workbook stores: letters of every alphabet, digits and the
 * underscore — the way `2025!A1` or `Übersicht!A1` stand in a stored formula. */
const SHEET_NAME = /'(?:[^']|'')*'|[\p{L}_0-9][\p{L}\p{N}_0-9]*(?=!)/gu;

/** A reference of a formula, with the characters that stand around it. */
export interface FormulaReference {
  text: string;
  start: number;
  end: number;
  before: string;
  after: string;
}

/** A reference cannot be part of a longer word, a function's name, or a sheet's name. */
function isWordCharacter(ch: string): boolean {
  return /[A-Za-z0-9_$]/.test(ch);
}

/** Whether the reference is a cell address and not a word that looks like one. */
export function isCellReference(ref: FormulaReference): boolean {
  if (ref.before && isWordCharacter(ref.before)) return false;
  return !(ref.after && (isWordCharacter(ref.after) || ref.after === '(' || ref.after === '!'));
}

/** The cell a reference names, or `null` when it names no cell. */
export function cellOf(text: string): { row: number; col: number } | null {
  const parts = REFERENCE.exec(text);
  return parts ? { row: Number(parts[4]) - 1, col: colLabelToIndex(parts[2]) } : null;
}

/** The cell references of a formula, with the characters that stand around them. */
export function formulaReferences(formula: string): FormulaReference[] {
  const refs: FormulaReference[] = [];
  TOKEN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN.exec(formula)) !== null) {
    const text = match[0];
    const start = match.index;
    const end = start + text.length;
    if (text.startsWith('"') || text.startsWith("'")) continue;
    refs.push({
      text,
      start,
      end,
      before: start > 0 ? formula[start - 1] : '',
      after: end < formula.length ? formula[end] : '',
    });
  }
  return refs;
}

/** The places of the `!` that follows the name of the given sheet. */
export function ownSheetBangs(formula: string, sheetName: string): Set<number> {
  const bangs = new Set<number>();
  const wanted = sheetName.toLowerCase();
  SHEET_NAME.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = SHEET_NAME.exec(formula)) !== null) {
    const name = match[0];
    const end = match.index + name.length;
    const bare = name.startsWith("'") ? name.slice(1, -1).replace(/''/g, "'") : name;
    if (formula[end] === '!' && bare.toLowerCase() === wanted) bangs.add(end);
  }
  return bangs;
}

/**
 * The reference moved by the given distance. A relative row and column move, an
 * absolute one stays where it is; a reference that would leave the sheet becomes
 * `#REF!`, the way a spreadsheet writes it.
 */
export function moveReference(token: string, dRow: number, dCol: number): string {
  const parts = referenceParts(token);
  if (!parts) return token;

  let column = parts.column;
  if (!parts.columnFixed) {
    const moved = colLabelToIndex(parts.column) + dCol;
    if (moved < 0) return '#REF!';
    column = colIndexToLabel(moved);
  }

  let row = parts.row;
  if (!parts.rowFixed) {
    const moved = Number(parts.row) + dRow;
    if (moved < 1) return '#REF!';
    row = String(moved);
  }

  return `${parts.columnFixed ? '$' : ''}${column}${parts.rowFixed ? '$' : ''}${row}`;
}
