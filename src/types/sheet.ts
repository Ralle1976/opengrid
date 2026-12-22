import type { FormulaRisk } from '../engine/io/formulaSafety';
import type { SheetChart } from './chart';
import type { CellComment } from './comments';
import type { AutoFilter } from './filter';
import type { CellStyle, MergeRect, PageSetup, RawCellValue } from './grid';
import type { CellHyperlink } from './hyperlinks';
import type { PivotDefinition } from './pivot';
import type { SheetProtection } from './protection';
import type { ValidationRule } from './validation';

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
  /** The rules that hold a value given to a cell; absent while the sheet has none. */
  validations?: ValidationRule[];
  /** The notes on the cells, keyed "row:col" the way the styles are. */
  comments?: Record<string, CellComment>;
  /** The links on the cells, keyed "row:col". */
  hyperlinks?: Record<string, CellHyperlink>;
  /** The lock of the sheet; absent leaves the sheet open. */
  protection?: SheetProtection;
  /** Sheet visibility; absent means visible. */
  hidden?: 'hidden' | 'veryHidden';
}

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
  /** Cell keys ("row:col") that held explicit text in the source file and must not be coerced to numbers/dates. */
  textCells?: string[];
  /** The page setup read from a file or a saved session; the loader checks its values. */
  pageSetup?: PageSetup;
  /** The pivot definition read from a file or a saved session; the loader checks its values. */
  pivot?: PivotDefinition;
  /** The validation rules read from a file or a saved session; the loader cuts them to the sheet. */
  validations?: ValidationRule[];
  /** The notes read from a file or a saved session, keyed "row:col". */
  comments?: Record<string, CellComment>;
  /** The links read from a file or a saved session, keyed "row:col". */
  hyperlinks?: Record<string, CellHyperlink>;
  /** The lock of the sheet as a file or a saved session carries it. */
  protection?: SheetProtection;
  /** Sheet visibility; absent means visible. */
  hidden?: 'hidden' | 'veryHidden';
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
