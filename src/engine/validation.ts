// What a validation rule holds a cell to, and which rule of a sheet holds a cell. The
// word the grid shows with a refused value is composed where the grid shows it; this
// file says only whether a value passes.

import type { CellRange, RawCellValue } from '../types/grid';
import type { ValidationOperator, ValidationRule, ValidationType } from '../types/validation';
import { parseRangeText } from './address';
import { parseDateInput } from './dateFormat';
import type { FormulaLocale } from './formulaLocale';
import { inspectFormula, type FormulaTravel } from './io/formulaSafety';
import { shiftConditionalRules } from './conditionalFormatRules';
import { rewriteSheetReferences } from './sheetNames';

const TYPES: readonly ValidationType[] = ['list', 'whole', 'decimal', 'date', 'textLength'];
const OPERATORS: readonly ValidationOperator[] = [
  'between',
  'notBetween',
  'equal',
  'notEqual',
  'greaterThan',
  'lessThan',
  'greaterOrEqual',
  'lessOrEqual',
];

/** Where a list rule reads its entries: a range of cells, on its own sheet or a named one. */
export interface ListSource {
  sheet?: string;
  range: CellRange;
}

/**
 * How the grid reads what a rule refers to. A range of cells is beyond a rule that only
 * spells it, so the grid hands in a reader that looks into the workbook.
 */
export interface RuleReader {
  /** The entries of a list that comes from a range of cells, the way the grid shows them. */
  entriesOf(source: ListSource): string[];
  /** The number a bound stands for, a date as the days it counts; `null` when the text is no number. */
  boundOf(text: string, type: ValidationType): number | null;
}

