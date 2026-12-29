// The data tools of the workbook: the rows that repeat an earlier row, taken off; a
// text cut into fields; and the search for the value that brings a cell to a goal. Each
// is one step the user can take back - or no step at all, when nothing changed.

import type { HyperFormula } from 'hyperformula';
import { normalizeRange, styleKey } from './address';
import { inputContent } from './cellInput';
import { duplicateRowIndexes, splitText, type TextDelimiter } from './dataTools';
import { goalSeek, type GoalSeekOutcome } from './goalSeek';
import { rangeTouchesMerge } from './merges';
import { assertOpen, isProtected, ProtectedSheetError } from './protection';
import { applyStructureRemoval } from './structure';
import type { CellAddress, CellRange, SheetMeta } from '../types/grid';
import type { FormulaLocale } from './formulaLocale';
import type { SheetBook } from './sheetBook';
import type { ValidationGate } from './validationRead';

/** What the data tools need from the engine that hosts them. */
export interface ToolHost {
  book: SheetBook;
  hf: () => HyperFormula;
  sheetId: (sheetIndex: number) => number;
  /** Lets the sheet grow to hold a write that reaches past its edge. */
  fitSheet: (sheetIndex: number, sheetId: number, rows: number, cols: number) => void;
  locale: () => FormulaLocale;
  /** What a cell shows, spelled out the way the grid shows it. */
  display: (sheetIndex: number, row: number, col: number) => string;
  /** The validation gate for cell writes. */
  gate: ValidationGate;
  /** Records a write of one sheet as one step of the undo history. */
  recordCells: (sheetIndex: number, range: CellRange, mutate: () => void) => SheetMeta[];
  /** Records a change of one whole sheet as one step of the undo history. */
  recordSheet: (sheetIndex: number, mutate: () => void) => SheetMeta[];
}

export type DataToolErrorCode = 'textToColumns.merged' | 'goalSeek.formulaChangingCell';

/** Thrown by EngineTools when a data tool refuses input; the controller translates via `code`. */
export class DataToolError extends Error {
  constructor(readonly code: DataToolErrorCode, message: string) {
    super(message);
    this.name = 'DataToolError';
  }
}

export class EngineTools {
  constructor(private host: ToolHost) {}

  private get hf(): HyperFormula {
    return this.host.hf();
  }

  /**
   * Takes the rows of a range that repeat an earlier row, the way Excel's tool does: the
   * first of alike rows stays and the later ones go. Only the columns chosen are
   * compared, counted from the left of the range - every one when none is chosen - and
   * `hasHeader` lets the first line stand. A row that is empty in every compared column
   * is never a duplicate.
   *
   * Whole rows go, as they do in Excel: what stands to the right of the range stays in
   * line with its row, and the cells below move up. One step of the history takes every
   * removed row back. A locked sheet refuses the tool, for it moves every cell.
   */
  public removeDuplicates(
    sheetIndex: number,
    range: CellRange,
    columns: readonly number[],
    hasHeader: boolean
  ): number {
    const box = normalizeRange(range);
    const sheet = this.host.book.at(sheetIndex);
    if (!sheet) return 0;
    if (isProtected(sheet)) throw new ProtectedSheetError();
    const sheetId = this.host.sheetId(sheetIndex);
    const width = box.maxCol - box.minCol + 1;
    const lookedAt = [...new Set(columns.length > 0 ? columns : Array.from({ length: width }, (_, col) => col))].sort(
      (a, b) => a - b
    );
    const first = box.minRow + (hasHeader ? 1 : 0);
    const lines: unknown[][] = [];
    for (let row = first; row <= box.maxRow; row++) {
      lines.push(lookedAt.map((col) => this.hf.getCellValue({ sheet: sheetId, row, col: box.minCol + col })));
    }
    const empty = (line: unknown[]): boolean => line.every((value) => value === null || value === undefined || value === '');
    const removed = duplicateRowIndexes(lines)
      .filter((index) => !empty(lines[index]))
      .map((index) => first + index);
    if (removed.length === 0) return 0;
    this.host.recordSheet(sheetIndex, () => {
      applyStructureRemoval(this.hf, sheetId, sheet, 'row', removed);
    });
    return removed.length;
  }

