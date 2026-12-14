// The conditional formatting rules of an .xlsx worksheet part, read back out of the
// file: the looks of the styles part and every rule the grid can hold, sorted the
// way the file prioritizes them.

import type { ConditionalFormatOperator, ConditionalFormatRule } from '../../types/grid';
import { decodeXmlEntities, getXmlAttr } from './xml';
import { ruleValueOfFormula } from './ruleLiteral';
import { newRuleId } from '../conditionalFormat';
import { parseRangeRef } from './xlsxFilterRead';

/**
 * The colour of a file's attribute, which carries the alpha in front when it has one:
 * "FFC6EFCE" is the colour "C6EFCE" with an opaque alpha.
 */
function rgbOf(hex: string | undefined): string | undefined {
  if (!hex) return undefined;
  const value = hex.length === 8 ? hex.slice(2) : hex.slice(0, 6);
  return value.toUpperCase();
}

/**
 * The looks of the styles part, in the order the rules name them. Excel writes the
 * colour of a rule as the background of a pattern it leaves unnamed; LibreOffice names
 * the pattern solid and puts the colour in its foreground.
 */
export function parseDxfs(stylesXml: string): Array<{ fontColor?: string; fillColor?: string; bold?: boolean }> {
  const block = /<dxfs\b[^>]*>([\s\S]*?)<\/dxfs>/.exec(stylesXml)?.[1] ?? '';
  const rgbIn = (body: string, tag: string): string | undefined =>
    new RegExp(`<${tag}\\b[^>]*rgb="([0-9A-Fa-f]{8}|[0-9A-Fa-f]{6})"`).exec(body)?.[1];
  return [...block.matchAll(/<dxf(?:\s[^>]*)?>([\s\S]*?)<\/dxf>/g)].map((match) => {
    const body = match[1];
    const solid = /<patternFill\b[^>]*patternType="solid"/.test(body);
    return {
      fontColor: rgbOf(rgbIn(body, 'color')),
      fillColor: rgbOf(
        solid ? (rgbIn(body, 'fgColor') ?? rgbIn(body, 'bgColor')) : (rgbIn(body, 'bgColor') ?? rgbIn(body, 'fgColor'))
      ),
      bold: (/<b\b[^>]*>/.test(body) && !/<b\b[^>]*val="(?:0|false)"/.test(body)) || undefined,
    };
  });
}

function parseRuleColors(body: string): string[] {
  const colors: string[] = [];
  for (const match of body.matchAll(/<color\b([^>]*)\/?>/g)) {
    const rgb = rgbOf(getXmlAttr(match[1], 'rgb'));
    if (rgb) colors.push(rgb);
  }
  return colors;
}

/** The comparisons a cell-value rule can carry, under the names the grid uses. */
const OPERATORS: readonly ConditionalFormatOperator[] = [
  'greaterThan',
  'lessThan',
  'greaterOrEqual',
  'lessOrEqual',
  'equal',
  'notEqual',
  'between',
];

/**
 * The conditional formatting rules of a worksheet part. A rule the grid cannot hold - it
 * compares against a single-sheet cell ref or uses an unknown rule type - is left out rather
 * than painted with a condition that was never meant.
 */
