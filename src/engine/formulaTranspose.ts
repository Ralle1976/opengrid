import { colIndexToLabel } from './address';
import {
  cellOf,
  formulaReferences,
  isCellReference,
  moveReference,
  ownSheetBangs,
  referenceParts,
} from './formulaRefs';
import type { CellAddress, CellBounds } from '../types/grid';

/**
 * The mirroring of a formula.
 *
 * A transpose is a reflection across the diagonal of the copied block: a row becomes a
 * column and a column becomes a row. A formula travels with its cell, and its
 * references travel with it:
 *
 * - a reference to a cell **inside** the copied block follows the reflection and names
 *   the mirrored counterpart of the cell it named;
 * - a reference to a cell **outside** the block keeps its distance to the formula: the
 *   formula moved, and the reference moves with it, the way a spreadsheet moves it;
 * - a reference written with a dollar sign names a fixed cell and stays where it is;
 * - a reference to another sheet belongs to that sheet and stays where it is.
 */

/** The reference with its cell mirrored across the diagonal of the block. */
function mirroredReference(
  destOrigin: CellAddress,
  payloadRow: number,
  payloadCol: number
): string {
  const row = destOrigin.row + payloadCol;
  const col = destOrigin.col + payloadRow;
  // A reference that would leave the sheet becomes `#REF!`, the way a spreadsheet writes it.
  if (row < 0 || col < 0) return '#REF!';
  return `${colIndexToLabel(col)}${row + 1}`;
}

/** Whether the reference names a cell of the copied block. */
function insideBlock(cell: CellAddress, block: CellBounds): boolean {
  return (
    cell.row >= block.minRow && cell.row <= block.maxRow && cell.col >= block.minCol && cell.col <= block.maxCol
  );
}

/**
 * The formula with its references mirrored.
 *
 * `sourceCell` is the cell the formula stands on in the copy, `destCell` the cell it
 * lands on in the mirror. `sourceOrigin` is the cell of the copy that stands at its top
 * left, `destOrigin` the cell the mirror stands at. `sourceRows` names the sheet row each
 * row of the copy came from, set when rows were left out of the copy: the mirror then
 * reads the copy in its own rows, and a reference to a row the copy does not hold moves
 * with the formula instead. A formula that is not a formula comes back as it was.
 */
export function transposeFormulaRefs(
  formula: string,
  sourceCell: CellAddress,
  destCell: CellAddress,
  sourceOrigin: CellAddress,
  destOrigin: CellAddress,
  sourceBlock: CellBounds,
  sheetName?: string,
  sourceRows?: number[]
): string {
  if (!formula.startsWith('=')) return formula;

  const ownBangs = sheetName ? ownSheetBangs(formula, sheetName) : undefined;
  // The row of the copy a sheet row stands on: without rows left out this is the
  // distance from the top of the copy, with them left out the order the copy holds.
  const payloadRowOf = (row: number): number =>
    sourceRows ? sourceRows.indexOf(row) : row - sourceOrigin.row;
  const dRow = destCell.row - sourceCell.row;
  const dCol = destCell.col - sourceCell.col;
  let out = '';
  let copied = 0;
  for (const ref of formulaReferences(formula)) {
    out += formula.slice(copied, ref.start);
    copied = ref.end;
    const cell = isCellReference(ref) ? cellOf(ref.text) : null;
    const onAnotherSheet = ref.before === '!' && !ownBangs?.has(ref.start - 1);
    const anchored = referenceParts(ref.text)?.columnFixed || referenceParts(ref.text)?.rowFixed;
    const payloadRow = cell === null ? -1 : payloadRowOf(cell.row);
    if (cell === null || onAnotherSheet || anchored || payloadRow < 0 || !insideBlock(cell, sourceBlock)) {
      out += moveReference(ref.text, dRow, dCol);
      continue;
    }
    out += mirroredReference(destOrigin, payloadRow, cell.col - sourceOrigin.col);
  }
  return out + formula.slice(copied);
}