  /**
   * Cuts what the cells of the first column of a range show into fields and writes the
   * fields from that column to the right, each the way it would be typed into its cell.
   * A row that does not split stands as it is. A landing that would write into a merged
   * cell is refused before anything is written, and a locked sheet refuses the tool too.
   * Returns how many columns were written; nothing is written, and no step of the history
   * opens, when no row splits.
   */
  public textToColumns(
    sheetIndex: number,
    range: CellRange,
    delimiter: TextDelimiter,
    custom?: string
  ): number {
    const box = normalizeRange(range);
    const sheet = this.host.book.at(sheetIndex);
    if (!sheet) return 0;
    const rows: string[][] = [];
    for (let row = box.minRow; row <= box.maxRow; row++) {
      const fields = splitText(this.host.display(sheetIndex, row, box.minCol), delimiter, custom);
      rows.push(fields.length > 1 ? fields : []);
    }
    const width = rows.reduce((widest, fields) => Math.max(widest, fields.length), 0);
    if (width === 0) return 0;
    const landing = { minRow: box.minRow, maxRow: box.maxRow, minCol: box.minCol, maxCol: box.minCol + width - 1 };
    assertOpen(sheet, landing);
    if (rangeTouchesMerge(sheet.merges, landing)) {
      throw new DataToolError(
        'textToColumns.merged',
        'Text to Columns would write into a merged cell. Unmerge it first.'
      );
    }
    rows.forEach((fields, offset) => {
      const row = box.minRow + offset;
      fields.forEach((field, index) => {
        this.host.gate.assertAllowedInput(sheetIndex, row, box.minCol + index, field);
      });
    });
    this.host.fitSheet(sheetIndex, this.host.sheetId(sheetIndex), landing.maxRow + 1, landing.maxCol + 1);
    this.host.recordCells(
      sheetIndex,
      { start: { row: landing.minRow, col: landing.minCol }, end: { row: landing.maxRow, col: landing.maxCol } },
      () => {
        rows.forEach((fields, offset) => {
          const row = box.minRow + offset;
          fields.forEach((field, index) => {
            const col = box.minCol + index;
            const style = sheet.styles[styleKey(row, col)];
            const content = inputContent(field, style?.numFmt, this.host.locale(), style?.formatCode);
            this.hf.setCellContents({ sheet: this.host.sheetId(sheetIndex), row, col }, [[content]]);
          });
        });
      }
    );
    return width;
  }

  /**
   * Seeks the value the changing cell has to hold for the set cell to show `target`
   * (see goalSeek.ts). Every trial is written into the sheet and read back, and none of
   * the trials is a step of the history: the cell holds what it held when the search
   * ends, and the value that was found is written as one step. Nothing is written, and
   * no step opens, when nothing was found.
   */
  public goalSeek(
    sheetIndex: number,
    setCell: CellAddress,
    target: number,
    changingCell: CellAddress,
    options: { tolerance?: number; maxIterations?: number } = {}
  ): GoalSeekOutcome {
    const sheet = this.host.book.at(sheetIndex);
    assertOpen(sheet, {
      minRow: changingCell.row,
      maxRow: changingCell.row,
      minCol: changingCell.col,
      maxCol: changingCell.col,
    });
    const hf = this.hf;
    const sheetId = this.host.sheetId(sheetIndex);
    const change = { sheet: sheetId, row: changingCell.row, col: changingCell.col };
    const watch = { sheet: sheetId, row: setCell.row, col: setCell.col };
    const before = hf.getCellSerialized(change);
    if (typeof before === 'string' && before.startsWith('=')) {
      throw new DataToolError(
        'goalSeek.formulaChangingCell',
        'The changing cell must hold a value, not a formula.'
      );
    }
    const held = hf.getCellValue(change);
    const start = typeof held === 'number' && Number.isFinite(held) ? held : 0;
    let outcome: GoalSeekOutcome;
    try {
      outcome = goalSeek((x) => {
        hf.setCellContents(change, [[x]]);
        const reached = hf.getCellValue(watch);
        return typeof reached === 'number' ? reached : Number.NaN;
      }, { target, start, ...options });
    } finally {
      hf.setCellContents(change, [[before]]);
    }
    const found = outcome.ok ? outcome.value : null;
    if (found === null) return outcome;
    this.host.gate.assertAllowedValue(sheetIndex, changingCell.row, changingCell.col, found, String(found));
    this.host.recordCells(
      sheetIndex,
      { start: { row: changingCell.row, col: changingCell.col }, end: { row: changingCell.row, col: changingCell.col } },
      () => {
        hf.setCellContents(change, [[found]]);
      }
    );
    return outcome;
  }
}
