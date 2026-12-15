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
