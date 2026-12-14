import type { PivotAggregation, PivotValueField } from '../extensions/pivot';
import type { CellBounds } from './grid';

/** How generated pivot numeric value cells and totals are formatted. */
export type PivotValueFormat =
  | 'auto'
  | 'integer'
  | 'decimal2'
  | 'currencyEur'
  | 'currencyUsd'
  | 'percent';

/**
 * Where a pivot reads and what it makes of the source. Stored on the sheet it writes into.
 * The columns it names are columns of the source's sheet, counted from the left edge of the
 * sheet, so that a column keeps its meaning wherever the source range starts.
 */
export interface PivotDefinition {
  version: 1;
  source: {
    /**
     * The sheet the data stands on, by NAME. Not by id: `SheetMeta.id` is stamped anew on
     * every load, so an id in a file would point at nothing after the round trip. The name
     * is the only identity a file carries.
     */
    sheetName: string;
    /** The whole range the pivot reads, header row included when `hasHeader`. */
    bounds: CellBounds;
    /** Whether the first row of `bounds` names the fields. */
    hasHeader: boolean;
  };
  /** Source columns that label the rows, in nesting order (outermost first). */
  rows: number[];
  /** Source columns that label the columns; at most one in version 1. */
  columns: number[];
  values: PivotValueField[];
  totals: PivotTotals;
  /** Number/currency/percent display format applied to value cells and totals (absent = 'auto'). */
  valueFormat?: PivotValueFormat;
  /**
   * The names the header row gave the used fields when the pivot was made, in the order
   * `rows`, then `columns`, then `values`. A refresh refuses a source whose header no longer
   * reads this way instead of silently reading another column under an old name. Absent
   * while the source has no header row.
   */
  fieldNames?: string[];
}

/** Which totals the table carries. */
export interface PivotTotals {
  /** A row under the table that totals each column. */
  rows: boolean;
  /** A column right of each value block that totals each row. */
  columns: boolean;
}

/** A built pivot, before it is laid out as cells. */
export interface PivotResult {
  /** One tuple of labels per row of the table, nested in the order of the row fields. */
  rowLabels: string[][];
  /** One tuple of labels per column of a value block; a single empty tuple without a column field. */
  columnLabels: string[][];
  /** Value blocks in the order of `definition.values`. */
  blocks: { header: string; cells: (number | null)[][] }[];
  /** For each value block, the total of each row label over its columns: the totals column. */
  rowTotals?: (number | null)[][];
  /** For each value block, the total of each column label over its rows: the totals row. */
  columnTotals?: (number | null)[][];
  /** For each value block, the total over the whole source. */
  grandTotal?: (number | null)[];
}

export type PivotRefusalCode =
  | 'empty-source'
  | 'header-unnamed'
  | 'no-fields'
  | 'no-value'
  | 'two-columns'
  | 'field-outside'
  | 'too-large'
  | 'source-missing'
  | 'header-changed'
  | 'target-name'
  | 'target-taken'
  | 'workbook-full';

/**
 * Why a pivot is not built. The sentence is the engine's own English; the interface that
 * shows it in its language goes by the code.
 */
export interface PivotRefusal {
  code: PivotRefusalCode;
  message: string;
}

/**
 * The words of a pivot table that are not read from the source. The engine's own are English;
 * the interface hands over the words of its language, as it does for a currency.
 */
export interface PivotTexts {
  /** The heading of a value block: the aggregation and the field it reads. */
  aggregateOf(aggregation: PivotAggregation, field: string): string;
  /** The label of a group whose cell holds nothing. */
  empty: string;
  /** The caption of the totals row and of the totals column. */
  total: string;
}
