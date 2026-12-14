import { normalizeRange } from './address';
import { applyRangeBorders, type BorderMode } from './borders';
import { applyChartPatch, copyChart } from './chartFormat';
import { filterOver, sanitizeFilter } from './autofilter';
import { sanitizeConditionalRules } from './conditionalFormat';
import { setHiddenIndices } from './hidden';
import { clampFreeze, freezeModeOf, type FreezeMode, type FreezeState } from './freezePanes';
import { DEFAULT_COL_WIDTH, MAX_COL_WIDTH, MIN_COL_WIDTH } from './gridDefaults';
import { clampRowHeight } from './rowHeights';
import { addMerge, removeMerges } from './merges';
import { copyPivot } from './pivot/pivotDefinition';
import type {
  AutoFilter,
  CellBounds,
  CellRange,
  CellStyle,
  ColumnFilter,
  ColumnFilterCriteria,
  ConditionalFormatRule,
  MergeRect,
  PageSetup,
  SheetMeta,
} from '../types/grid';
import type { ChartPatch, SheetChart } from '../types/chart';

/**
 * The sheets of a workbook and everything that belongs to a sheet rather than to a cell:
 * the styles, the widths, the frozen band, the merged blocks, the auto-filter and the
 * conditional formatting rules.
 *
 * The formula engine keeps the cell contents; this book keeps the rest. Both live in the
 * same workbook, so the engine reads the sheets it writes here.
 */
export class SheetBook {
  private sheets: SheetMeta[] = [];

  public setAll(sheets: SheetMeta[]): void {
    this.sheets = sheets;
  }

  public get length(): number {
    return this.sheets.length;
  }

  public at(index: number): SheetMeta | undefined {
    return this.sheets[index];
  }

  /** The sheets as they stand, without copies: the read helpers only look at them. */
  public live(): SheetMeta[] {
    return this.sheets;
  }

  public names(): string[] {
    return this.sheets.map((sheet) => sheet.name);
  }

  /** The sheets as they are handed out: copies, so no caller can change the book by accident. */
  public all(): SheetMeta[] {
    return this.sheets.map((sheet) => ({
      ...sheet,
      colWidths: { ...sheet.colWidths },
      styles: { ...sheet.styles },
      merges: sheet.merges.map((merge) => ({ ...merge })),
      filter: sheet.filter ? { ...sheet.filter, columns: sheet.filter.columns.map(copyColumn) } : undefined,
      hiddenRows: sheet.hiddenRows ? [...sheet.hiddenRows] : undefined,
      hiddenCols: sheet.hiddenCols ? [...sheet.hiddenCols] : undefined,
      conditionalFormats: sheet.conditionalFormats?.map((rule) => ({ ...rule })),
      charts: sheet.charts?.map(copyChart),
      pageSetup: sheet.pageSetup
        ? { ...sheet.pageSetup, area: sheet.pageSetup.area ? { ...sheet.pageSetup.area } : undefined }
        : undefined,
      pivot: copyPivot(sheet.pivot),
    }));
  }

  public add(meta: SheetMeta): void {
    this.sheets.push(meta);
  }

  public removeAt(index: number): void {
    this.sheets.splice(index, 1);
  }

  public renameAt(index: number, name: string): void {
    const sheet = this.sheets[index];
    if (sheet) sheet.name = name;
  }

  /** Sets how a sheet goes to the paper; an undefined setup returns it to the default page. */
  public setPageSetup(index: number, setup: PageSetup | undefined): void {
    const sheet = this.sheets[index];
    if (!sheet) return;
    sheet.pageSetup = setup
      ? { ...setup, area: setup.area ? { ...setup.area } : undefined }
      : undefined;
  }

  /** Pins the first `rows` rows and `cols` columns; a band wider than the sheet is cut to fit. */
  public setFreeze(index: number, rows: number, cols: number): FreezeState {
    const sheet = this.sheets[index];
    if (!sheet) return { rows: 0, cols: 0 };
    const next = clampFreeze(rows, cols, sheet);
    // A band edge through a merged cell would pin half of it and scroll the other half.
    for (const merge of sheet.merges) {
      if (next.rows > 0 && merge.minRow < next.rows && merge.maxRow >= next.rows) {
        throw new Error('Freezing here would split a merged cell. Unmerge it or freeze at another edge.');
      }
      if (next.cols > 0 && merge.minCol < next.cols && merge.maxCol >= next.cols) {
        throw new Error('Freezing here would split a merged cell. Unmerge it or freeze at another edge.');
      }
    }
    sheet.frozenRows = next.rows;
    sheet.frozenCols = next.cols;
    return next;
  }

