import type { FormulaRisk } from '../engine/io/formulaSafety';
import type { SheetChart } from './chart';
import type { PivotDefinition } from './pivot';

export interface CellAddress {
  row: number;
  col: number;
}

export interface CellRange {
  start: CellAddress;
  end: CellAddress;
}

/** A rectangle of cells, its bounds inclusive. */
export interface CellBounds {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
}

export type NumberFormat =
  | 'general'
  | 'currency'
  | 'percent'
  | 'number'
  | 'date'
  | 'datetime'
  | 'time';

export type HorizontalAlign = 'auto' | 'left' | 'center' | 'right';

/** One cell edge's border colour as 6-digit RGB without the leading '#'; present = drawn. */
export interface CellBorders {
  top?: string;
  right?: string;
  bottom?: string;
  left?: string;
}

export interface CellStyle {
  bold?: boolean;
  italic?: boolean;
  align?: HorizontalAlign;
  numFmt?: NumberFormat;
  /** Fixed decimal places for plain number formatting (0 for integer, 2 for fixed decimals). */
  decimals?: 0 | 2;
  /** The ISO 4217 code of the money a currency cell holds; absent means the currency of the interface language. */
  currencyCode?: string;
  /** Text colour as 6-digit RGB without the leading '#'. */
  fontColor?: string;
  /** Cell background as 6-digit RGB without the leading '#'. */
  fillColor?: string;
  wrap?: boolean;
  /** The drawn cell edges; an absent edges object draws only the gridlines. */
  borders?: CellBorders;
}

/** A block of merged cells, bounds inclusive; the cell at minRow/minCol is its anchor. */
export interface MergeRect {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
}

/** How a sheet goes onto the paper; the margins are in millimetres. */
export interface PageSetup {
  orientation: 'portrait' | 'landscape';
  size: 'a4' | 'letter';
  top: number;
  bottom: number;
  left: number;
  right: number;
  /** The size of the print in percent, from 10 to 400; absent when the sheet is fitted to a page instead. */
  scale?: number;
  /** Fits the sheet to the width of a page, or to one page; it wins over the scale. */
  fit?: 'width' | 'page';
  /** The cells that go to the paper; absent means the whole sheet that holds something. */
  area?: CellBounds;
}

/** A name the workbook gives a cell, a range or a formula. The expression is spelled the way
 * the engine spells it (English, commas, absolute, with its sheet); the sheet of a local name is
 * told by its id, and a name without one belongs to the whole workbook.
 */
export interface DefinedName {
  name: string;
  expression: string;
  sheetId?: string;
  comment?: string;
}

/** A name as a file or a saved session carries it: the sheet of a local name is its place in the list. */
export interface ParsedDefinedName {
  name: string;
  expression: string;
  sheetIndex?: number;
  comment?: string;
}

/**
 * A name a file defines in a way the reader cannot take over as it stands: a reference
 * into another file, a column of a table. The names' seam is asked for it before it is
 * dropped.
 */
export interface ForeignDefinedName {
  name: string;
  /** The definition the way the file spells it. */
  definition: string;
  /** The place of the sheet a local name belongs to. */
  sheetIndex?: number;
  comment?: string;
}

/** A cell whose formula would make another program act. The grid keeps what it says as text. */
export interface UnsafeCell {
  row: number;
  col: number;
  risk: FormulaRisk;
}

/** A name whose expression would make another program act. The grid does not take it over. */
export interface UnsafeName {
  name: string;
  risk: FormulaRisk;
}

/** A workbook the way a file hands it over, before the engine takes it. */
export interface ParsedWorkbook {
  sheets: ParsedSheetData[];
  /** The defined names in the spelling the engine reads; absent when the file has none. */
  definedNames?: ParsedDefinedName[];
  /** The names the reader could not take over; absent when there are none. */
  foreignNames?: ForeignDefinedName[];
  /** The names that would make another program act; absent when there are none. */
  unsafeNames?: UnsafeName[];
}

/** The comparisons a filter column can hold: the order of numbers and texts, and a word
 * in front of, behind or inside the cell's text.
 */
export type FilterCriteriaOperator =
  | 'greaterThan'
  | 'greaterOrEqual'
  | 'lessThan'
  | 'lessOrEqual'
  | 'equal'
  | 'notEqual'
  | 'beginsWith'
  | 'endsWith'
  | 'contains';

/** One condition of a custom filter: the comparison and the value it compares against. */
export interface FilterCriterion {
  op: FilterCriteriaOperator;
  value: string;
}

/** The custom filter of a column: up to two conditions and how they hold together. */
export interface ColumnFilterCriteria {
  /** A single condition ignores this; two conditions follow it. */
  join: 'and' | 'or';
  conditions: FilterCriterion[];
}

/** One column's filter: the values that pass it. An empty list hides every row. */
export interface ColumnFilter {
  col: number;
  /** The values that survive the filter, spelled the way the grid shows them. */
  values: string[];
  /** When set, the column is narrowed by these conditions instead of the list of values. */
  criteria?: ColumnFilterCriteria;
}