export function parseXlsxConditionalFormats(
  sheetXml: string,
  looks: Array<{ fontColor?: string; fillColor?: string; bold?: boolean }>
): ConditionalFormatRule[] {
  const parsed: Array<{ rule: ConditionalFormatRule; priority: number; order: number }> = [];
  let order = 0;
  for (const match of sheetXml.matchAll(
    /<conditionalFormatting\b[^>]*sqref="([^"]*)"[^>]*>([\s\S]*?)<\/conditionalFormatting>/g
  )) {
    // A rule may name several ranges; the first one is the range of the grid.
    const bounds = parseRangeRef(match[1].split(/\s+/)[0]);
    if (!bounds) continue;
    for (const rule of match[2].matchAll(
      /<cfRule\b((?:[^>"]|"[^"]*")*?)(?:\/>|>([\s\S]*?)<\/cfRule>)/g
    )) {
      const attrs = rule[1];
      const body = rule[2] ?? '';
      const type = getXmlAttr(attrs, 'type');
      const rawPriority = Number(getXmlAttr(attrs, 'priority') ?? '');
      const priority = Number.isFinite(rawPriority) && rawPriority > 0 ? rawPriority : Number.MAX_SAFE_INTEGER;
      const dxfId = Number(getXmlAttr(attrs, 'dxfId') ?? '-1');
      const look = dxfId >= 0 ? looks[dxfId] : undefined;
      const formulas = [...body.matchAll(/<formula>([\s\S]*?)<\/formula>/g)].map((m) => m[1] ?? '');

      if (type === 'colorScale') {
        const colors = parseRuleColors(/<colorScale\b[^>]*>([\s\S]*?)<\/colorScale>/.exec(body)?.[1] ?? '');
        if (colors.length === 2) {
          parsed.push({
            priority,
            order: order++,
            rule: {
              id: newRuleId(),
              ...bounds,
              kind: 'colorScale',
              operator: 'equal',
              value: '',
              minColor: colors[0],
              maxColor: colors[1],
            },
          });
        }
        continue;
      }

      if (type === 'dataBar') {
        const colors = parseRuleColors(/<dataBar\b[^>]*>([\s\S]*?)<\/dataBar>/.exec(body)?.[1] ?? '');
        if (colors.length >= 1) {
          parsed.push({
            priority,
            order: order++,
            rule: {
              id: newRuleId(),
              ...bounds,
              kind: 'dataBar',
              operator: 'equal',
              value: '',
              barColor: colors[0],
            },
          });
        }
        continue;
      }

      if (type === 'duplicateValues' || type === 'uniqueValues') {
        parsed.push({
          priority,
          order: order++,
          rule: {
            id: newRuleId(),
            ...bounds,
            kind: type,
            operator: 'equal',
            value: '',
            fontColor: look?.fontColor,
            fillColor: look?.fillColor,
            bold: look?.bold,
          },
        });
        continue;
      }

      if (type === 'containsText' || type === 'beginsWith' || type === 'endsWith') {
        const text = getXmlAttr(attrs, 'text');
        const kind =
          type === 'beginsWith'
            ? 'textStartsWith'
            : type === 'endsWith'
              ? 'textEndsWith'
              : 'textContains';
        parsed.push({
          priority,
          order: order++,
          rule: {
            id: newRuleId(),
            ...bounds,
            kind,
            operator: 'greaterThan',
            value: text ?? decodeXmlEntities(formulas[0] ?? ''),
            fontColor: look?.fontColor,
            fillColor: look?.fillColor,
            bold: look?.bold,
          },
        });
        continue;
      }

      if (type !== 'cellIs') continue;
      const name = getXmlAttr(attrs, 'operator') ?? 'equal';
      const operator =
        name === 'greaterThanOrEqual'
          ? 'greaterOrEqual'
          : name === 'lessThanOrEqual'
            ? 'lessOrEqual'
            : (name as ConditionalFormatOperator);
      if (!OPERATORS.includes(operator)) continue;
      const value = ruleValueOfFormula(decodeXmlEntities(formulas[0] ?? ''));
      if (value === undefined) continue;
      let value2: string | undefined;
      if (operator === 'between') {
        value2 = ruleValueOfFormula(decodeXmlEntities(formulas[1] ?? ''));
        if (value2 === undefined) continue;
      }
      parsed.push({
        priority,
        order: order++,
        rule: {
          id: newRuleId(),
          ...bounds,
          kind: 'cellValue',
          operator,
          value,
          ...(value2 !== undefined ? { value2 } : {}),
          fontColor: look?.fontColor,
          fillColor: look?.fillColor,
          bold: look?.bold,
        },
      });
    }
  }
  parsed.sort((a, b) => a.priority - b.priority || a.order - b.order);
  return parsed.map((entry) => entry.rule);
}
