// The reference translator a fill needs.
//
// HyperFormula 3 has no public copy-with-reference-adjustment, so a fill moves
// the cell references itself. It scans the canonical formula the way the locale
// rewriter scans its input: quoted text and quoted sheet names pass through
// untouched, whole words that are not references pass through, and every
// reference that is not $-pinned follows the fill offset. A reference that
// would leave the sheet becomes #REF!.

import { colIndexToLabel } from './address';
import { MAX_COLUMNS, MAX_ROWS } from './limits';

// A reference is letters then digits, but a word that merely contains them
// (LOG10), a decimal point or the "!" of a sheet reference is not part of one.
// The sticky flags keep every match anchored where the walk stands.
const CELL_REF = /(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?![A-Za-z0-9_.(!])/gy;
const WORD = /[A-Za-z_][A-Za-z0-9_.äöüßÄÖÜ]*/gy;

export function translateFormula(formula: string, dr: number, dc: number): string {
  if (!formula.startsWith('=')) return formula;
  let out = '';
  let i = 0;
  while (i < formula.length) {
    const ch = formula[i];
    // Text and quoted sheet names pass through untouched; a quote escapes itself.
    if (ch === '"' || ch === "'") {
      const end = endOfLiteral(formula, i, ch);
      out += formula.slice(i, end);
      i = end;
      continue;
    }
    CELL_REF.lastIndex = i;
    const ref = CELL_REF.exec(formula);
    if (ref && ref.index === i) {
      out += shiftReference(ref[1], ref[2], ref[3], ref[4], dr, dc);
      i += ref[0].length;
      continue;
    }
    WORD.lastIndex = i;
    const word = WORD.exec(formula);
    if (word && word.index === i) {
      out += word[0];
      i += word[0].length;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function shiftReference(
  colDollar: string,
  letters: string,
  rowDollar: string,
  digits: string,
  dr: number,
  dc: number
): string {
  const col =
    letters.toUpperCase().split('').reduce((acc, letter) => acc * 26 + (letter.charCodeAt(0) - 64), 0) - 1;
  const row = Number(digits) - 1;
  const nextCol = colDollar ? col : col + dc;
  const nextRow = rowDollar ? row : row + dr;
  if (nextCol < 0 || nextCol > MAX_COLUMNS - 1 || nextRow < 0 || nextRow > MAX_ROWS - 1) {
    return '#REF!';
  }
  return `${colDollar}${colIndexToLabel(nextCol)}${rowDollar}${nextRow + 1}`;
}

/** `"a""b"` and `'it''s'` end behind the doubled quote. */
function endOfLiteral(formula: string, start: number, quote: string): number {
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
