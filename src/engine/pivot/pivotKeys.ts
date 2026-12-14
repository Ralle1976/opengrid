import { colIndexToLabel } from '../address';
import type { RawCellValue } from '../../types/grid';

// A pivot counts its groups in maps, so a tuple of labels needs a string of its own. The
// labels of a tuple are joined by NUL, and the three characters the key uses for itself are
// escaped inside a label: two tuples that merely look alike once joined never share a key.
const SEPARATOR = '\u0000';
const ESCAPE = '\u0001';
const BLANK = '\u0002';
const KEY_CHARACTERS = /[\u0000-\u0002]/;

function escaped(label: string): string {
  if (!KEY_CHARACTERS.test(label)) return label;
  return label
    .replace(/[\u0001\u0002]/g, (character) => ESCAPE + character)
    .replace(/\u0000/g, () => ESCAPE + SEPARATOR);
}

/**
 * The key of a tuple of labels. `null` stands for a cell that holds nothing and gets a slot
 * no label can spell, so that such a group never merges with a cell that reads like its caption.
 */
export function keyOf(labels: readonly (string | null)[]): string {
  return labels.map((label) => (label === null ? BLANK : escaped(label))).join(SEPARATOR);
}

/** Whether a cell holds nothing: empty, missing from its row, or an empty text. */
export function isBlank(cell: RawCellValue | undefined): boolean {
  return cell === null || cell === undefined || cell === '';
}

/**
 * The content a cell takes for a label to stay text, whatever it reads like. The label
 * is a value and never a raw input, so it is marked every time: unmarked, the engine
 * reads `+5`, `.5` and `5%` as numbers, `#N/A` as an error and `=1+1` as a formula.
 */
export function textCell(label: string): string {
  return `'${label}`;
}

/** The label a cell gives its group, or null for a cell that holds nothing. */
export function labelOf(cell: RawCellValue | undefined): string | null {
  if (isBlank(cell)) return null;
  return typeof cell === 'string' ? cell : String(cell);
}

/**
 * The name a header cell gives its field. A cell that holds nothing leaves the field the
 * letter of its column, so that the field can still be named and told apart.
 */
export function fieldNameOf(cell: RawCellValue | undefined, col: number): string {
  return labelOf(cell) ?? colIndexToLabel(col);
}
