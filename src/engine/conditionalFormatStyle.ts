// What a conditional format paints on one cell: whether a rule's condition holds
// and how the looks of the rules in priority order lay over one another. The rule
// vocabulary and the surgery on rule lists live in conditionalFormatRules.ts
// beside this file; the barrel keeps the shared surface.

import { extensionRegistry } from '../extensions/registry';
import type {
  CellStyle,
  ConditionalFormatKind,
  ConditionalFormatRule,
} from '../types/grid';
import {
  computeDataBar,
  interpolateHexColor,
  needsLightText,
  normalizedDuplicateKey,
  type ConditionalDataBar,
  type ConditionalRangeContext,
} from './conditionalStats';

/** The look a rule paints; the parts a rule leaves open keep the cell's own style. */
export interface ConditionalStyle {
  fontColor?: string;
  fillColor?: string;
  bold?: boolean;
  dataBar?: ConditionalDataBar;
}

/**
 * Whether the value of a rule is a number the way a spreadsheet reads one: "0x10" is a
 * text in a cell, whatever Number() makes of it.
 */
export function isNumberText(text: string): boolean {
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(text);
}

export function compareNumbers(value: number, wanted: number, operator: string): boolean {
  switch (operator) {
    case 'greaterThan':
      return value > wanted;
    case 'lessThan':
      return value < wanted;
    case 'greaterOrEqual':
      return value >= wanted;
    case 'lessOrEqual':
      return value <= wanted;
    case 'equal':
      return value === wanted;
    case 'notEqual':
      return value !== wanted;
    default:
      return false;
  }
}

function matchTextRule(kind: ConditionalFormatKind, needleRaw: string, text: string): boolean {
  const needle = needleRaw.trim().toLowerCase();
  if (!needle) return false;
  const hay = text.toLowerCase();
  if (kind === 'textContains') return hay.includes(needle);
  if (kind === 'textStartsWith') return hay.startsWith(needle);
  if (kind === 'textEndsWith') return hay.endsWith(needle);
  return false;
}

function matchBetween(
  value: unknown,
  blank: boolean,
  target: string,
  target2: string
): boolean {
  if (blank || !target || !target2) return false;
  if (isNumberText(target) && isNumberText(target2)) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return false;
    const a = Number(target);
    const b = Number(target2);
    return value >= Math.min(a, b) && value <= Math.max(a, b);
  }
  if (typeof value === 'number') return false;
  const cell = String(value).trim().toLowerCase();
  const a = target.toLowerCase();
  const b = target2.toLowerCase();
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  return cell >= lo && cell <= hi;
}

/**
 * Whether a rule's condition holds for a cell. A "cell value" rule compares numbers as
 * numbers and everything else as text; text rules ignore case; duplicate/unique rules
 * inspect the precomputed counts of the rule's range.
 */
export function ruleMatches(
  rule: ConditionalFormatRule,
  value: unknown,
  text: string,
  context?: ConditionalRangeContext
): boolean {
  if (
    rule.kind === 'textContains' ||
    rule.kind === 'textStartsWith' ||
    rule.kind === 'textEndsWith'
  ) {
    const rawNeedle = context?.resolvedValues.get(`${rule.id}:1`) ?? rule.value;
    return matchTextRule(rule.kind, rawNeedle, text);
  }
  if (rule.kind === 'duplicateValues' || rule.kind === 'uniqueValues') {
    const counts = context?.duplicateCounts.get(rule.id);
    if (!counts) return false;
    const key = normalizedDuplicateKey(value, text);
    if (!key) return false;
    const count = counts.get(key) ?? 0;
    return rule.kind === 'duplicateValues' ? count > 1 : count === 1;
  }
  if (rule.kind !== 'cellValue') return false;

  const target = (context?.resolvedValues.get(`${rule.id}:1`) ?? rule.value).trim();
  const blank = value === null || value === undefined || value === '';
  if (rule.operator === 'between') {
    const target2 = (context?.resolvedValues.get(`${rule.id}:2`) ?? rule.value2 ?? '').trim();
    return matchBetween(value, blank, target, target2);
  }
  if (isNumberText(target)) {
    // A text never matches the order of a number, and a blank counts as nothing - the way
    // a spreadsheet compares its cells.
    if (blank) return compareNumbers(0, Number(target), rule.operator);
    if (typeof value !== 'number') return rule.operator === 'notEqual';
    return compareNumbers(value, Number(target), rule.operator);
  }
  const cell = blank ? '' : String(value).trim();
  if (rule.operator === 'equal') return cell === target;
  if (rule.operator === 'notEqual') return cell !== target;
  // A text has no place in the order of a number.
  if (!target || typeof value === 'number') return false;
  const left = cell.toLowerCase();
  const right = target.toLowerCase();
  if (rule.operator === 'greaterThan') return left > right;
  if (rule.operator === 'lessThan') return left < right;
  if (rule.operator === 'greaterOrEqual') return left >= right;
  if (rule.operator === 'lessOrEqual') return left <= right;
  return false;
}