// A list that names a range: `Sheet1!$A$2:$A$10`, `'My Sheet'!A2:A10`, or `$A$2:$A$10` for
// the rule's own sheet. A quote inside a quoted name is written twice.
const NAMED_RANGE = /^(?:'((?:[^']|'')+)'|([^'!]*))!(.+)$/;
const NUMBER_TEXT = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const QUOTED_LIST_LITERAL = /^"(?:[^"]|"")*"(?:\s*,\s*"(?:[^"]|"")*")*$/;

/** Whether a validation rule's formula bounds or list source pass the C2 formula safety guard. */
export function isSafeValidationRule(
  rule: Pick<ValidationRule, 'type' | 'formula1' | 'formula2'>,
  travel?: FormulaTravel
): boolean {
  const first = rule.formula1.trim();
  if (!first) return false;
  if (rule.type === 'list') {
    if (first.startsWith('=')) return inspectFormula(first, travel).safe;
    if (QUOTED_LIST_LITERAL.test(first)) return true;
    const probe: ValidationRule = {
      minRow: 0,
      maxRow: 0,
      minCol: 0,
      maxCol: 0,
      type: 'list',
      formula1: first,
    };
    return listSource(probe) !== null ? inspectFormula(first, travel).safe : true;
  }
  if (!inspectFormula(first, travel).safe) return false;
  if (rule.formula2 !== undefined && rule.formula2.trim() !== '') {
    if (!inspectFormula(rule.formula2.trim(), travel).safe) return false;
  }
  return true;
}

function boundNumber(text: string, type: ValidationType, locale: FormulaLocale): number | null {
  const trimmed = text.trim();
  if (type === 'date') return parseDateInput(trimmed, locale);
  if (!NUMBER_TEXT.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/** The reader that knows only what the rule spells: a bound that is typed out. A range is beyond it. */
export function literalReader(locale: FormulaLocale): RuleReader {
  return {
    entriesOf: () => [],
    boundOf: (text, type) => boundNumber(text, type, locale),
  };
}

/** The rule that holds a cell; the first of the sheet's list when more than one does. */
export function ruleOn(
  rules: readonly ValidationRule[] | undefined,
  row: number,
  col: number
): ValidationRule | undefined {
  return rules?.find(
    (rule) => row >= rule.minRow && row <= rule.maxRow && col >= rule.minCol && col <= rule.maxCol
  );
}

/** The range a list rule names, or `null` when the list is typed out or is a formula. */
export function listSource(rule: ValidationRule): ListSource | null {
  const text = rule.formula1.trim().replace(/^=/, '');
  if (!text) return null;
  const named = NAMED_RANGE.exec(text);
  if (named) {
    const range = parseRangeText(named[3]);
    if (!range) return null;
    if (named[1] !== undefined) return { sheet: named[1].replace(/''/g, "'"), range };
    return named[2] ? { sheet: named[2], range } : { range };
  }
  const range = parseRangeText(text);
  return range ? { range } : null;
}

/**
 * The entries of a typed list, cut at the commas; one the way Excel writes it - every entry in
 * quotes - keeps the commas inside an entry. A list that is a formula reads as nothing.
 */
export function listEntries(rule: ValidationRule): string[] {
  const text = rule.formula1.trim();
  if (text.startsWith('=') && !listSource(rule)) return [];
  if (QUOTED_LIST_LITERAL.test(text)) {
    return [...text.matchAll(/"((?:[^"]|"")*)"/g)].map((entry) => entry[1].replace(/""/g, '"'));
  }
  return text
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');
}

/** The entries a list rule shows, from its range when it names one and from its text otherwise. */
export function listValues(rule: ValidationRule, reader: RuleReader): string[] {
  const source = listSource(rule);
  return source ? reader.entriesOf(source) : listEntries(rule);
}

/**
 * The cell as the number a rule compares, or `null` when the cell is nothing the rule
 * counts. A date cell holds its count of days; a date the user typed is read as one.
 */
function measure(
  type: ValidationType,
  value: RawCellValue,
  reader: RuleReader
): number | null {
  if (type === 'textLength') return String(value).length;
  if (type === 'whole') return typeof value === 'number' && Number.isInteger(value) ? value : null;
  if (typeof value === 'number') return value;
  if (type === 'date' && typeof value === 'string') return reader.boundOf(value, 'date');
  return null;
}

/** Whether a number stands the comparison. A bound that is no number limits nothing on its side. */
function compare(
  cell: number,
  low: number | null,
  high: number | null,
  operator: ValidationOperator
): boolean {
  // Numbers that differ only in the last bits are the same number, the way a spreadsheet counts.
  const near = (other: number) =>
    Math.abs(cell - other) <= 1e-9 * Math.max(1, Math.abs(cell), Math.abs(other));
  const atLeast = (bound: number | null) => bound === null || cell >= bound || near(bound);
  const atMost = (bound: number | null) => bound === null || cell <= bound || near(bound);
  switch (operator) {
    case 'between':
      return atLeast(low) && atMost(high);
    case 'notBetween':
      return low === null || high === null ? true : !(atLeast(low) && atMost(high));
    case 'equal':
      return low === null || near(low);
    case 'notEqual':
      return low === null || !near(low);
    case 'greaterThan':
      return low === null || !atMost(low);
    case 'lessThan':
      return low === null || !atLeast(low);
    case 'greaterOrEqual':
      return atLeast(low);
    case 'lessOrEqual':
      return atMost(low);
  }
}

/**
 * Whether a value passes a rule. `text` is the cell the way the grid shows it, which a
 * list matches. A blank and a formula are never held: the grid checks what a cell is
 * given by hand, not what a formula makes of it.
 */
export function ruleHolds(
  rule: ValidationRule,
  value: RawCellValue,
  text: string,
  reader: RuleReader
): boolean {
  if (value === null || value === undefined || value === '') return true;
  if (typeof value === 'string' && value.startsWith('=')) return true;
  if (rule.type === 'list') {
    const entries = listValues(rule, reader)
      .map((entry) => entry.trim().toLowerCase())
      .filter((entry) => entry !== '');
    if (entries.length === 0) return true;
    const shown = [text, String(value)].map((part) => part.trim().toLowerCase());
    return entries.some((entry) => shown.includes(entry));
  }
  const cell = measure(rule.type, value, reader);
  if (cell === null) return false;
  const low = reader.boundOf(rule.formula1, rule.type);
  const twoSided = rule.operator === 'between' || rule.operator === 'notBetween';
  const high = twoSided ? reader.boundOf(rule.formula2 ?? '', rule.type) : null;
  return compare(cell, low, high, rule.operator ?? 'between');
}

/** The verdict over a cell: it passes, or the rule that refused it is named. */
export type ValidationVerdict = { ok: true } | { ok: false; rule: ValidationRule };

/** Thrown when a write tries to put a value into a cell that breaks a "stop" rule. */
export class ValidationRejectedError extends Error {
  constructor(public readonly rule: ValidationRule) {
    super(
      rule.error ||
        'This value does not match the data validation restrictions defined for this cell.'
    );
    this.name = 'ValidationRejectedError';
  }
}

/** Whether the cell may take the value, judged by the rule of the sheet that holds it. */
export function checkCell(
  rules: readonly ValidationRule[] | undefined,
  row: number,
  col: number,
  value: RawCellValue,
  text: string,
  reader: RuleReader
): ValidationVerdict {
  const rule = ruleOn(rules, row, col);
  if (!rule || ruleHolds(rule, value, text, reader)) return { ok: true };
  return { ok: false, rule };
}

/**
 * The rules that came from a file or a saved session: their rectangles are cut to the
 * sheet, and a rule without a condition the grid can read is left out.
 */
export function sanitizeRules(
  rules: readonly ValidationRule[] | undefined,
  sheet: { rows: number; cols: number }
): ValidationRule[] {
  if (!rules || !Array.isArray(rules)) return [];
  const clean: ValidationRule[] = [];
  for (const rule of rules) {
    if (!rule || typeof rule !== 'object') continue;
    if (!TYPES.includes(rule.type)) continue;
    if (typeof rule.formula1 !== 'string' || !rule.formula1.trim()) continue;
    const operator = rule.type === 'list' ? undefined : rule.operator ?? 'between';
    if (operator && !OPERATORS.includes(operator)) continue;
    const twoSided = operator === 'between' || operator === 'notBetween';
    if (twoSided && (typeof rule.formula2 !== 'string' || !rule.formula2.trim())) continue;
    if (!isSafeValidationRule({ type: rule.type, formula1: rule.formula1, ...(twoSided ? { formula2: rule.formula2 } : {}) })) {
      continue;
    }
    if (
      !Number.isInteger(rule.minRow) ||
      !Number.isInteger(rule.maxRow) ||
      !Number.isInteger(rule.minCol) ||
      !Number.isInteger(rule.maxCol)
    ) {
      continue;
    }
    const minRow = Math.max(0, Math.min(rule.minRow, sheet.rows - 1));
    const maxRow = Math.min(sheet.rows - 1, Math.max(rule.maxRow, minRow));
    const minCol = Math.max(0, Math.min(rule.minCol, sheet.cols - 1));
    const maxCol = Math.min(sheet.cols - 1, Math.max(rule.maxCol, minCol));
    if (maxRow < minRow || maxCol < minCol) continue;
    const word = (value: unknown) => (typeof value === 'string' && value ? value : undefined);
    clean.push({
      minRow,
      maxRow,
      minCol,
      maxCol,
      type: rule.type,
      ...(operator ? { operator } : {}),
      formula1: rule.formula1,
      ...(twoSided ? { formula2: rule.formula2 as string } : {}),
      ...(rule.allowBlank === true ? { allowBlank: true } : {}),
      ...(rule.hideDropdown === true ? { hideDropdown: true } : {}),
      ...(word(rule.promptTitle) ? { promptTitle: rule.promptTitle } : {}),
      ...(word(rule.prompt) ? { prompt: rule.prompt } : {}),
      ...(rule.errorStyle === 'stop' || rule.errorStyle === 'warning' || rule.errorStyle === 'info'
        ? { errorStyle: rule.errorStyle }
        : {}),
      ...(word(rule.errorTitle) ? { errorTitle: rule.errorTitle } : {}),
      ...(word(rule.error) ? { error: rule.error } : {}),
    });
  }
  return clean;
}

/** The rules of a sheet after rows or columns moved: every rectangle follows the change. */
export function shiftRules<T extends { minRow: number; maxRow: number; minCol: number; maxCol: number }>(
  rules: readonly T[] | undefined,
  axis: 'row' | 'col',
  at: number,
  count: number,
  op: 'insert' | 'delete'
): T[] | undefined {
  return shiftConditionalRules(rules, axis, at, count, op);
}

/**
 * The rules after a sheet of the workbook got another name. A list that reads its
 * entries from a range of that sheet reads them from the sheet under its new name, and
 * so does a bound that is a formula. A list that is typed out is left alone, whatever
 * it spells.
 */
export function renameRuleSheets(
  rules: readonly ValidationRule[] | undefined,
  renames: ReadonlyMap<string, string>
): ValidationRule[] | undefined {
  if (!rules) return undefined;
  const follow = (rule: ValidationRule, formula: string): string =>
    formula.startsWith('=') || listSource(rule) !== null
      ? rewriteSheetReferences(formula, renames as Map<string, string>)
      : formula;
  return rules.map((rule) => ({
    ...rule,
    formula1: follow(rule, rule.formula1),
    ...(rule.formula2 !== undefined ? { formula2: follow(rule, rule.formula2) } : {}),
  }));
}
