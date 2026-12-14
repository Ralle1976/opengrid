import {
  cellOf,
  formulaReferences,
  isCellReference,
  ownSheetBangs,
  referenceParts,
} from './formulaRefs';
import { sheetPrefix } from './sheetNames';
import { sheetNameStartAt, tokenAt, type LandingMap } from './bystanders';

/**
 * The formulas a move carries: they keep the reads they had.
 *
 * A move is not a copy. A formula that travels with the move keeps its reading of
 * cells outside the block — `=A1` keeps reading A1 when the block around it went,
 * `=SUM(A1:A2)` keeps reading the whole of a range that travels whole. Reads into
 * the block follow to the landing: `=B1` reads the place B1 came to. Over the
 * sheets: a read the move left behind gets the name of the sheet the formula left
 * in front of it, a read into the landing block rides bare, and a read of a third
 * sheet keeps its name. A range follows whole or not at all: a range whose cells
 * did not all travel stands and reads what went and what stood.
 */

/** What the formulas a move carries follow: where each cell landed, the sheet they left. */
export interface MoveFollow {
  /** Where each cell of the source stands after the move. */
  map: LandingMap;
  /** The name of the sheet the formulas leave. */
  cutSheetName: string;
  /** Whether the move lands on the sheet it left. */
  sameSheet: boolean;
}

/** The part of a formula the rewrite replaces, and what stands there now. */
interface Span {
  start: number;
  end: number;
  text: string;
}

/** The name in front of a bang, unquoted, with the place it starts at. */
function sheetNameSpanBefore(formula: string, bang: number): { name: string; start: number } {
  const start = sheetNameStartAt(formula, bang);
  const raw = formula.slice(start, bang);
  return {
    name: raw.startsWith("'") ? raw.slice(1, -1).replace(/''/g, "'") : raw,
    start,
  };
}

/** A token that a `!` follows directly is a sheet's name, not a reference. */
function isSheetNameToken(formula: string, ref: { end: number }): boolean {
  return /^[A-Za-z0-9_$]*!/.test(formula.slice(ref.end));
}

/** Whether every cell of the range between the two endpoints travelled. */
function travelled(
  first: { row: number; col: number },
  last: { row: number; col: number },
  map: LandingMap
): boolean {
  for (let row = first.row; row <= last.row; row++) {
    if (!map.at(row, first.col)) return false;
    if (last.col !== first.col && !map.at(row, last.col)) return false;
  }
  return true;
}

/**
 * The formula with its reads rewritten for the move it travels in. Returns the
 * formula unchanged when no read of it follows or needs the sheet named.
 */
export function moveFormulaRefs(formula: string, follow: MoveFollow): string {
  const refs = formulaReferences(formula);
  if (refs.length === 0) return formula;
  const bangs = ownSheetBangs(formula, follow.cutSheetName);
  // The formula lands where the block lands: reads into the landing block ride
  // bare, and over the sheets the formula names the sheet it left.
  const leftBehindSheet = follow.sameSheet ? null : follow.cutSheetName;
  const rewritten: (Span | null)[] = new Array(refs.length).fill(null);
  let changed = false;

  for (let i = 0; i < refs.length; i++) {
    const ref = refs[i];
    if (isSheetNameToken(formula, ref)) continue;

    const bang = ref.before === '!' ? ref.start - 1 : null;
    const sheet = bang !== null ? sheetNameSpanBefore(formula, bang) : null;
    const namesCutSheet = sheet && bang !== null ? bangs.has(bang) : true;
    const cell = namesCutSheet && isCellReference(ref) ? cellOf(ref.text) : null;
    if (!cell) continue; // a read of a third sheet, or no cell at all: the text keeps its place.

    const parts = referenceParts(ref.text)!;
    const next = refs[i + 1];

    // A range follows whole or not at all: every cell of it travelled, or it
    // stands and reads the sheet it is on.
    if (next && isCellReference(next) && formula.slice(ref.end, next.start).trim() === ':') {
      const lastParts = referenceParts(next.text)!;
      const lastCell = cellOf(next.text)!;
      if (travelled(cell, lastCell, follow.map)) {
        // Both endpoints land with the formula: bare, the name of the sheet they
        // carried is gone.
        rewritten[i] = { start: sheet ? sheet.start : ref.start, end: ref.end, text: tokenAt(follow.map.at(cell.row, cell.col)!, parts) };
        rewritten[i + 1] = {
          start: next.before === '!' ? sheetNameStartAt(formula, next.start - 1) : next.start,
          end: next.end,
          text: tokenAt(follow.map.at(lastCell.row, lastCell.col)!, lastParts),
        };
        changed = true;
        i += 1;
        continue;
      }
      // The range stands: its reads keep their cells. Over the sheets the name of
      // the sheet it left stands in front of the first end, and the second end
      // shares the name — the colon binds them to the same sheet.
      if (leftBehindSheet && !sheet) {
        rewritten[i] = {
          start: ref.start,
          end: next.end,
        text: `${sheetPrefix(leftBehindSheet)}${ref.text}:${next.text}`,
        };
        changed = true;
      }
      i += 1;
      continue;
    }

    const to = follow.map.at(cell.row, cell.col);
    if (!to) {
      // The read stood still while the block around it moved: the formula keeps
      // it, but over the sheets the name of the sheet it left comes before it.
      if (leftBehindSheet && !sheet) {
        rewritten[i] = { start: ref.start, end: ref.end, text: sheetPrefix(leftBehindSheet) + ref.text };
        changed = true;
      }
      continue;
    }
    // The read travelled into the block: it names the place it came to, bare —
    // the formula stands where the block landed.
    rewritten[i] = { start: sheet ? sheet.start : ref.start, end: ref.end, text: tokenAt(to, parts) };
    changed = true;
  }

  if (!changed) return formula;
  let out = '';
  let copied = 0;
  for (let i = 0; i < refs.length; i++) {
    const piece = rewritten[i];
    if (!piece) continue;
    out += formula.slice(copied, piece.start);
    out += piece.text;
    copied = piece.end;
  }
  return out + formula.slice(copied);
}
