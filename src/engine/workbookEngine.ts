import type {
  CellBounds,
  CellRange,
  ParsedDefinedName,
  ParsedSheetData,
  SheetMeta,
} from '../types/grid';
import { normalizeRange } from './address';
import type { ClipboardPayload } from './clipboard';
import type { PasteRequest } from './paste';
import { rangeTouchesMerge } from './merges';
import { assertOpen } from './protection';
import { sourceHoldsCopy } from './move';
import type { FormulaLocale } from './formulaLocale';
import { createSampleLedger } from './sampleLedger';
import {
  sortSheetRange,
  SortProblem,
  type SortKey,
  type SortOptions,
  type SortOrientation,
  type SortSummary,
} from './sort';
import { headerLinesOfRegion } from './sortStructure';
import { forceNames, readNames } from './names';
import { buildWorkbook, type LoadedEngine } from './workbookLoad';
import { Workbook } from './workbook';
import { WorkbookNames } from './workbookNames';
import { EngineSheets, type SheetHost } from './engineSheets';
import { EngineWrites, type WriteHost } from './engineWrites';
import { EngineMoves } from './engineMoves';
import { EngineTools, type ToolHost } from './engineTools';
import { PivotSheets } from './pivot/pivotSheet';
import { pivotEngineOf } from './pivot/createPivotEngine';
import { extensionRegistry } from '../extensions/registry';

/**
 * The engine of the workbook: the writes.
 *
 * Every write is one step of the undo history, so a cell that was typed into, a
 * format that was set, a row that was inserted and a sheet that was added are all
 * steps the user can take back. The writes of the cells live in EngineWrites, the
 * moves of a cut in EngineMoves, the changes of the sheets themselves in
 * EngineSheets, the data tools in EngineTools, the pivots in PivotSheets and the names
 * in WorkbookNames; this class stays their door to the rest of the app and keeps the
 * loading of a workbook and the sorting of a range.
 */
const NOTHING_SORTED: SortSummary = Object.freeze({
  sortedLines: 0,
  movedLines: 0,
  headerLines: 0,
  movedFormulas: 0,
  changedReads: 0,
  footerLines: 0,
});

export class WorkbookEngine extends Workbook {
  private writes: EngineWrites;
  private moves: EngineMoves;
  private sheets: EngineSheets;
  public readonly names: WorkbookNames;
  public readonly pivots: PivotSheets;
  public readonly tools: EngineTools;

  constructor(locale: FormulaLocale = 'en') {
    super(locale);
    const host: WriteHost & SheetHost & ToolHost = {
      book: this.book,
      hf: () => this.hf,
      sheetId: (sheetIndex: number) => this.sheetId(sheetIndex),
      fitSheet: (sheetIndex: number, sheetId: number, rows: number, cols: number) =>
        this.fitSheet(sheetIndex, sheetId, rows, cols),
      hiddenRows: (sheetIndex: number) => this.effectiveHiddenRows(sheetIndex),
      locale: () => this.locale,
      display: (sheetIndex: number, row: number, col: number) => this.cellDisplay(sheetIndex, row, col),
      rawInput: (sheetIndex: number, row: number, col: number) =>
        this.getRawInput(sheetIndex, row, col),
      gate: this.gate,
      extractMatrix: (sheetIndex: number, includeFormulas?: boolean) =>
        this.extractSheetMatrix(sheetIndex, includeFormulas),
      recordCells: (sheetIndex: number, range: CellRange, mutate: () => void) =>
        this.inCells(sheetIndex, range, mutate),
      recordSheet: (sheetIndex: number, mutate: () => void) =>
        this.history.record(this.hf, this.book, { kind: 'sheet', sheetIndex }, () => {
          mutate();
          return this.getSheets();
        }),
      recordWorkbook: (mutate: () => void) => this.inWorkbook(mutate),
    };
    this.names = new WorkbookNames({
      book: this.book,
      hf: () => this.hf,
      locale: () => this.locale,
      record: (scope, mutate) => this.history.record(this.hf, this.book, scope, mutate),
    });
    this.writes = new EngineWrites(host);
    this.moves = new EngineMoves(host);
    this.sheets = new EngineSheets(host);
    this.tools = new EngineTools(host);
    this.pivots = new PivotSheets(host);
    // Register this workbook's pivot reader with the shared pivot engine
    if (!extensionRegistry.pivotEngine) {
      extensionRegistry.pivotEngine = pivotEngineOf((sheetName, bounds) =>
        this.pivots['read'](sheetName, bounds)
      );
    }
  }

