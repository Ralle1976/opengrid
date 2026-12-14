import { compareNumbers, isNumberText } from './conditionalFormat';
import type { ColumnFilterCriteria, FilterCriteriaOperator, FilterCriterion } from '../types/grid';

/**
 * The custom filter of one column: how a condition reads a cell's text and how a
 * custom filter that came from a file or a saved session is cut to what the grid
 * can hold.
 */

/** The comparisons a filter column can hold. */
const CRITERIA_OPS: readonly FilterCriteriaOperator[] = [
  'greaterThan',
  'greaterOrEqual',
  'lessThan',
  'lessOrEqual',
  'equal',
  'notEqual',
  'beginsWith',
  'endsWith',
  'contains',
];

/**
 * Whether one condition of a custom filter holds for the cell's text. Numbers compare
 * as numbers and everything else as text — the same reading the conditional formatting
 * uses. "Begins with", "ends with" and "contains" look in the cell's text, ignoring
 * case, the way a spreadsheet does.
 */
export function criteriaMatches(text: string, criterion: FilterCriterion): boolean {
  const wanted = criterion.value.trim();
  const cell = text.trim();
  const blank = cell === '';
  if (criterion.op === 'beginsWith') {
    return wanted !== '' && cell.toLowerCase().startsWith(wanted.toLowerCase());
  }
  if (criterion.op === 'endsWith') {
    return wanted !== '' && cell.toLowerCase().endsWith(wanted.toLowerCase());
  }
  if (criterion.op === 'contains') {
    return wanted !== '' && cell.toLowerCase().includes(wanted.toLowerCase());
  }
  if (isNumberText(wanted)) {
    // A blank counts as nothing, and a text never matches the order of a number.
    if (blank) return compareNumbers(0, Number(wanted), criterion.op);
    if (!isNumberText(cell)) return criterion.op === 'notEqual';
    return compareNumbers(Number(cell), Number(wanted), criterion.op);
  }
  if (criterion.op === 'equal') return cell === wanted;
  if (criterion.op === 'notEqual') return cell !== wanted;
  // A text has no place in the order of a number.
  if (!wanted || blank) return false;
  const left = cell.toLowerCase();
  const right = wanted.toLowerCase();
  if (criterion.op === 'greaterThan') return left > right;
  if (criterion.op === 'lessThan') return left < right;
  if (criterion.op === 'lessOrEqual') return left <= right;
  if (criterion.op === 'greaterOrEqual') return left >= right;
  return false;
}

/**
 * Whether a column's conditions hold together for the cell: both when the filter
 * joins them with "and", either when it joins them with "or". A single condition
 * ignores the join.
 */
export function criteriaPasses(cell: string, criteria: ColumnFilterCriteria): boolean {
  const holds = criteria.conditions.map((criterion) => criteriaMatches(cell, criterion));
  return criteria.join === 'or' ? holds.some(Boolean) : holds.every(Boolean);
}

/** A custom filter that came from a file or a saved session: at most two conditions,
 * each with a comparison the grid holds and a value that is a text.
 */
export function sanitizeCriteria(
  criteria: ColumnFilterCriteria | undefined
): ColumnFilterCriteria | undefined {
  if (!criteria || !Array.isArray(criteria.conditions)) return undefined;
  const conditions = criteria.conditions
    .slice(0, 2)
    .filter(
      (criterion) =>
        criterion && CRITERIA_OPS.includes(criterion.op) && typeof criterion.value === 'string'
    )
    .map((criterion) => ({ op: criterion.op, value: criterion.value }));
  if (conditions.length === 0) return undefined;
  return { join: criteria.join === 'or' ? 'or' : 'and', conditions };
}
