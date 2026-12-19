/** Canonical spreadsheet formula error codes recognized by the audit engine. */
export type FormulaErrorCode =
  | '#REF!'
  | '#DIV/0!'
  | '#VALUE!'
  | '#NAME?'
  | '#CYCLE!'
  | '#N/A'
  | '#NUM!'
  | '#NULL!';

/** Visual role of a grid cell under an active formula trace or error overlay. */
export type AuditOverlayRole = 'origin' | 'precedent' | 'dependent' | 'both' | 'error';

/** A single cell referenced as a precedent, dependent, or trace origin. */
export interface AuditNodeRef {
  sheetIndex: number;
  sheetName: string;
  row: number;
  col: number;
  /** Local A1 coordinate on its sheet (e.g. `B2`). */
  address: string;
  /** Sheet-qualified coordinate (e.g. `'Revenue Q1'!B2` or `Sheet1!B2`). */
  qualifiedAddress: string;
  /** Compact display label: qualified when cross-sheet, local otherwise. */
  label: string;
  /** Hop distance from the traced origin (0 for origin, 1+ for neighbors). */
  depth: number;
  /** Formatted display value of the cell. */
  displayValue: string;
  /** Localized formula preview if the cell holds a formula. */
  formula?: string;
  /** Defined name traversed to reach this node, when resolved through a name. */
  viaName?: string;
  isCrossSheet: boolean;
  crossSheet: boolean;
}

/** A contiguous cell range referenced by a traced formula. */
export interface AuditRangeRef {
  sheetIndex: number;
  sheetName: string;
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
  rangeRef: string;
  qualifiedRange: string;
  label: string;
  depth: number;
  viaName?: string;
  isCrossSheet: boolean;
  crossSheet: boolean;
}

/** Complete precedent/dependent audit trace for one origin cell. */
export interface FormulaTraceResult {
  origin: AuditNodeRef;
  canonicalFormula?: string;
  localizedFormula?: string;
  evaluatedDisplay: string;
  errorCode: FormulaErrorCode | null;
  precedents: AuditNodeRef[];
  dependents: AuditNodeRef[];
  precedentRanges: AuditRangeRef[];
  dependentRanges: AuditRangeRef[];
  hasCycle: boolean;
  truncated: boolean;
}

/** Diagnostic entry for a cell evaluating to a formula error. */
export interface FormulaErrorDiagnostic {
  sheetIndex: number;
  sheetName: string;
  row: number;
  col: number;
  address: string;
  qualifiedAddress: string;
  label: string;
  code: FormulaErrorCode;
  formula: string;
  rawMessage?: string;
  reasonKey: string;
  hintKey: string;
}

/** Workbook-wide formula error summary across all live sheets. */
export interface WorkbookAuditSummary {
  errors: FormulaErrorDiagnostic[];
  countsByCode: Partial<Record<FormulaErrorCode, number>>;
  totalErrors: number;
  sheetsWithErrors: number;
}