  public initEmpty(name = 'Sheet1'): SheetMeta[] {
    return this.loadSheets([{ name, data: [] }]);
  }

  /** Replaces the whole workbook. A sheet that is refused leaves the open workbook as it was. */
  public loadSheets(parsedSheets: ParsedSheetData[]): SheetMeta[] {
    return this.loadWorkbook(parsedSheets).sheets;
  }

  /**
   * Replaces the whole workbook, names and all. A sheet that is refused leaves the open
   * workbook as it was; a name the engine cannot make sense of is left out and told apart, and
   * so is how many cells are kept as text because their formulas reach out of the workbook.
   */
  public loadWorkbook(
    parsedSheets: ParsedSheetData[],
    definedNames: ParsedDefinedName[] = []
  ): Pick<LoadedEngine, 'sheets' | 'refusedNames' | 'keptCells'> {
    const source = parsedSheets.length > 0 ? parsedSheets : [{ name: 'Sheet1', data: [] }];
    const next = buildWorkbook(source, definedNames);
    this.hf.destroy();
    this.hf = next.hf;
    this.book.setAll(next.sheets);
    this.history.clear();
    return { sheets: this.getSheets(), refusedNames: next.refusedNames, keptCells: next.keptCells };
  }

  public loadSampleLedger(): SheetMeta[] {
    return this.loadSheets(createSampleLedger());
  }

  /**
   * The engine re-spells the names it keeps when it changes its language and does not
   * spell them back, so they are read before the change and written after it.
   */
  public override setLocale(locale: FormulaLocale): boolean {
    const names = readNames(this.hf, this.book.live());
    const changed = super.setLocale(locale);
    if (changed) forceNames(this.hf, this.book.live(), names);
    return changed;
  }

  public setCellInput(sheetIndex: number, row: number, col: number, raw: string): SheetMeta[] {
    return this.writes.setCellInput(sheetIndex, row, col, raw);
  }

  public setCells(
    sheetIndex: number,
    updates: { row: number; col: number; raw: string }[]
  ): SheetMeta[] {
    return this.writes.setCells(sheetIndex, updates);
  }

  public clearRange(sheetIndex: number, range: CellRange): void {
    this.writes.clearRange(sheetIndex, range);
  }

  public pasteBlock(sheetIndex: number, startRow: number, startCol: number, tsvText: string): SheetMeta[] {
    return this.writes.pasteBlock(sheetIndex, startRow, startCol, tsvText);
  }

  public copyPayload(sheetIndex: number, range: CellRange): ClipboardPayload {
    return this.writes.copyPayload(sheetIndex, range);
  }

  /**
   * Refuses a cut that would tear a merged block: a selection that cuts into a block
   * without taking all of it, or that leaves one of its rows hidden. A cut of plain
   * cells passes; the refusal names the rule, the way the other refusals do.
   */
  public assertCuttable(sheetIndex: number, range: CellRange): void {
    this.writes.assertCuttable(sheetIndex, range);
  }

  public pastePayload(
    sheetIndex: number,
    target: CellBounds,
    payload: ClipboardPayload,
    request: PasteRequest = { mode: 'all', transpose: false }
  ): SheetMeta[] {
    return this.writes.pastePayload(sheetIndex, target, payload, request);
  }

  /**
   * Moves a copy to the target in one step of the history: the landing is written
   * once, the source of the cut is emptied around it, and the formulas around the
   * move that read a moved cell follow it — all of it one step the user can take back.
   */
  public movePayload(
    sheetIndex: number,
    target: CellBounds,
    payload: ClipboardPayload,
    cutSheetIndex: number,
    cutRange: CellRange,
    request: PasteRequest = { mode: 'all', transpose: false }
  ): SheetMeta[] {
    return this.moves.movePayload(sheetIndex, target, payload, cutSheetIndex, cutRange, request);
  }

  /**
   * Whether the source of a cut still holds the cells that were cut. A cut waits for
   * its paste only while this holds.
   */
  public sourceHoldsCopy(sheetIndex: number, range: CellRange, payload: ClipboardPayload): boolean {
    const sheet = this.book.at(sheetIndex);
    if (!sheet) return false;
    return sourceHoldsCopy(this.hf, sheet, this.sheetId(sheetIndex), range, payload);
  }

