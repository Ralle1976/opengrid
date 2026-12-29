import { CellValueDetailedType, type HyperFormula } from 'hyperformula';
import type { CellBounds, CellRange, NumberFormat, SheetMeta } from '../types/grid';
import { normalizeRange } from './address';

function inferredNumFmt(detailed: CellValueDetailedType): NumberFormat | undefined {
  switch (detailed) {
    case CellValueDetailedType.NUMBER_DATE:
      return 'date';
    case CellValueDetailedType.NUMBER_DATETIME:
      return 'datetime';
    case CellValueDetailedType.NUMBER_TIME:
      return 'time';
    case CellValueDetailedType.NUMBER_PERCENT:
      return 'percent';
    default:
      return undefined;
  }
}
import { inputContent } from './cellInput';
import { clearKeyed } from './cellMeta';
import { clearSheetRange } from './clearRange';
import {
  capturePayload,
  copyRangeAsTsvText,
  pasteBlockInto,
  splitPasteLines,
  type ClipboardPayload,
} from './clipboard';
import { pasteInto, pastedBounds, type PasteRequest } from './paste';
import { assertWholeMergeCut } from './mergeCarry';
import { assertOpen } from './protection';
import { fillSheetRange } from './fillSheet';
import { coveredCells, rangeTouchesMerge } from './merges';
import type { FormulaLocale } from './formulaLocale';
import type { SheetBook } from './sheetBook';
import type { ValidationGate } from './validationRead';

/**
 * The writes of the cells: what a user types, clears, copies, pastes, moves and
 * fills. Every write is one step of the undo history, so a paste over many cells
 * is taken back with one undo, the way it was made.
 */

/** What the writes of the cells need from the engine that hosts them. */
export interface WriteHost {
  book: SheetBook;
  hf: () => HyperFormula;
  sheetId: (sheetIndex: number) => number;
  /** Lets the sheet grow to hold a write that reaches past its edge. */
  fitSheet: (sheetIndex: number, sheetId: number, rows: number, cols: number) => void;
  /** The rows a filter hides or that are hidden by hand. */
  hiddenRows: (sheetIndex: number) => Set<number>;
  locale: () => FormulaLocale;
  /** The raw input a cell holds, so a fill can reuse what the user typed. */
  rawInput: (sheetIndex: number, row: number, col: number) => string;
  /** The validation gate for cell writes. */
  gate: ValidationGate;
  /** Records a write of one sheet as one step of the undo history. */
  recordCells: (sheetIndex: number, range: CellRange, mutate: () => void) => SheetMeta[];
  /** Records a write that reaches beyond one sheet as one step of the history. */
  recordWorkbook: (mutate: () => void) => SheetMeta[];
}

export class EngineWrites {
  constructor(private host: WriteHost) {}

  /**
   * Writes into a cell. A cell that is formatted as a date takes what the user typed
   * as a date and holds the number of that day, so the format has something to show.
   * A locked sheet refuses the write before anything is written, as long as the cell
   * is not one of the ones its style opened.
   */
  public setCellInput(sheetIndex: number, row: number, col: number, raw: string): SheetMeta[] {
    const sheet = this.host.book.at(sheetIndex);
    assertOpen(sheet, { minRow: row, maxRow: row, minCol: col, maxCol: col });
    return this.host.recordCells(sheetIndex, { start: { row, col }, end: { row, col } }, () => {
      const sheetId = this.host.sheetId(sheetIndex);
      this.host.fitSheet(sheetIndex, sheetId, row + 1, col + 1);
      const key = `${row}:${col}`;
      const existingStyle = sheet?.styles[key];
      const numFmt = existingStyle?.numFmt;
      const content = inputContent(raw, numFmt, this.host.locale(), existingStyle?.formatCode);
      const addr = { sheet: sheetId, row, col };
      this.host.hf().setCellContents(addr, [[content]]);
      if (sheet && (!numFmt || numFmt === 'general') && existingStyle?.formatCode !== '@') {
        const inferred = inferredNumFmt(this.host.hf().getCellValueDetailedType(addr));
        if (inferred) {
          sheet.styles[key] = { ...existingStyle, numFmt: inferred };
        }
      }
    });
  }

