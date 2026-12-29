import type { HyperFormula } from 'hyperformula';
import { parseUserInput, styleKey } from './address';
import { setKeyed } from './cellMeta';
import { shiftFormulaRefs } from './formulaShift';
import { transposeFormulaRefs } from './formulaTranspose';
import { moveFormulaRefs, type MoveFollow } from './moveFormulas';
import { rangeTouchesMerge } from './merges';
import type { CellBounds, SheetMeta } from '../types/grid';
import type { ClipboardPayload } from './clipboard';
import type { CellContent } from './history';

/**
 * Writing a copy into the sheet.
 *
 * A plain paste writes the content of the cells and the look of the cells. A paste
 * special asks for one of the two without the other, and may mirror the copy: a row
 * becomes a column and a column becomes a row.
 */

/** What a paste writes: the content of the cells, the look of the cells, or both. */
export type PasteMode = 'all' | 'values' | 'formats';

/** What a paste does with the copy it holds. */
export interface PasteRequest {
  mode: PasteMode;
  /** The copy changes places: a row becomes a column and a column becomes a row. */
  transpose: boolean;
}

/** One cell of a paste: where it lands and which cell of the copy it comes from. */
export interface Placement {
  targetRow: number;
  targetCol: number;
  sourceRow: number;
  sourceCol: number;
}

/** The shape of a copy: its rows and its columns. A transpose swaps their places. */
export function shapeOf(payload: ClipboardPayload, transpose: boolean): { rows: number; cols: number } {
  return transpose
    ? { rows: payload.cols, cols: payload.rows }
    : { rows: payload.rows, cols: payload.cols };
}

/**
 * The part of the target a cut fills when it moves: the block once, at the top left
 * of the target, however wide the selection around it was. A copy repeats itself over
 * a larger target; a move does not, for the source empties once and a move that lands
 * the same cells twice would take the cells between them away.
 *
 * Returns `null` when the copy holds no cell, so a move of nothing writes nothing.
 */
export function moveTargetBounds(
  payload: ClipboardPayload,
  target: CellBounds,
  transpose = false
): CellBounds | null {
  const shape = shapeOf(payload, transpose);
  if (shape.rows < 1 || shape.cols < 1) return null;
  return {
    minRow: target.minRow,
    minCol: target.minCol,
    maxRow: target.minRow + shape.rows - 1,
    maxCol: target.minCol + shape.cols - 1,
  };
}

/**
 * Where the cells of a copy land in the target. A copy that fits several times into
 * the target is repeated, the way a spreadsheet repeats it; a copy that is larger
 * than the target reaches past it, because the block is written whole.
 *
 * A transpose writes its mirrored block once: the repetition of a block over a larger
 * target belongs to the plain paste.
 */
export function planPlacements(
  payload: ClipboardPayload,
  target: CellBounds,
  transpose = false
): Placement[] {
  const shape = shapeOf(payload, transpose);
  // A copy that holds no visible row lays nothing down; dividing by its height would run wide.
  if (shape.rows < 1 || shape.cols < 1) return [];
  const targetRows = target.maxRow - target.minRow + 1;
  const targetCols = target.maxCol - target.minCol + 1;
  const repeatsRow = transpose ? 1 : targetRows >= shape.rows ? Math.floor(targetRows / shape.rows) : 1;
  const repeatsCol = transpose ? 1 : targetCols >= shape.cols ? Math.floor(targetCols / shape.cols) : 1;
  const placements: Placement[] = [];
  for (let repeatRow = 0; repeatRow < repeatsRow; repeatRow++) {
    for (let repeatCol = 0; repeatCol < repeatsCol; repeatCol++) {
      for (let row = 0; row < shape.rows; row++) {
        for (let col = 0; col < shape.cols; col++) {
          placements.push({
            targetRow: target.minRow + repeatRow * shape.rows + row,
            targetCol: target.minCol + repeatCol * shape.cols + col,
            // A transpose reads the copy across: the cell at (row, col) of the mirrored
            // block comes from the cell at (col, row) of the copy.
            sourceRow: transpose ? col : row,
            sourceCol: transpose ? row : col,
          });
        }
      }
    }
  }
  return placements;
}

/** The part of the target a copy fills: the cells that are written. */
export function pastedBounds(
  payload: ClipboardPayload,
  target: CellBounds,
  transpose = false
): CellBounds {
  const placements = planPlacements(payload, target, transpose);
  if (placements.length === 0) return target;
  let maxRow = target.minRow;
  let maxCol = target.minCol;
  for (const placement of placements) {
    maxRow = Math.max(maxRow, placement.targetRow);
    maxCol = Math.max(maxCol, placement.targetCol);
  }
  return { minRow: target.minRow, minCol: target.minCol, maxRow, maxCol };
}

/**
 * The cell the block of a placement stands on: the top left of the block the cell
 * belongs to. A copy that is repeated over a larger target brings a block with it,
 * and every block mirrors its own copy.
 */
function blockOriginOf(
  placement: Placement,
  target: CellBounds,
  shape: { rows: number; cols: number }
): { row: number; col: number } {
  return {
    row: target.minRow + Math.floor((placement.targetRow - target.minRow) / shape.rows) * shape.rows,
    col: target.minCol + Math.floor((placement.targetCol - target.minCol) / shape.cols) * shape.cols,
  };
}

/**
 * The text of a cell, written so that it stays text. A string that the engine would
 * read as a number, as a boolean or as a formula is marked as text.
 */
