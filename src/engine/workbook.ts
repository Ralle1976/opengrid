import { type CellValue } from 'hyperformula';
import type { CellComment } from '../types/comments';
import type { CellHyperlink } from '../types/hyperlinks';
import type { SheetProtection } from '../types/protection';
import type { ValidationRule } from '../types/validation';
import type {
  AutoFilter,
  CellBounds,
  CellRange,
  CellStyle,
  ColumnFilterCriteria,
  ColumnTextSample,
  ConditionalFormatRule,
  PageSetup,
  RawCellValue,
  RowTextSample,
  SheetMeta,
} from '../types/grid';
import type { ChartPatch, SheetChart } from '../types/chart';
import type { FormulaTraceResult, WorkbookAuditSummary } from '../types/formulaAudit';
import { formatEvaluatedValue } from './address';
import { hiddenRowsOf } from './autofilter';
import { type BorderMode } from './borders';
import { auditWorkbookErrors, traceFormulaCell } from './formulaAudit';
import { type FormulaLocale } from './formulaLocale';
import { inspectFormula } from './io/formulaSafety';
import { ValidationGate } from './validationRead';
import { WorkbookCore } from './workbookCore';
import {
  columnExtentOf,
  columnTextSamplesOf,
  contentSizeOf,
  displayInputOf,
  extractSheetMatrixOf,
  extractTextCellsOf,
  literalInputOf,
  rawInputOf,
  rowTextSamplesOf,
} from './workbookRead';

/**
 * The workbook the interface reads and the engine writes: the reads live here, because
 * they are the same whoever writes, and the features of a sheet are the state's own.
 * The state and the plumbing of the history are WorkbookCore's.
 */
export class Workbook extends WorkbookCore {
  /** Holds what a user types up to the rules of validation; the interface asks before it writes. */
  public readonly gate = new ValidationGate({
    sheets: () => this.book.live(),
    display: (sheetIndex, row, col) => this.cellDisplay(sheetIndex, row, col),
    evaluate: (sheetIndex, formula) => this.evaluateFormula(sheetIndex, formula),
    locale: () => this.locale,
  });
  /**
   * What a column shows, row by row, for as far as the sheet holds data. A column that is
   * fitted reads its content from here, so it never walks the empty rest of the grid.
   */
  public columnTextSamples(sheetIndex: number, col: number): ColumnTextSample[] {
    return columnTextSamplesOf(this.hf, this.book.live(), sheetIndex, col, this.locale);
  }

  /** What a row shows, column by column, which a fitted row reads its height from. */
  public rowTextSamples(sheetIndex: number, row: number): RowTextSample[] {
    return rowTextSamplesOf(this.hf, this.book.live(), sheetIndex, row, this.locale);
  }

  /** The bounding box of the cells a sheet holds, which is often smaller than its visible grid. */
  public contentSize(sheetIndex: number): { rows: number; cols: number } {
    return contentSizeOf(this.hf, this.book.live(), sheetIndex);
  }

  /** The cell's content in the canonical spelling, the way the workbook stores it. */
  public getRawInput(sheetIndex: number, row: number, col: number): string {
    return rawInputOf(this.hf, this.book.live(), sheetIndex, row, col);
  }

  /** The cell's content the way a fill or a replacement reads it: a text literal keeps its apostrophe. */
  public getLiteralInput(sheetIndex: number, row: number, col: number): string {
    return literalInputOf(this.hf, this.book.live(), sheetIndex, row, col);
  }

  /** The cell's content as the interface shows it. */
  public getDisplayInput(
    sheetIndex: number,
    row: number,
    col: number,
    locale: FormulaLocale
  ): string {
    return displayInputOf(this.hf, this.book.live(), sheetIndex, row, col, locale);
  }

  public getEvaluatedValue(sheetIndex: number, row: number, col: number): CellValue {
    return this.hf.getCellValue({ sheet: this.sheetId(sheetIndex), row, col });
  }

  public isFormulaCell(sheetIndex: number, row: number, col: number): boolean {
    return this.hf.getCellFormula({ sheet: this.sheetId(sheetIndex), row, col }) !== undefined;
  }

  public isTextLiteralCell(sheetIndex: number, row: number, col: number): boolean {
    const serialized = this.hf.getCellSerialized({ sheet: this.sheetId(sheetIndex), row, col });
    return typeof serialized === 'string' && serialized.startsWith("'");
  }