  /**
   * Writes into several cells as one step of the history: a replacement over many
   * cells is taken back with one undo, the way it was made.
   */
  public setCells(
    sheetIndex: number,
    updates: { row: number; col: number; raw: string }[]
  ): SheetMeta[] {
    if (updates.length === 0) return this.host.book.all();
    const minRow = Math.min(...updates.map((update) => update.row));
    const maxRow = Math.max(...updates.map((update) => update.row));
    const minCol = Math.min(...updates.map((update) => update.col));
    const maxCol = Math.max(...updates.map((update) => update.col));
    const box = { minRow, maxRow, minCol, maxCol };
    assertOpen(this.host.book.at(sheetIndex), box);
    // A replacement over many cells is held to what a write into one cell is: the rule of the
    // cell judges the value before anything is written, and nothing is written when one refuses.
    for (const update of updates) {
      this.host.gate.assertAllowedInput(sheetIndex, update.row, update.col, update.raw);
    }
    return this.host.recordCells(sheetIndex, { start: { row: minRow, col: minCol }, end: { row: maxRow, col: maxCol } }, () => {
      const sheetId = this.host.sheetId(sheetIndex);
      this.host.fitSheet(sheetIndex, sheetId, maxRow + 1, maxCol + 1);
      for (const update of updates) {
        const style = this.host.book.at(sheetIndex)?.styles[`${update.row}:${update.col}`];
        const content = inputContent(update.raw, style?.numFmt, this.host.locale(), style?.formatCode);
        this.host.hf().setCellContents(
          { sheet: sheetId, row: update.row, col: update.col },
          [[content]]
        );
      }
    });
  }

  /**
   * Empties the cells of a range. A locked sheet refuses it, the way it refuses a write
   * into one cell. A link leaves with the content of its cell; a note stays.
   */
  public clearRange(sheetIndex: number, range: CellRange): void {
    const box = normalizeRange(range);
    assertOpen(this.host.book.at(sheetIndex), box);
    this.host.recordCells(sheetIndex, range, () => {
      clearSheetRange(this.host.hf(), this.host.sheetId(sheetIndex), range, this.host.hiddenRows(sheetIndex));
      const sheet = this.host.book.at(sheetIndex);
      if (sheet) sheet.hyperlinks = clearKeyed(sheet.hyperlinks, box, this.host.hiddenRows(sheetIndex));
    });
  }

  public pasteBlock(sheetIndex: number, startRow: number, startCol: number, tsvText: string): SheetMeta[] {
    const sheetId = this.host.sheetId(sheetIndex);
    const lines = tsvText.split('\n');
    const width = lines.reduce((widest, line) => Math.max(widest, line.split('\t').length), 1);
    const height = tsvText.endsWith('\n') ? lines.length - 1 : lines.length;
    const written = {
      start: { row: startRow, col: startCol },
      end: { row: startRow + Math.max(1, height) - 1, col: startCol + width - 1 },
    };
    assertOpen(this.host.book.at(sheetIndex), normalizeRange(written));
    const pasteLines = splitPasteLines(tsvText);
    for (let r = 0; r < pasteLines.length; r += 1) {
      const cells = pasteLines[r].split('\t');
      for (let c = 0; c < cells.length; c += 1) {
        this.host.gate.assertAllowedInput(sheetIndex, startRow + r, startCol + c, cells[c]);
      }
    }
    return this.host.recordCells(
      sheetIndex,
      written,
      () => {
        pasteBlockInto(
          this.host.hf(),
          sheetId,
          this.host.book.at(sheetIndex),
          startRow,
          startCol,
          tsvText,
          (rows, cols) => this.host.fitSheet(sheetIndex, sheetId, rows, cols),
          this.host.locale()
        );
      }
    );
  }

  /**
   * What a copy holds: the content of the cells, their formulas among them, and the
   * look of the cells. A paste inside the grid uses this, so a formula stays a formula.
   * A row the filter hides or that is hidden by hand stays out, the way the text of the
   * copy does.
   */
  public copyPayload(sheetIndex: number, range: CellRange): ClipboardPayload {
    return capturePayload(
      this.host.hf(),
      this.host.sheetId(sheetIndex),
      this.host.book.at(sheetIndex),
      range,
      this.host.hiddenRows(sheetIndex)
    );
  }

  /**
   * Refuses a cut that would tear a merged block: a selection that cuts into a block
   * without taking all of it, or that leaves one of the block's rows hidden, cannot
   * move the block as one piece. Excel refuses such a cut before anything is copied;
   * so does the grid. A cut of plain cells passes.
   */
  public assertCuttable(sheetIndex: number, range: CellRange): void {
    const sheet = this.host.book.at(sheetIndex);
    if (!sheet) return;
    assertWholeMergeCut(sheet, range, this.host.hiddenRows(sheetIndex));
  }