function asText(value: string): string {
  if (value === '') return '';
  if (value.startsWith('=')) return `'${value}`;
  const parsed = parseUserInput(value);
  return typeof parsed === 'number' || typeof parsed === 'boolean' ? `'${value}` : value;
}

/** The value of a cell, written so that a text stays a text. */
function valueToWrite(value: CellContent): CellContent {
  return typeof value === 'string' ? asText(value) : value;
}

/** Whether the content of a cell is a formula. */
function isFormula(raw: CellContent): raw is string {
  return typeof raw === 'string' && raw.startsWith('=');
}

/**
 * What a cell of a copy writes into the sheet.
 *
 * With a plain paste the formulas move with their cells and their relative references
 * follow, the way a spreadsheet moves them. With a transpose the copy is mirrored, and
 * a reference into the copied block is mirrored with it.
 */
function contentOf(
  source: { raw: CellContent; value?: CellContent },
  placement: Placement,
  payload: ClipboardPayload,
  target: CellBounds,
  transpose: boolean,
  shape: { rows: number; cols: number },
  sheetName?: string,
  follow?: MoveFollow
): CellContent {
  const sourceCell = {
    // Where the cell really stood: with rows left out of the copy the payload row and
    // the sheet row part, and the distance a formula travels is the real one.
    row: payload.originRows?.[placement.sourceRow] ?? payload.origin.row + placement.sourceRow,
    col: payload.origin.col + placement.sourceCol,
  };
  const destCell = { row: placement.targetRow, col: placement.targetCol };
  if (!isFormula(source.raw)) return valueToWrite(source.raw);
  // A move is not a copy: the formula keeps the reads it had.
  if (follow) return moveFormulaRefs(source.raw, follow);
  if (transpose) {
    const minSourceRow = payload.originRows?.[0] ?? payload.origin.row;
    const maxSourceRow =
      payload.originRows?.[payload.originRows.length - 1] ?? payload.origin.row + payload.rows - 1;
    return transposeFormulaRefs(
      source.raw,
      sourceCell,
      destCell,
      payload.origin,
      blockOriginOf(placement, target, shape),
      {
        minRow: minSourceRow,
        maxRow: maxSourceRow,
        minCol: payload.origin.col,
        maxCol: payload.origin.col + payload.cols - 1,
      },
      sheetName,
      payload.originRows
    );
  }
  const dRow = destCell.row - sourceCell.row;
  const dCol = destCell.col - sourceCell.col;
  return shiftFormulaRefs(source.raw, dRow, dCol);
}

/**
 * Writes a copy into the sheet and returns the cells it wrote.
 *
 * The formulas move with the cells and their relative references follow, the way a
 * spreadsheet moves them; the look of the cell comes with it. A paste of values only
 * writes what the cells hold and leaves the look of the target alone; a paste of
 * formats only writes the look and leaves the content of the target alone. The whole
 * paste is one step of the undo history.
 */
export function pasteInto(
  hf: HyperFormula,
  sheetId: number,
  sheet: SheetMeta | undefined,
  target: CellBounds,
  payload: ClipboardPayload,
  grow: (rows: number, cols: number) => void,
  request: PasteRequest = { mode: 'all', transpose: false },
  follow?: MoveFollow
): CellBounds {
  const { mode, transpose } = request;
  const placements = planPlacements(payload, target, transpose);
  if (placements.length === 0) return target;
  const written = pastedBounds(payload, target, transpose);
  if (sheet) {
    const landing = rangeTouchesMerge(sheet.merges, {
      minRow: written.minRow,
      maxRow: written.maxRow,
      minCol: written.minCol,
      maxCol: written.maxCol,
    });
    if (landing) {
      throw new Error('Pasting over a merged cell is not supported. Unmerge it first.');
    }
  }
  grow(written.maxRow + 1, written.maxCol + 1);

  const shape = shapeOf(payload, transpose);
  hf.batch(() => {
    for (const placement of placements) {
      const source = payload.cells[placement.sourceRow]?.[placement.sourceCol];
      if (!source) continue;
      if (mode !== 'formats') {
        // A paste of values writes what the cell holds, not the formula that holds it.
        const content =
          mode === 'values' && isFormula(source.raw)
            ? valueToWrite(source.value ?? null)
            : contentOf(source, placement, payload, target, transpose, shape, sheet?.name, follow);
        hf.setCellContents(
          { sheet: sheetId, row: placement.targetRow, col: placement.targetCol },
          [[content]]
        );
      }
      if (mode !== 'values' && sheet) {
        const key = styleKey(placement.targetRow, placement.targetCol);
        if (source.style) {
          const look = { ...source.style };
          // The lock of a cell is no look a copy carries onto a locked sheet: the cell keeps its own.
          if (sheet.protection?.enabled) {
            const own = sheet.styles[key]?.locked;
            if (own === undefined) delete look.locked;
            else look.locked = own;
          }
          sheet.styles[key] = look;
        } else delete sheet.styles[key];
        // A link lands with a copy the way the look does; a note lands only with a
        // move, the way a spreadsheet leaves a note where it was written.
        if (mode === 'all') {
          sheet.hyperlinks = setKeyed(sheet.hyperlinks, key, source.link ? { ...source.link } : undefined);
          if (follow) sheet.comments = setKeyed(sheet.comments, key, source.note ? { ...source.note } : undefined);
        }
      }
    }
  });
  return written;
}
