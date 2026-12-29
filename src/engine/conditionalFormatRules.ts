// The rule vocabulary and the surgery on rule lists: which kinds and operators a
// rule may name, the ids a new rule gets, and the rules of a sheet after a file
// load or a row and column move. The look a rule paints lives in
// conditionalFormatStyle.ts beside this file; the barrel keeps the shared surface.

import type {
  ConditionalFormatKind,
  ConditionalFormatOperator,
  ConditionalFormatRule,
} from '../types/grid';

/** The rule kinds supported by the grid and file formats. */
export const CONDITIONAL_KINDS: readonly ConditionalFormatKind[] = [
  'cellValue',
  'textContains',
  'textStartsWith',
  'textEndsWith',
  'duplicateValues',
  'uniqueValues',
  'colorScale',
  'dataBar',
];

/** The comparisons a cell-value rule can ask for; a rule that names another one is left out. */
const OPERATORS: readonly ConditionalFormatOperator[] = [
  'greaterThan',
  'lessThan',
  'greaterOrEqual',
  'lessOrEqual',
  'equal',
  'notEqual',
  'between',
];

let ruleCounter = 0;

/** The name a new rule gets; the number keeps the names apart inside one sheet. */
export function newRuleId(): string {
  ruleCounter += 1;
  return `cf-${ruleCounter}`;
}

/**
 * A colour as the grid paints it and as the file formats carry it: six hex digits and
 * nothing else. A colour that is not one is not a colour the grid can hold.
 */
function hexColorOf(value: unknown): string | undefined {
  return typeof value === 'string' && /^[0-9A-Fa-f]{6}$/.test(value)
    ? value.toUpperCase()
    : undefined;
}

/**
 * The rules that came from a file or a saved session: their bounds are cut to the sheet
 * and a rule without a condition or a look is dropped.
 */
export function sanitizeConditionalRules(
  rules: readonly ConditionalFormatRule[] | undefined,
  sheet: { rows: number; cols: number }
): ConditionalFormatRule[] {
  if (!rules || !Array.isArray(rules)) return [];
  const seen = new Set<string>();
  const clean: ConditionalFormatRule[] = [];
  for (const rule of rules) {
    if (!rule || typeof rule !== 'object') continue;
    if (!Number.isInteger(rule.minRow) || !Number.isInteger(rule.maxRow)) continue;
    if (!Number.isInteger(rule.minCol) || !Number.isInteger(rule.maxCol)) continue;
    if (!CONDITIONAL_KINDS.includes(rule.kind)) continue;
    if (rule.kind === 'cellValue') {
      if (!OPERATORS.includes(rule.operator)) continue;
      if (typeof rule.value !== 'string') continue;
      if (rule.operator === 'between' && (typeof rule.value2 !== 'string' || !rule.value2.trim())) {
        continue;
      }
    } else if (
      rule.kind === 'textContains' ||
      rule.kind === 'textStartsWith' ||
      rule.kind === 'textEndsWith'
    ) {
      if (typeof rule.value !== 'string') continue;
    }

    const minRow = Math.max(0, Math.min(rule.minRow, sheet.rows - 1));
    const maxRow = Math.min(sheet.rows - 1, Math.max(rule.maxRow, minRow));
    const minCol = Math.max(0, Math.min(rule.minCol, sheet.cols - 1));
    const maxCol = Math.min(sheet.cols - 1, Math.max(rule.maxCol, minCol));
    if (maxRow < minRow || maxCol < minCol) continue;

    let id = typeof rule.id === 'string' && rule.id ? rule.id : `cf-${clean.length + 1}`;
    while (seen.has(id)) id = `${id}-${clean.length + 1}`;
    seen.add(id);
    const counted = /^cf-(\d+)/.exec(id);
    if (counted) ruleCounter = Math.max(ruleCounter, Number(counted[1]));

    if (rule.kind === 'colorScale') {
      const minColor = hexColorOf(rule.minColor);
      const maxColor = hexColorOf(rule.maxColor);
      if (!minColor || !maxColor) continue;
      clean.push({
        id,
        minRow,
        maxRow,
        minCol,
        maxCol,
        kind: 'colorScale',
        operator: 'equal',
        value: '',
        minColor,
        maxColor,
      });
      continue;
    }

    if (rule.kind === 'dataBar') {
      const barColor = hexColorOf(rule.barColor);
      if (!barColor) continue;
      clean.push({
        id,
        minRow,
        maxRow,
        minCol,
        maxCol,
        kind: 'dataBar',
        operator: 'equal',
        value: '',
        barColor,
      });
      continue;
    }

    const fontColor = hexColorOf(rule.fontColor);
    const fillColor = hexColorOf(rule.fillColor);
    const bold = rule.bold === true;
    // A rule needs something to paint, otherwise it would be invisible.
    if (!fillColor && !fontColor && !bold) continue;

    clean.push({
      id,
      minRow,
      maxRow,
      minCol,
      maxCol,
      kind: rule.kind,
      operator: OPERATORS.includes(rule.operator) ? rule.operator : 'equal',
      value: typeof rule.value === 'string' ? rule.value : '',
      ...(rule.kind === 'cellValue' && rule.operator === 'between' && typeof rule.value2 === 'string'
        ? { value2: rule.value2 }
        : {}),
      fontColor,
      fillColor,
      // Only a rule that paints bold says so: a plain `false` would paint over the cell's own bold.
      ...(bold ? { bold: true } : {}),
    });
  }
  return clean;
}

/**
 * The rules of a sheet after rows or columns moved: every range follows the change and
 * a rule whose cells were all removed goes with them. The rules of the validation move
 * the same way, so the function takes any list of rectangles.
 */
export function shiftConditionalRules<T extends { minRow: number; maxRow: number; minCol: number; maxCol: number }>(
  rules: readonly T[] | undefined,
  axis: 'row' | 'col',
  at: number,
  count: number,
  op: 'insert' | 'delete'
): T[] | undefined {
  if (!rules || rules.length === 0) return rules ? [] : undefined;
  // An edge that lies inside the removed span ends up in front of the span when it is the
  // lower one, behind it when it is the upper one.
  const shift = (value: number, edge: 'min' | 'max'): number => {
    if (op === 'insert') return value >= at ? value + count : value;
    if (value < at) return value;
    if (value >= at + count) return value - count;
    return edge === 'min' ? at : Math.min(value, at - 1);
  };
  const moved = rules
    .map((rule) => {
      const next = { ...rule };
      if (axis === 'row') {
        next.minRow = shift(rule.minRow, 'min');
        next.maxRow = shift(rule.maxRow, 'max');
      } else {
        next.minCol = shift(rule.minCol, 'min');
        next.maxCol = shift(rule.maxCol, 'max');
      }
      return next;
    })
    .filter((rule) => rule.maxRow >= rule.minRow && rule.maxCol >= rule.minCol);
  return moved;
}