  /**
   * Writes a copy into the sheet; the formulas move with the cells and the look comes
   * along. A paste special asks for the values or the look alone, and may mirror the
   * copy: a row becomes a column and a column becomes a row.
   */
  public pastePayload(
    sheetIndex: number,
    target: CellBounds,
    payload: ClipboardPayload,
    request: PasteRequest = { mode: 'all', transpose: false }
  ): SheetMeta[] {
    const sheetId = this.host.sheetId(sheetIndex);
    // A copy that is larger than the target reaches past it, so the step of the history
    // has to hold the cells that are really written.
    const written = pastedBounds(payload, target, request.transpose);
    // A paste of the look alone writes no cell, so a locked sheet lets it pass.
    if (request.mode !== 'formats') assertOpen(this.host.book.at(sheetIndex), written);
    this.host.gate.assertAllowedPayload(sheetIndex, target, payload, request);
    return this.host.recordCells(
      sheetIndex,
      {
        start: { row: written.minRow, col: written.minCol },
        end: { row: written.maxRow, col: written.maxCol },
      },
      () => {
        pasteInto(
          this.host.hf(),
          sheetId,
          this.host.book.at(sheetIndex),
          target,
          payload,
          (rows, cols) => this.host.fitSheet(sheetIndex, sheetId, rows, cols),
          request
        );
      }
    );
  }

  /** A copy holds the rows the filter shows and the rows hidden by hand, the way a spreadsheet copies a hidden table. */
  public copyRangeAsTsv(sheetIndex: number, range: CellRange): string {
    return copyRangeAsTsvText(
      this.host.hf(),
      this.host.sheetId(sheetIndex),
      range,
      this.host.hiddenRows(sheetIndex)
    );
  }

  /**
   * Fills the cells of `target` from the neighbouring strip `source` extends
   * them with. The target must be an exact adjacent extension of the source;
   * the sheet grows to hold the fill, or the write is refused at the limits.
   */
  public fillRange(sheetIndex: number, source: CellRange, target: CellRange): SheetMeta[] {
    const sheet = this.host.book.at(sheetIndex);
    if (!sheet) return this.host.book.all();
    // A fill would write into single cells of a merged block; Excel refuses the same way.
    const landing =
      rangeTouchesMerge(sheet.merges, normalizeRange(source)) ??
      rangeTouchesMerge(sheet.merges, normalizeRange(target));
    if (landing) {
      throw new Error('Filling is not available over merged cells. Unmerge them first.');
    }
    assertOpen(sheet, normalizeRange(target));
    return this.host.recordCells(sheetIndex, target, () => {
      fillSheetRange(
        this.host.hf(),
        this.host.sheetId(sheetIndex),
        sheet,
        (row, col) => this.host.rawInput(sheetIndex, row, col),
        (rows, cols) => this.host.fitSheet(sheetIndex, this.host.sheetId(sheetIndex), rows, cols),
        source,
        target
      );
    });
  }

  /**
   * Merges the selection into one block: the anchor keeps its content, the covered cells
   * are emptied so no hidden value travels in copies or exports. The merge itself is part
   * of the sheet's meta, like the styles. A locked sheet refuses it, for it empties cells.
   */
  public mergeRange(sheetIndex: number, range: CellRange): SheetMeta[] {
    assertOpen(this.host.book.at(sheetIndex), normalizeRange(range));
    return this.host.recordCells(sheetIndex, range, () => {
      const rect = this.host.book.merge(sheetIndex, range);
      if (!rect) return;
      const sheetId = this.host.sheetId(sheetIndex);
      this.host.hf().batch(() => {
        for (const cell of coveredCells(rect)) {
          this.host.hf().setCellContents({ sheet: sheetId, row: cell.row, col: cell.col }, [[null]]);
        }
      });
    });
  }

  /**
   * Splits every merged block the selection touches back into single cells. A locked sheet
   * refuses it, as it refuses the merge: the cells the block covered take their own place again.
   */
  public unmergeRange(sheetIndex: number, range: CellRange): SheetMeta[] {
    assertOpen(this.host.book.at(sheetIndex), normalizeRange(range));
    return this.host.recordCells(sheetIndex, range, () => {
      this.host.book.unmerge(sheetIndex, range);
    });
  }
}