  /**
   * Evaluates a formula expression in the context of a sheet without mutating cells.
   * Unsafe constructs are blocked (C2) and syntax/runtime errors yield null.
   */
  public evaluateFormula(sheetIndex: number, formula: string): CellValue {
    const trimmed = formula.trim();
    if (!trimmed.startsWith('=') || !inspectFormula(trimmed).safe) return null;
    try {
      const result = this.hf.calculateFormula(trimmed, this.sheetId(sheetIndex));
      if (Array.isArray(result)) return result[0]?.[0] ?? null;
      return result;
    } catch {
      return null;
    }
  }

  /**
   * The cell's text as the grid draws it, with the number format of the cell applied.
   * The filter compares these texts, so the values in its list are the ones on screen.
   */
  public cellDisplay(sheetIndex: number, row: number, col: number): string {
    const sheet = this.book.at(sheetIndex);
    if (!sheet) return '';
    const style = sheet.styles[`${row}:${col}`];
    const { display } = formatEvaluatedValue(
      this.hf.getCellValue({ sheet: this.sheetId(sheetIndex), row, col }),
      style?.numFmt,
      this.locale,
      style?.currencyCode,
      style?.decimals,
      style?.formatCode
    );
    return display;
  }

  /** How far a column's data reaches: the last occupied row, counted from one. */
  public columnExtent(sheetIndex: number, col: number): number {
    return columnExtentOf(this.hf, this.book.live(), sheetIndex, col);
  }

  /** The rows the auto-filter of a sheet hides, read the way the grid shows them. */
  public filterHiddenRows(sheetIndex: number): Set<number> {
    return hiddenRowsOf(this.book.filterOf(sheetIndex), (row, col) =>
      this.cellDisplay(sheetIndex, row, col)
    );
  }

  /** The rows a sheet hides by hand, apart from the ones its filter hides. */
  public hiddenRows(sheetIndex: number): number[] {
    return this.book.hiddenRowsOf(sheetIndex);
  }

  /** The columns a sheet hides by hand. */
  public hiddenCols(sheetIndex: number): number[] {
    return this.book.hiddenColsOf(sheetIndex);
  }

  /** Every row the grid keeps out of sight: the ones the filter hides and the ones hidden by hand. */
  public effectiveHiddenRows(sheetIndex: number): Set<number> {
    const hidden = this.filterHiddenRows(sheetIndex);
    for (const row of this.book.hiddenRowsOf(sheetIndex)) hidden.add(row);
    return hidden;
  }

  /** Hides or shows the given rows by hand; hiding the last visible row is refused. */
  public setRowsHidden(sheetIndex: number, rows: number[], hidden: boolean): SheetMeta[] {
    return this.features.setRowsHidden(sheetIndex, rows, hidden);
  }

  /** Hides or shows the given columns by hand; hiding the last visible column is refused. */
  public setColsHidden(sheetIndex: number, cols: number[], hidden: boolean): SheetMeta[] {
    return this.features.setColsHidden(sheetIndex, cols, hidden);
  }

  /** Pins the first `rows` rows and `cols` columns of a sheet; a band wider than the sheet is cut to fit. */
  public setFreezePanes(sheetIndex: number, rows: number, cols: number): SheetMeta[] {
    return this.features.setFreeze(sheetIndex, rows, cols);
  }

  /** Sets how the sheet goes to the paper: its page, margins, scale and print area. */
  public setPageSetup(sheetIndex: number, setup: PageSetup | undefined): SheetMeta[] {
    return this.features.setPageSetup(sheetIndex, setup);
  }

  public updateRangeStyle(sheetIndex: number, range: CellRange, patch: Partial<CellStyle>): SheetMeta[] {
    return this.features.updateStyles(sheetIndex, range, patch);
  }

  public setRangeBorders(sheetIndex: number, range: CellRange, mode: BorderMode): SheetMeta[] {
    return this.features.setBorders(sheetIndex, range, mode);
  }

  public setColumnWidth(
    sheetIndex: number,
    col: number,
    width: number,
    coalesce?: string
  ): SheetMeta[] {
    return this.features.setColumnWidth(sheetIndex, col, width, coalesce);
  }

  /** The height the user gave a row by hand, as one step of the history. */
  public setRowHeight(
    sheetIndex: number,
    row: number,
    height: number,
    coalesce?: string
  ): SheetMeta[] {
    return this.features.setRowHeight(sheetIndex, row, height, coalesce);
  }

  /** Puts the auto-filter on a range; the first row of the range holds the headers. */
  public setAutoFilter(sheetIndex: number, range: CellBounds): SheetMeta[] {
    return this.features.setAutoFilter(sheetIndex, range);
  }

  /** Takes the auto-filter off the sheet; every row is visible again. */
  public clearAutoFilter(sheetIndex: number): SheetMeta[] {
    return this.features.clearAutoFilter(sheetIndex);
  }

