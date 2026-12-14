// The seam of the pivot table: the grid builds none of it here. An engine that is registered
// builds one from a range of a sheet. None is registered, and a caller that finds none knows
// the feature is not there, instead of reading an empty table as the answer.

import type { CellBounds } from '../types/grid';
import type { PivotResult, PivotTexts, PivotTotals } from '../types/pivot';

/** How a column of the source is summed up in the table. */
export type PivotAggregation = 'sum' | 'count' | 'average' | 'min' | 'max';

/** A column of the source whose values the table sums up. */
export interface PivotValueField {
  /** A column of the sheet the source stands on, counted from the left edge of the sheet. */
  col: number;
  agg: PivotAggregation;
  /** The name the header row gives this field; absent reads the column letter. */
  name?: string;
}

/** What a pivot table is built from: the columns that label its rows and its columns, and the values they sum up. */
export interface PivotConfig {
  rows: number[];
  columns: number[];
  values: PivotValueField[];
  /** Whether the first row of the source names the fields; absent reads every row as data. */
  hasHeader?: boolean;
  /** Which totals the table carries; absent carries none. */
  totals?: PivotTotals;
  /** The words of the table that are not read from the source; absent are the engine's English. */
  texts?: PivotTexts;
}

/** One value of a built table: the labels that lead to it along the rows and along the columns. */
export interface PivotCell {
  rowLabels: string[];
  columnLabels: string[];
  /** The aggregated value; null where the group holds nothing the aggregation can say a number about. */
  value: number | null;
}

/** A built pivot table: the labels of both of its edges, a block of values per value field, and the values where they meet. */
export interface PivotTable extends PivotResult {
  /** Every value of every block, one cell each, block by block and row by row. */
  cells: PivotCell[];
}

/** Builds pivot tables from a range of the sheet. */
export interface PivotEngine {
  build(sheet: string, source: CellBounds, config: PivotConfig): PivotTable;
}