  /** What the toolbar offers; anything but a preset is reported as a band set by the selection. */
  public freezeMode(index: number): FreezeMode {
    const sheet = this.sheets[index];
    return sheet ? freezeModeOf(sheet) : 'none';
  }

  public updateStyles(index: number, range: CellRange, patch: Partial<CellStyle>): void {
    const sheet = this.sheets[index];
    if (!sheet) return;
    const { minRow, maxRow, minCol, maxCol } = normalizeRange(range);
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        sheet.styles[`${r}:${c}`] = { ...sheet.styles[`${r}:${c}`], ...patch };
      }
    }
  }

  public setBorders(index: number, range: CellRange, mode: BorderMode): void {
    const sheet = this.sheets[index];
    if (!sheet) return;
    applyRangeBorders(sheet, range, mode);
  }

  public setColumnWidth(index: number, col: number, width: number): void {
    const sheet = this.sheets[index];
    if (!sheet) return;
    // A width that is not a number would leave the column unmeasurable, so it falls back to the default.
    const wanted = Number.isFinite(width) ? Math.round(width) : DEFAULT_COL_WIDTH;
    sheet.colWidths[col] = Math.max(MIN_COL_WIDTH, Math.min(MAX_COL_WIDTH, wanted));
  }

  /** The height the user gave a row by hand; a height past either end stops at it. */
  public setRowHeight(index: number, row: number, height: number): void {
    const sheet = this.sheets[index];
    if (!sheet) return;
    if (!Number.isFinite(height)) return;
    sheet.rowHeights = { ...sheet.rowHeights, [row]: clampRowHeight(height) };
  }

  /** Merges the selection into one block; the covered cells are emptied by the engine. */
  public merge(index: number, range: CellRange): MergeRect | null {
    const sheet = this.sheets[index];
    if (!sheet) return null;
    return addMerge(sheet, range);
  }

  public unmerge(index: number, range: CellRange): void {
    const sheet = this.sheets[index];
    if (!sheet) return;
    removeMerges(sheet, range);
  }

  /** Puts the auto-filter on a range; the first row of the range holds the headers. */
  public setAutoFilter(index: number, range: CellBounds): AutoFilter | undefined {
    const sheet = this.sheets[index];
    if (!sheet) return undefined;
    const filter = filterOver(range);
    if (!filter) return undefined;
    sheet.filter = filter;
    return filter;
  }

  /** Takes the auto-filter off the sheet and lets every row through again. */
  public clearAutoFilter(index: number): void {
    const sheet = this.sheets[index];
    if (!sheet) return;
    sheet.filter = undefined;
  }

  /** The rows this sheet hides by hand, apart from the ones its filter hides. */
  public hiddenRowsOf(index: number): number[] {
    return this.sheets[index]?.hiddenRows ?? [];
  }

  /** The columns this sheet hides by hand. */
  public hiddenColsOf(index: number): number[] {
    return this.sheets[index]?.hiddenCols ?? [];
  }

  /** Hides or shows the given rows by hand; hiding the last visible row is refused. */
  public setHiddenRows(index: number, rows: number[], hidden: boolean): void {
    const sheet = this.sheets[index];
    if (!sheet) return;
    sheet.hiddenRows = setHiddenIndices(sheet.hiddenRows, rows, hidden, sheet.rows, 'row');
  }

  /** Hides or shows the given columns by hand; hiding the last visible column is refused. */
  public setHiddenCols(index: number, cols: number[], hidden: boolean): void {
    const sheet = this.sheets[index];
    if (!sheet) return;
    sheet.hiddenCols = setHiddenIndices(sheet.hiddenCols, cols, hidden, sheet.cols, 'column');
  }

  /**
   * Narrows one column to the values that pass it. An undefined list lets the column
   * through again; a list without values hides every row of the range.
   */
  public setColumnFilterValues(index: number, col: number, values: string[] | undefined): void {
    const sheet = this.sheets[index];
    if (!sheet?.filter) return;
    const columns = sheet.filter.columns.filter((column) => column.col !== col);
    if (values !== undefined) columns.push({ col, values: [...values] });
    sheet.filter.columns = columns.sort((a, b) => a.col - b.col);
  }

  /**
   * Narrows one column by its conditions instead of its list of values - a column holds
   * one or the other, never both, the way Excel narrows a column once. An undefined
   * custom filter lets the column through again.
   */
  public setColumnFilterCriteria(
    index: number,
    col: number,
    criteria: ColumnFilterCriteria | undefined
  ): void {
    const sheet = this.sheets[index];
    if (!sheet?.filter) return;
    const columns = sheet.filter.columns.filter((column) => column.col !== col);
    if (criteria !== undefined) columns.push({ col, values: [], criteria: { ...criteria } });
    sheet.filter.columns = columns.sort((a, b) => a.col - b.col);
  }

  /** The filter of a sheet, or undefined while no filter is set. */
  public filterOf(index: number): AutoFilter | undefined {
    return this.sheets[index]?.filter;
  }

  /** Adds a rule; it holds the highest priority because it is the newest. */
  public addConditionalRule(index: number, rule: ConditionalFormatRule): void {
    const sheet = this.sheets[index];
    if (!sheet) return;
    sheet.conditionalFormats = [rule, ...(sheet.conditionalFormats ?? [])];
  }

  public removeConditionalRule(index: number, id: string): void {
    const sheet = this.sheets[index];
    if (!sheet?.conditionalFormats) return;
    sheet.conditionalFormats = sheet.conditionalFormats.filter((rule) => rule.id !== id);
  }

  /** Rewrites a rule where it stands: the edit keeps the rule's place, so its priority stays. */
  public updateConditionalRule(index: number, rule: ConditionalFormatRule): void {
    const sheet = this.sheets[index];
    if (!sheet?.conditionalFormats) return;
    sheet.conditionalFormats = sheet.conditionalFormats.map((old) =>
      old.id === rule.id ? rule : old
    );
  }

  /** Swaps a rule with its neighbour; at either end of the list nothing moves. */
  public moveConditionalRule(index: number, id: string, direction: 'up' | 'down'): void {
    const sheet = this.sheets[index];
    const rules = sheet?.conditionalFormats;
    if (!rules) return;
    const at = rules.findIndex((rule) => rule.id === id);
    const towards = direction === 'up' ? at - 1 : at + 1;
    if (at < 0 || towards < 0 || towards >= rules.length) return;
    const next = [...rules];
    [next[at], next[towards]] = [next[towards], next[at]];
    sheet.conditionalFormats = next;
  }

  /** The rules of a sheet, in the order they are applied. */
  public conditionalRulesOf(index: number): ConditionalFormatRule[] {
    return this.sheets[index]?.conditionalFormats ?? [];
  }

  /** Adds a chart to a sheet; it reads its series from the range it names. */
  public addChart(index: number, chart: Omit<SheetChart, 'id'>): void {
    const sheet = this.sheets[index];
    if (!sheet) return;
    const charts = sheet.charts ?? [];
    let id = `chart-${Date.now()}-${charts.length}`;
    // A chart added in the moment another went away could share a name with one that
    // stayed, and a change of a chart is addressed by its name.
    while (charts.some((entry) => entry.id === id)) id += '-';
    charts.push({ ...chart, id });
    sheet.charts = charts;
  }

  /** Takes a chart away from the sheet. */
  public removeChart(index: number, id: string): void {
    const sheet = this.sheets[index];
    if (!sheet?.charts) return;
    sheet.charts = sheet.charts.filter((chart) => chart.id !== id);
  }

  /** The charts of a sheet, in the order they were added. */
  public chartsOf(index: number): SheetChart[] {
    return this.sheets[index]?.charts ?? [];
  }

  /** Changes a chart where it stands: its title, its kind or parts of its look. */
  public updateChart(index: number, id: string, patch: ChartPatch): void {
    const sheet = this.sheets[index];
    if (sheet) applyChartPatch(sheet, id, patch);
  }

  /** Cuts a filter and its rules to a sheet that grew or shrank since they were set. */
  public sanitize(index: number): void {
    const sheet = this.sheets[index];
    if (!sheet) return;
    sheet.filter = sanitizeFilter(sheet.filter, sheet);
    sheet.conditionalFormats = sanitizeConditionalRules(sheet.conditionalFormats, sheet);
  }
}

function copyColumn(column: ColumnFilter): ColumnFilter {
  return {
    col: column.col,
    values: [...column.values],
    criteria: column.criteria
      ? { ...column.criteria, conditions: column.criteria.conditions.map((c) => ({ ...c })) }
      : undefined,
  };
}
