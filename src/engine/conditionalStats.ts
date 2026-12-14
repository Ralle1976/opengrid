import type { ConditionalFormatRule } from '../types/grid';
import { isFormulaErrorValue } from './address';

/** Visual bar geometry drawn inside a cell for a dataBar rule. */
export interface ConditionalDataBar {
  /** Bar length as a percentage of the cell width (0..100). */
  percent: number;
  /** Left offset as a percentage of the cell width (0..100). */
  startPercent: number;
  /** 6-digit RGB hex without '#'. */
  color: string;
  /** True when the cell's value is negative on a mixed/negative range. */
  negative: boolean;
}

/** Precomputed range statistics and formula thresholds for a sheet's conditional rules. */
export interface ConditionalRangeContext {
  duplicateCounts: Map<string, Map<string, number>>;
  scaleBounds: Map<string, { min: number; max: number }>;
  resolvedValues: Map<string, string>;
}

/** Normalizes a cell value for duplicate/unique counting inside a rule range. */
export function normalizedDuplicateKey(value: unknown, text: string): string | null {
  const trimmed = text.trim();
  if ((value === null || value === undefined || value === '') && !trimmed) return null;
  if (isFormulaErrorValue(value)) return `e:${trimmed}`;
  if (typeof value === 'number' && Number.isFinite(value)) return `n:${value}`;
  if (typeof value === 'boolean') return `b:${value}`;
  return `s:${trimmed.toLowerCase()}`;
}

/** Linearly interpolates between two 6-digit RGB hex colours and returns uppercase 6-hex RGB. */
export function interpolateHexColor(minHex: string, maxHex: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const r1 = parseInt(minHex.slice(0, 2), 16);
  const g1 = parseInt(minHex.slice(2, 4), 16);
  const b1 = parseInt(minHex.slice(4, 6), 16);
  const r2 = parseInt(maxHex.slice(0, 2), 16);
  const g2 = parseInt(maxHex.slice(2, 4), 16);
  const b2 = parseInt(maxHex.slice(4, 6), 16);
  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const b = Math.round(b1 + (b2 - b1) * clamped);
  return [r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Checks WCAG relative luminance so dark scale fills automatically get crisp white text. */
export function needsLightText(bgHex: string): boolean {
  const channel = (hex: string) => {
    const s = parseInt(hex, 16) / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum =
    0.2126 * channel(bgHex.slice(0, 2)) +
    0.7152 * channel(bgHex.slice(2, 4)) +
    0.0722 * channel(bgHex.slice(4, 6));
  return lum < 0.25;
}

/** Computes horizontal start offset and width percentage for an inline cell data bar. */
export function computeDataBar(
  value: number,
  minVal: number,
  maxVal: number,
  color: string
): ConditionalDataBar {
  const low = Math.min(0, minVal);
  const high = Math.max(0, maxVal);
  const span = high - low;
  if (span <= 0) {
    return { percent: 0, startPercent: 0, color, negative: false };
  }
  const zeroPercent = ((0 - low) / span) * 100;
  if (value >= 0) {
    const percent = Math.max(0, Math.min(100 - zeroPercent, (value / span) * 100));
    return { percent, startPercent: zeroPercent, color, negative: false };
  }
  const percent = Math.max(0, Math.min(zeroPercent, (-value / span) * 100));
  return {
    percent,
    startPercent: Math.max(0, zeroPercent - percent),
    color,
    negative: true,
  };
}

/** Converts an evaluated formula threshold into a string comparable by ruleMatches. */
export function formatThresholdResult(val: unknown): string {
  if (val === null || val === undefined || isFormulaErrorValue(val)) return '';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : '';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  return String(val);
}

/**
 * Computes range-level counts, numeric min/max bounds, and resolved formula thresholds
 * once per sheet render so cell rendering stays O(rules.length) per cell.
 */
export function prepareConditionalContext(
  rules: readonly ConditionalFormatRule[] | undefined,
  readCell: (row: number, col: number) => { value: unknown; text: string },
  resolveFormula?: (formula: string) => unknown
): ConditionalRangeContext {
  const duplicateCounts = new Map<string, Map<string, number>>();
  const scaleBounds = new Map<string, { min: number; max: number }>();
  const resolvedValues = new Map<string, string>();
  if (!rules || rules.length === 0) {
    return { duplicateCounts, scaleBounds, resolvedValues };
  }

  for (const rule of rules) {
    if (resolveFormula) {
      if (rule.value.trim().startsWith('=')) {
        resolvedValues.set(`${rule.id}:1`, formatThresholdResult(resolveFormula(rule.value.trim())));
      }
      if (rule.value2?.trim().startsWith('=')) {
        resolvedValues.set(`${rule.id}:2`, formatThresholdResult(resolveFormula(rule.value2.trim())));
      }
    }

    if (rule.kind === 'duplicateValues' || rule.kind === 'uniqueValues') {
      const counts = new Map<string, number>();
      for (let r = rule.minRow; r <= rule.maxRow; r++) {
        for (let c = rule.minCol; c <= rule.maxCol; c++) {
          const { value, text } = readCell(r, c);
          const key = normalizedDuplicateKey(value, text);
          if (!key) continue;
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
      }
      duplicateCounts.set(rule.id, counts);
    } else if (rule.kind === 'colorScale' || rule.kind === 'dataBar') {
      let min = Infinity;
      let max = -Infinity;
      for (let r = rule.minRow; r <= rule.maxRow; r++) {
        for (let c = rule.minCol; c <= rule.maxCol; c++) {
          const { value } = readCell(r, c);
          if (typeof value === 'number' && Number.isFinite(value)) {
            if (value < min) min = value;
            if (value > max) max = value;
          }
        }
      }
      if (Number.isFinite(min) && Number.isFinite(max)) {
        scaleBounds.set(rule.id, { min, max });
      }
    }
  }

  return { duplicateCounts, scaleBounds, resolvedValues };
}
