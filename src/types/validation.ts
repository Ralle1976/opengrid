/** What a rule holds a cell to. */
export type ValidationType = 'list' | 'whole' | 'decimal' | 'date' | 'textLength';

/** How a rule compares the cell with its bounds. A list names none. */
export type ValidationOperator =
  | 'between'
  | 'notBetween'
  | 'equal'
  | 'notEqual'
  | 'greaterThan'
  | 'lessThan'
  | 'greaterOrEqual'
  | 'lessOrEqual';

/** What becomes of a value that breaks the rule: it is refused, or it lands with a word. */
export type ValidationErrorStyle = 'stop' | 'warning' | 'info';

/**
 * One rule over a rectangle of cells, its bounds inclusive. It is spelled the way the
 * files carry it: `formula1` holds the list, the lower bound or the only bound as the
 * user typed it, and `formula2` the upper bound of between and notBetween.
 */
export interface ValidationRule {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
  type: ValidationType;
  operator?: ValidationOperator;
  formula1: string;
  formula2?: string;
  /** A file's word that a blank is fine. The grid never refuses a blank either way. */
  allowBlank?: boolean;
  /** A list rule whose arrow is not drawn in the cell. */
  hideDropdown?: boolean;
  /** The word shown while a cell of the rule is selected. */
  promptTitle?: string;
  prompt?: string;
  errorStyle?: ValidationErrorStyle;
  errorTitle?: string;
  error?: string;
}
