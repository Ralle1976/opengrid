import type { BorderMode } from './borders';
import type { SheetBook } from './sheetBook';
import type {
  AutoFilter,
  CellBounds,
  CellRange,
  CellStyle,
  ColumnFilterCriteria,
  ConditionalFormatRule,
  PageSetup,
  SheetMeta,
} from '../types/grid';
import type { ChartPatch, SheetChart } from '../types/chart';

/**
 * The things a sheet carries besides its cells: the look of the cells, the widths of
 * the columns, the frozen band, the merged blocks, the auto-filter, the conditional
 * formatting rules and the charts.
 *
 * Every change of them is one step of the undo history, so the editor runs them
 * through the `record` callback the engine hands it.
 */
export class SheetFeatures {
  constructor(
    private book: SheetBook,
    /** Runs a change of the sheet's meta and keeps it as one step of the history. */
    private record: (sheetIndex: number, mutate: () => void, coalesce?: string) => SheetMeta[]
  ) {}

  /** Pins the first `rows` rows and `cols` columns of a sheet. */
  public setFreeze(sheetIndex: number, rows: number, cols: number): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.setFreeze(sheetIndex, rows, cols);
    });
  }

  /** Sets how the sheet goes to the paper: its page, margins, scale and print area. */
  public setPageSetup(sheetIndex: number, setup: PageSetup | undefined): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.setPageSetup(sheetIndex, setup);
    });
  }

  public updateStyles(sheetIndex: number, range: CellRange, patch: Partial<CellStyle>): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.updateStyles(sheetIndex, range, patch);
    });
  }

  public setBorders(sheetIndex: number, range: CellRange, mode: BorderMode): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.setBorders(sheetIndex, range, mode);
    });
  }

  public setColumnWidth(
    sheetIndex: number,
    col: number,
    width: number,
    coalesce?: string
  ): SheetMeta[] {
    return this.record(
      sheetIndex,
      () => {
        this.book.setColumnWidth(sheetIndex, col, width);
      },
      coalesce
    );
  }

  /** The height the user gave a row by hand; a drag over the row head carries one gesture. */
  public setRowHeight(
    sheetIndex: number,
    row: number,
    height: number,
    coalesce?: string
  ): SheetMeta[] {
    return this.record(
      sheetIndex,
      () => {
        this.book.setRowHeight(sheetIndex, row, height);
      },
      coalesce
    );
  }

  /** Puts the auto-filter on a range; the first row of the range holds the headers. */
  public setAutoFilter(sheetIndex: number, range: CellBounds): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.setAutoFilter(sheetIndex, range);
    });
  }

  /** Takes the auto-filter off the sheet; every row is visible again. */
  public clearAutoFilter(sheetIndex: number): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.clearAutoFilter(sheetIndex);
    });
  }

  /** Hides or shows the given rows by hand; hiding the last visible row is refused. */
  public setRowsHidden(sheetIndex: number, rows: number[], hidden: boolean): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.setHiddenRows(sheetIndex, rows, hidden);
    });
  }

  /** Hides or shows the given columns by hand; hiding the last visible column is refused. */
  public setColsHidden(sheetIndex: number, cols: number[], hidden: boolean): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.setHiddenCols(sheetIndex, cols, hidden);
    });
  }

  /** Narrows one column of the filter to the values that pass it. */
  public setColumnFilterValues(
    sheetIndex: number,
    col: number,
    values: string[] | undefined
  ): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.setColumnFilterValues(sheetIndex, col, values);
    });
  }

  /** Narrows one column of the filter by its conditions instead of its values. */
  public setColumnFilterCriteria(
    sheetIndex: number,
    col: number,
    criteria: ColumnFilterCriteria | undefined
  ): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.setColumnFilterCriteria(sheetIndex, col, criteria);
    });
  }

  /** The auto-filter of a sheet, or undefined while no filter is set. */
  public autoFilterOf(sheetIndex: number): AutoFilter | undefined {
    return this.book.filterOf(sheetIndex);
  }

  /** Adds a conditional formatting rule; the newest rule holds the highest priority. */
  public addConditionalRule(sheetIndex: number, rule: ConditionalFormatRule): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.addConditionalRule(sheetIndex, rule);
    });
  }

  public removeConditionalRule(sheetIndex: number, id: string): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.removeConditionalRule(sheetIndex, id);
    });
  }

  /** Rewrites a rule where it stands, so the edit does not move its priority. */
  public updateConditionalRule(sheetIndex: number, rule: ConditionalFormatRule): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.updateConditionalRule(sheetIndex, rule);
    });
  }

  /** Swaps a rule with its neighbour in the priority order. */
  public moveConditionalRule(sheetIndex: number, id: string, direction: 'up' | 'down'): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.moveConditionalRule(sheetIndex, id, direction);
    });
  }

  /** The conditional formatting rules of a sheet, in the order they are applied. */
  public conditionalRulesOf(sheetIndex: number): ConditionalFormatRule[] {
    return this.book.conditionalRulesOf(sheetIndex);
  }

  /** Adds a chart to a sheet; it reads its series from the range it is given. */
  public addChart(sheetIndex: number, chart: Omit<SheetChart, 'id'>): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.addChart(sheetIndex, chart);
    });
  }

  /** Takes a chart away from the sheet. */
  public removeChart(sheetIndex: number, id: string): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.removeChart(sheetIndex, id);
    });
  }

  /** The charts of a sheet, in the order they were added. */
  public chartsOf(sheetIndex: number): SheetChart[] {
    return this.book.chartsOf(sheetIndex);
  }

  /** Changes a chart where it stands; the edit is one step of the history. */
  public updateChart(sheetIndex: number, id: string, patch: ChartPatch): SheetMeta[] {
    return this.record(sheetIndex, () => {
      this.book.updateChart(sheetIndex, id, patch);
    });
  }
}