  /** Narrows one column of the filter to the values that pass it. */
  public setColumnFilterValues(sheetIndex: number, col: number, values: string[] | undefined): SheetMeta[] {
    return this.features.setColumnFilterValues(sheetIndex, col, values);
  }

  /** Narrows one column of the filter by its conditions instead of its values. */
  public setColumnFilterCriteria(
    sheetIndex: number,
    col: number,
    criteria: ColumnFilterCriteria | undefined
  ): SheetMeta[] {
    return this.features.setColumnFilterCriteria(sheetIndex, col, criteria);
  }

  /** The auto-filter of a sheet, or undefined while no filter is set. */
  public autoFilterOf(sheetIndex: number): AutoFilter | undefined {
    return this.features.autoFilterOf(sheetIndex);
  }

  /** Adds a conditional formatting rule; the newest rule holds the highest priority. */
  public addConditionalRule(sheetIndex: number, rule: ConditionalFormatRule): SheetMeta[] {
    return this.features.addConditionalRule(sheetIndex, rule);
  }

  public removeConditionalRule(sheetIndex: number, id: string): SheetMeta[] {
    return this.features.removeConditionalRule(sheetIndex, id);
  }

  /** Rewrites a rule where it stands, so the edit does not move its priority. */
  public updateConditionalRule(sheetIndex: number, rule: ConditionalFormatRule): SheetMeta[] {
    return this.features.updateConditionalRule(sheetIndex, rule);
  }

  /** Swaps a rule with its neighbour in the priority order. */
  public moveConditionalRule(sheetIndex: number, id: string, direction: 'up' | 'down'): SheetMeta[] {
    return this.features.moveConditionalRule(sheetIndex, id, direction);
  }

  /** The conditional formatting rules of a sheet, in the order they are applied. */
  public conditionalRulesOf(sheetIndex: number): ConditionalFormatRule[] {
    return this.features.conditionalRulesOf(sheetIndex);
  }

  /** Sets the rules of validation of a sheet; an empty list takes them all off. */
  public setValidations(sheetIndex: number, rules: readonly ValidationRule[]): SheetMeta[] {
    return this.features.setValidations(sheetIndex, rules);
  }

  /** Puts a note on a cell, or takes it off when nothing is given. */
  public setCellComment(sheetIndex: number, row: number, col: number, note?: CellComment): SheetMeta[] {
    return this.features.setComment(sheetIndex, row, col, note);
  }

  /** Puts a link on a cell, or takes it off when nothing is given. */
  public setCellHyperlink(
    sheetIndex: number,
    row: number,
    col: number,
    link?: CellHyperlink
  ): SheetMeta[] {
    return this.features.setHyperlink(sheetIndex, row, col, link);
  }

  /** Locks a sheet against changes to its cells, or takes the lock off. */
  public setSheetProtection(sheetIndex: number, protection?: SheetProtection): SheetMeta[] {
    return this.features.setProtection(sheetIndex, protection);
  }

  /** Adds a chart to a sheet; it reads its series from the range it is given. */
  public addChart(sheetIndex: number, chart: Omit<SheetChart, 'id'>): SheetMeta[] {
    return this.features.addChart(sheetIndex, chart);
  }

  /** Takes a chart away from the sheet. */
  public removeChart(sheetIndex: number, id: string): SheetMeta[] {
    return this.features.removeChart(sheetIndex, id);
  }

  /** The charts of a sheet, in the order they were added. */
  public chartsOf(sheetIndex: number): SheetChart[] {
    return this.features.chartsOf(sheetIndex);
  }

  /** Changes a chart where it stands: its title, its kind or parts of its look. */
  public updateChart(sheetIndex: number, id: string, patch: ChartPatch): SheetMeta[] {
    return this.features.updateChart(sheetIndex, id, patch);
  }

  public extractSheetMatrix(sheetIndex: number, includeFormulas = true): RawCellValue[][] {
    return extractSheetMatrixOf(this.hf, this.book.live(), sheetIndex, includeFormulas);
  }

  public extractTextCells(sheetIndex: number): string[] {
    return extractTextCellsOf(this.hf, this.book.live(), sheetIndex);
  }

  /** Traces precedents and dependents for a cell across all sheets. */
  public traceCell(sheetIndex: number, row: number, col: number, maxDepth = 8): FormulaTraceResult {
    return traceFormulaCell(this.hf, this.book.live(), this.locale, sheetIndex, row, col, maxDepth);
  }

  /** Scans every sheet for formula errors and produces diagnostic entries. */
  public auditWorkbook(): WorkbookAuditSummary {
    return auditWorkbookErrors(this.hf, this.book.live(), this.locale);
  }
}
