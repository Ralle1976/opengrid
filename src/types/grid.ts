// The types of a whole sheet and of a filter live in their own files and are handed out from
// here, so every reader keeps one door.
export * from './filter';
export * from './sheet';
export * from './comments';
export * from './hyperlinks';
export * from './protection';
export * from './validation';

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
  | 'time'
  /** A number in two parts: digits, and behind the letter E the power of ten. */
  | 'scientific'
  /** Money the way a ledger lines it up: the coin at the left edge and the minus in brackets. */
  | 'accounting';

export type HorizontalAlign = 'auto' | 'left' | 'center' | 'right';

/** Where the text of a cell stands between its top and its bottom edge. */
export type VerticalAlign = 'top' | 'middle' | 'bottom';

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
  /** Exact Excel number format code from an imported file, kept for display and export. */
  formatCode?: string;
  /** Fixed decimal places for plain number formatting (0 for integer, 2 for fixed decimals). */
  decimals?: 0 | 2;
  /** The ISO 4217 code of the money a currency cell holds; absent means the currency of the interface language. */
  currencyCode?: string;
  /** Text colour as 6-digit RGB without the leading '#'. */
  fontColor?: string;
  /** Cell background as 6-digit RGB without the leading '#'. */
  fillColor?: string;
  /** A line under the text. */
  underline?: boolean;
  /** A line through the text. */
  strike?: boolean;
  /** Where the text stands from the top to the bottom of the cell; absent reads like the bottom. */
  valign?: VerticalAlign;
  wrap?: boolean;
  /**
   * Whether a protected sheet lets a value into the cell. Absent locks it, the way a
   * spreadsheet locks every cell until its lock is taken off.
   */
  locked?: boolean;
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