/** The auto-filter of a sheet: the range it covers and the columns that narrow it. */
export interface AutoFilter {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
  /** The narrowed columns; a column without an entry lets every row through. */
  columns: ColumnFilter[];
}

export type ConditionalFormatKind =
  | 'cellValue'
  | 'textContains'
  | 'textStartsWith'
  | 'textEndsWith'
  | 'duplicateValues'
  | 'uniqueValues'
  | 'colorScale'
  | 'dataBar';

export type ConditionalFormatOperator =
  | 'greaterThan'
  | 'lessThan'
  | 'greaterOrEqual'
  | 'lessOrEqual'
  | 'equal'
  | 'notEqual'
  | 'between';

/** One rule: a condition over a range and the look a matching cell wears. */
export interface ConditionalFormatRule {
  id: string;
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
  kind: ConditionalFormatKind;
  operator: ConditionalFormatOperator;
  /** The value the cell is compared with, as the user typed it. */
  value: string;
  /** The upper bound when operator is 'between'. */
  value2?: string;
  /** Text colour as 6-digit RGB without the leading '#'. */
  fontColor?: string;
  /** Cell background as 6-digit RGB without the leading '#'. */
  fillColor?: string;
  bold?: boolean;
  /** Minimum-value fill colour for a 2-colour scale (6-digit RGB). */
  minColor?: string;
  /** Maximum-value fill colour for a 2-colour scale (6-digit RGB). */
  maxColor?: string;
  /** Fill colour for an inline data bar (6-digit RGB). */
  barColor?: string;
}

export interface SheetMeta {
  id: string;
  name: string;
  rows: number;
  cols: number;
  colWidths: Record<number, number>;
  /** The heights the user gave rows by hand; a row that is not named keeps the default height. */
  rowHeights?: Record<number, number>;
  styles: Record<string, CellStyle>;
  /** How many rows and columns stay pinned at the top and left while the sheet scrolls. */
  frozenRows: number;
  frozenCols: number;
  /** The merged blocks of this sheet; a cell outside an anchor is covered by its block. */
  merges: MergeRect[];
  /** The auto-filter of this sheet; absent while no filter is set. */
  filter?: AutoFilter;
  /** The rows hidden by hand, sorted; the filter's hidden rows are not part of this. */
  hiddenRows?: number[];
  /** The columns hidden by hand, sorted. */
  hiddenCols?: number[];
  /** The conditional formatting rules of this sheet, in the order they are applied. */
  conditionalFormats?: ConditionalFormatRule[];
  /** The charts of this sheet; they read their data from the sheet and travel with it. */
  charts?: SheetChart[];
  /** How this sheet goes onto the paper; absent leaves the print to the browser's defaults. */
  pageSetup?: PageSetup;
  /** The pivot this sheet is the target of; the cells are plain values, this says where they come from. */
  pivot?: PivotDefinition;
}

export interface SelectionStats {
  count: number;
  numericCount: number;
  sum: number;
  avg: number;
  min: number;
  max: number;
}

export interface SelectionSeriesPoint {
  label: string;
  value: number;
  address: string;
}

export type RawCellValue = string | number | boolean | null;

export interface ParsedSheetData {
  name: string;
  data: RawCellValue[][];
  styles?: Record<string, CellStyle>;
  colWidths?: Record<number, number>;
  /** The heights of rows the user set by hand, read from a file or a saved session. */
  rowHeights?: Record<number, number>;
  frozenRows?: number;
  frozenCols?: number;
  /** Merged blocks read from a file or a saved session; the loader validates them. */
  merges?: MergeRect[];
  /** The auto-filter read from a file or a saved session. */
  filter?: AutoFilter;
  /** The rows hidden by hand, read from a file or a saved session. */
  hiddenRows?: number[];
  /** The columns hidden by hand, read from a file or a saved session. */
  hiddenCols?: number[];
  /** The conditional formatting rules read from a file or a saved session. */
  conditionalFormats?: ConditionalFormatRule[];
  /** The charts read from a file or a saved session. */
  charts?: SheetChart[];
  /** The cells whose formula the reader kept as text; absent when there are none. */
  unsafeCells?: UnsafeCell[];
  /** The page setup read from a file or a saved session; the loader checks its values. */
  pageSetup?: PageSetup;
  /** The pivot definition read from a file or a saved session; the loader checks its values. */
  pivot?: PivotDefinition;
}

/** One cell's rendered text, with the font the grid draws it in. */
export interface ColumnTextSample {
  text: string;
  numeric: boolean;
}

/**
 * One cell of a row's rendered text, for the height a fitted row needs: the text, the
 * look it is drawn in, and how much room its column leaves it.
 */
export interface RowTextSample {
  text: string;
  numeric: boolean;
  /** Whether the cell wraps its text, so a fitted row has to count its lines. */
  wrap: boolean;
  /** The width the cell's column has, in pixels. */
  columnWidth: number;
}