  public copyRangeAsTsv(sheetIndex: number, range: CellRange): string {
    return this.writes.copyRangeAsTsv(sheetIndex, range);
  }

  public fillRange(sheetIndex: number, source: CellRange, target: CellRange): SheetMeta[] {
    return this.writes.fillRange(sheetIndex, source, target);
  }

  public mergeRange(sheetIndex: number, range: CellRange): SheetMeta[] {
    return this.writes.mergeRange(sheetIndex, range);
  }

  public unmergeRange(sheetIndex: number, range: CellRange): SheetMeta[] {
    return this.writes.unmergeRange(sheetIndex, range);
  }

  /**
   * Sorts the lines of a range by the evaluated values along them, one sort key after
   * the other: its rows by their columns, or - `options.orientation` - its columns by
   * their rows. The lines at the top, or the left, that read like a title and a row of
   * headers stay in place - `hasHeader` says whether the range has any - and so does a
   * total line after the data. The formulas move with their lines and keep reading the
   * lines of the block, and the look of a line moves with it, so the sorted table keeps
   * both. A part of a filtered table is refused, the way a range with merged cells is,
   * and so is a sort from left to right under a filter.
   */
  public sortRange(
    sheetIndex: number,
    range: CellRange,
    keys: readonly SortKey[],
    hasHeader?: boolean,
    options: SortOptions = {}
  ): SortSummary {
    const sheet = this.book.at(sheetIndex);
    if (!sheet) return NOTHING_SORTED;
    // A sort moves lines cell by cell; it would tear a merged block apart, so Excel refuses too.
    if (rangeTouchesMerge(sheet.merges, normalizeRange(range))) {
      throw new SortProblem(
        'merged',
        'Sorting needs a range without merged cells. Select the rows below the merged block, or open the sort dialog and enter that range.'
      );
    }
    // A sort moves the cells of the range one by one; a locked sheet keeps them where they are.
    assertOpen(sheet, normalizeRange(range));
    let summary: SortSummary = NOTHING_SORTED;
    this.inCells(sheetIndex, range, () => {
      summary = sortSheetRange(this.hf, this.sheetId(sheetIndex), sheet, range, keys, hasHeader, options);
    });
    return summary;
  }

  /**
   * How many lines at the top of a range read like a title and a row of headers: its
   * rows, or - from left to right - the columns at its left that name the rows.
   */
  public sortHeaderLines(sheetIndex: number, range: CellRange, orientation?: SortOrientation): number {
    const sheet = this.book.at(sheetIndex);
    if (!sheet) return 0;
    const across = orientation === 'leftToRight';
    return headerLinesOfRegion(
      this.hf,
      this.sheetId(sheetIndex),
      sheet,
      normalizeRange(range),
      across
    );
  }

  public insertRows(sheetIndex: number, atRow: number, count = 1): SheetMeta[] {
    return this.sheets.insertRows(sheetIndex, atRow, count);
  }

  public deleteRows(sheetIndex: number, atRow: number, count = 1): SheetMeta[] {
    return this.sheets.deleteRows(sheetIndex, atRow, count);
  }

  public insertColumns(sheetIndex: number, atCol: number, count = 1): SheetMeta[] {
    return this.sheets.insertColumns(sheetIndex, atCol, count);
  }

  public deleteColumns(sheetIndex: number, atCol: number, count = 1): SheetMeta[] {
    return this.sheets.deleteColumns(sheetIndex, atCol, count);
  }

  public addSheet(): SheetMeta[] {
    return this.sheets.addSheet();
  }

  public renameSheet(sheetIndex: number, newName: string): SheetMeta[] {
    return this.sheets.renameSheet(sheetIndex, newName);
  }

  public duplicateSheet(sheetIndex: number): SheetMeta[] {
    return this.sheets.duplicateSheet(sheetIndex);
  }

  public moveSheet(sheetIndex: number, targetIndex: number): SheetMeta[] {
    return this.sheets.moveSheet(sheetIndex, targetIndex);
  }

  public deleteSheet(sheetIndex: number): SheetMeta[] {
    return this.sheets.deleteSheet(sheetIndex);
  }
}