/**
 * The look the rules paint on a cell. The rules are read in the order of the list, which
 * is the priority order, and every part of the look comes from the first rule that holds
 * and paints that part - the way a spreadsheet lays its rules over one another.
 */
export function conditionalStyleOf(
  rules: readonly ConditionalFormatRule[] | undefined,
  row: number,
  col: number,
  value: unknown,
  text: string,
  context?: ConditionalRangeContext
): ConditionalStyle | undefined {
  if (!rules) return undefined;
  let look: ConditionalStyle | undefined;
  for (const rule of rules) {
    if (row < rule.minRow || row > rule.maxRow) continue;
    if (col < rule.minCol || col > rule.maxCol) continue;

    if (rule.kind === 'colorScale') {
      if (typeof value !== 'number' || !Number.isFinite(value)) continue;
      const bounds = context?.scaleBounds.get(rule.id);
      if (!bounds || !rule.minColor || !rule.maxColor) continue;
      const t = bounds.max === bounds.min ? 0.5 : (value - bounds.min) / (bounds.max - bounds.min);
      const fill = interpolateHexColor(rule.minColor, rule.maxColor, t);
      const next: ConditionalStyle = {
        fontColor: look?.fontColor ?? (needsLightText(fill) ? 'FFFFFF' : undefined),
        fillColor: look?.fillColor ?? fill,
        bold: look?.bold,
        dataBar: look?.dataBar,
      };
      if (next.fontColor !== look?.fontColor || next.fillColor !== look?.fillColor) look = next;
      continue;
    }

    if (rule.kind === 'dataBar') {
      if (typeof value !== 'number' || !Number.isFinite(value)) continue;
      const bounds = context?.scaleBounds.get(rule.id);
      if (!bounds || !rule.barColor || look?.dataBar) continue;
      look = {
        ...look,
        dataBar: computeDataBar(value, bounds.min, bounds.max, rule.barColor),
      };
      continue;
    }

    // An evaluator an extension registered for this kind of rule decides it in the
    // place of the comparison the grid knows.
    const evaluator = extensionRegistry.conditionalFormatEvaluators.get(rule.kind);
    if (evaluator ? !evaluator(rule, { row, col, value, text }) : !ruleMatches(rule, value, text, context)) {
      continue;
    }
    const next: ConditionalStyle = {
      fontColor: look?.fontColor ?? rule.fontColor,
      fillColor: look?.fillColor ?? rule.fillColor,
      bold: look?.bold ?? rule.bold,
      dataBar: look?.dataBar,
    };
    if (
      next.fontColor === look?.fontColor &&
      next.fillColor === look?.fillColor &&
      next.bold === look?.bold
    ) {
      continue;
    }
    look = next;
  }
  return look;
}

/**
 * The cell's own style with the rule's look laid over it. A rule paints over the cell's
 * own colours, the way a conditional format wins over a direct format.
 */
export function effectiveStyle(base: CellStyle, conditional?: ConditionalStyle): CellStyle {
  if (!conditional) return base;
  return {
    ...base,
    fontColor: conditional.fontColor ?? base.fontColor,
    fillColor: conditional.fillColor ?? base.fillColor,
    bold: conditional.bold ?? base.bold,
  };
}
