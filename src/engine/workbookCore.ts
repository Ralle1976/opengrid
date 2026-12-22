import { HyperFormula } from 'hyperformula';
import type { CellRange, SheetMeta } from '../types/grid';
import { normalizeRange } from './address';
import { COLUMN_BUFFER, ROW_BUFFER } from './gridDefaults';
import {
  LANGUAGE_PACK,
  registerGermanLanguage,
  type FormulaLocale,
} from './formulaLocale';
import { registerFormulaParity } from './formulaParity';
import { MAX_COLUMNS, MAX_ROWS, sheetSizeProblem } from './limits';
import { SheetBook } from './sheetBook';
import { SheetFeatures } from './sheetFeatures';
import { sheetIdOf } from './workbookRead';
import { WorkbookHistory } from './workbookHistory';

registerGermanLanguage();
registerFormulaParity();

/**
 * The state of a workbook: the content of its cells, the meta of its sheets, the
 * features of a sheet and the history of the changes made to all of it.
 *
 * The engine builds on this and adds the writes; the workbook adds the reads and the
 * feature delegates, because those are the same whoever writes.
 */
export class WorkbookCore {
  protected hf: HyperFormula;
  protected book = new SheetBook();
  protected locale: FormulaLocale;
  protected history = new WorkbookHistory();
  /** The things a sheet carries besides its cells: the look, the filter, the charts. */
  protected features: SheetFeatures;

  constructor(locale: FormulaLocale = 'en') {
    this.locale = locale;
    this.hf = HyperFormula.buildEmpty({ licenseKey: 'gpl-v3', language: LANGUAGE_PACK[locale], precisionRounding: 14 });
    this.features = new SheetFeatures(this.book, (sheetIndex, mutate, coalesce) =>
      this.inMeta(sheetIndex, mutate, coalesce)
    );
  }

  /**
   * Switches the engine to the language of the interface. The workbook keeps its
   * content, and with it the undo history: the formulas are stored in the canonical
   * spelling, which no language changes.
   */
  public setLocale(locale: FormulaLocale): boolean {
    if (locale === this.locale) return false;
    this.locale = locale;
    this.hf.updateConfig({ language: LANGUAGE_PACK[locale] });
    return true;
  }

  /** The language of the interface, which the files follow when they are written. */
  public getLocale(): FormulaLocale {
    return this.locale;
  }

  public getSheets(): SheetMeta[] {
    return this.book.all();
  }

  public canUndo(): boolean {
    return this.history.canUndo();
  }

  public canRedo(): boolean {
    return this.history.canRedo();
  }

  /** Takes the last change back: the cell that was typed into, the format that was set. */
  public undo(): void {
    this.history.undo(this.hf, this.book);
  }

  /** Puts the last change back the way it was. */
  public redo(): void {
    this.history.redo(this.hf, this.book);
  }

  public batch(changes: () => void): void {
    this.hf.batch(changes);
  }

  public destroy(): void {
    this.hf.destroy();
  }

  /** Runs a change of the cells of a region and keeps it as one step of the history. */
  protected inCells(sheetIndex: number, range: CellRange, mutate: () => void): SheetMeta[] {
    const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
    return this.history.record(
      this.hf,
      this.book,
      { kind: 'cells', sheetIndex, minRow, maxRow, minCol, maxCol },
      () => {
        mutate();
        return this.getSheets();
      }
    );
  }

  /** Runs a change of the meta of a sheet and keeps it as one step of the history. */
  protected inMeta(sheetIndex: number, mutate: () => void, coalesce?: string): SheetMeta[] {
    return this.history.record(
      this.hf,
      this.book,
      { kind: 'meta', sheetIndex },
      () => {
        mutate();
        return this.getSheets();
      },
      coalesce
    );
  }

  /** Runs a change that reaches every sheet of the workbook. */
  protected inWorkbook(mutate: () => void): SheetMeta[] {
    return this.history.record(this.hf, this.book, { kind: 'workbook' }, () => {
      mutate();
      return this.getSheets();
    });
  }

  // The formula engine numbers sheets its own way: after a deletion those numbers no longer follow the tab order.
  protected sheetId(sheetIndex: number): number {
    return sheetIdOf(this.hf, this.book.live(), sheetIndex);
  }

  /** Makes the grid cover a write that ends at the given row and column, or refuses that write. */
  protected fitSheet(sheetIndex: number, sheetId: number, rows: number, cols: number): void {
    const sheet = this.book.at(sheetIndex);
    if (!sheet) return;
    const { height, width } = this.hf.getSheetDimensions(sheetId);
    const problem = sheetSizeProblem(
      `Sheet "${sheet.name}"`,
      Math.max(height, rows),
      Math.max(width, cols)
    );
    if (problem) throw new Error(problem);
    sheet.rows = Math.max(sheet.rows, Math.min(MAX_ROWS, rows + ROW_BUFFER));
    sheet.cols = Math.max(sheet.cols, Math.min(MAX_COLUMNS, cols + COLUMN_BUFFER));
  }
}
