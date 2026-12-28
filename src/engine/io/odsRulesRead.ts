import { newRuleId } from '../conditionalFormat';
import type { ConditionalFormatRule } from '../../types/grid';
import { parseOdsRangeRef } from './odsFilterRead';
import { ruleValueOfFormula } from './ruleLiteral';
import { decodeXmlEntities, getXmlAttr, rgbFromOdfColor, unquoteText } from './xml';

/**
 * The conditional formatting of an .ods, read back for every sheet that has one.
 */
/**
 * The looks the named cell styles of the package carry, keyed by the name of the style
 * and by the name it shows: the reference spreadsheet keeps a style under an escaped
 * name, "ConditionalStyle_5f_1", and has its rules name the shown one, "ConditionalStyle_1".
 */
function parseNamedLooks(stylesXml: string): Map<string, { fontColor?: string; fillColor?: string; bold?: boolean }> {
  const looks = new Map<string, { fontColor?: string; fillColor?: string; bold?: boolean }>();
  // A style without a body stands empty; the pattern has to tell the two apart.
  const styleRe = /<style:style\b([^>]*?)(?:\/>|>([\s\S]*?)<\/style:style>)/g;
  let match: RegExpExecArray | null;
  while ((match = styleRe.exec(stylesXml)) !== null) {
    const attrs = match[1];
    const name = getXmlAttr(attrs, 'style:name');
    if (!name || getXmlAttr(attrs, 'style:family') !== 'table-cell') continue;
    const body = match[2] ?? '';
    const textProps = body.match(/<style:text-properties\b([^>]*)\/?>/);
    const cellProps = body.match(/<style:table-cell-properties\b([^>]*)\/?>/);
    const look = {
      fontColor: textProps ? rgbFromOdfColor(getXmlAttr(textProps[1], 'fo:color')) : undefined,
      fillColor: cellProps ? rgbFromOdfColor(getXmlAttr(cellProps[1], 'fo:background-color')) : undefined,
      bold: textProps && getXmlAttr(textProps[1], 'fo:font-weight') === 'bold' ? true : undefined,
    };
    if (!look.fontColor && !look.fillColor && !look.bold) continue;
    looks.set(name, look);
    const shown = getXmlAttr(attrs, 'style:display-name');
    if (shown) looks.set(shown, look);
  }
  return looks;
}

function splitTopLevelArgs(inner: string): [string, string] | null {
  let quote: string | null = null;
  let depth = 0;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (quote) {
      if (ch === quote) {
        if (inner[i + 1] === quote) i += 1;
        else quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') depth += 1;
    else if (ch === ')' && depth > 0) depth -= 1;
    else if (ch === ',' && depth === 0) {
      return [inner.slice(0, i).trim(), inner.slice(i + 1).trim()];
    }
  }
  return null;
}

function parseOdsOperand(raw: string): string {
  const fromFormula = ruleValueOfFormula(raw);
  return fromFormula !== undefined ? fromFormula : unquoteText(raw);
}

/** The condition of a rule as the format spells it, "greaterThan 100" or "contains-text(...)". */
function parseCondition(
  value: string
): {
  kind: ConditionalFormatRule['kind'];
  operator: ConditionalFormatRule['operator'];
  value: string;
  value2?: string;
} | undefined {
  const text = decodeXmlEntities(value).trim();
  const textMatch = /^(contains-text|begins-with|ends-with)\("?([\s\S]*?)"?\)$/.exec(text);
  // The writer escapes a backslash and a quote; the reader undoes exactly that.
  if (textMatch) {
    const kind =
      textMatch[1] === 'begins-with'
        ? 'textStartsWith'
        : textMatch[1] === 'ends-with'
          ? 'textEndsWith'
          : 'textContains';
    return {
      kind,
      operator: 'greaterThan',
      value: textMatch[2].replace(/\\(["\\])/g, '$1'),
    };
  }
  if (text === 'duplicate' || text === 'unique') {
    return {
      kind: text === 'duplicate' ? 'duplicateValues' : 'uniqueValues',
      operator: 'equal',
      value: '',
    };
  }
  const between = /^between\(([\s\S]*)\)$/.exec(text);
  if (between) {
    const pair = splitTopLevelArgs(between[1]);
    if (!pair) return undefined;
    const v1 = ruleValueOfFormula(pair[0]);
    const v2 = ruleValueOfFormula(pair[1]);
    if (v1 === undefined || v2 === undefined) return undefined;
    return { kind: 'cellValue', operator: 'between', value: v1, value2: v2 };
  }
  const compare = /^(>=|<=|!=|=|>|<)\s*([\s\S]*)$/.exec(text);
  if (!compare) return undefined;
  const operator =
    compare[1] === '>' ? 'greaterThan'
    : compare[1] === '<' ? 'lessThan'
    : compare[1] === '>=' ? 'greaterOrEqual'
    : compare[1] === '<=' ? 'lessOrEqual'
    : compare[1] === '!=' ? 'notEqual'
    : 'equal';
  // A text stands in quotes, the way a formula writes it; a number stands bare.
  return { kind: 'cellValue', operator, value: parseOdsOperand(compare[2]) };
}

/** The rules of the package, for every sheet that has one. */
export function parseOdsConditionalFormats(
  contentXml: string,
  stylesXml: string
): Map<string, ConditionalFormatRule[]> {
  const result = new Map<string, ConditionalFormatRule[]>();
  const looks = parseNamedLooks(stylesXml);
  const blockRe = /<calcext:conditional-format\b([^>]*)>([\s\S]*?)<\/calcext:conditional-format>/g;
  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(contentXml)) !== null) {
    const bounds = parseOdsRangeRef(getXmlAttr(match[1], 'calcext:target-range-address'));
    if (!bounds) continue;
    const body = match[2];
    const colorScale = /<calcext:color-scale\b[^>]*>([\s\S]*?)<\/calcext:color-scale>/.exec(body);
    if (colorScale) {
      const colors = [...colorScale[1].matchAll(/<calcext:color-scale-entry\b([^>]*)\/?>/g)]
        .map((entry) => rgbFromOdfColor(getXmlAttr(entry[1], 'calcext:color')))
        .filter((hex): hex is string => Boolean(hex));
      if (colors.length === 2) {
        const list = result.get(bounds.sheet) ?? [];
        list.push({
          id: newRuleId(),
          minRow: bounds.minRow,
          maxRow: bounds.maxRow,
          minCol: bounds.minCol,
          maxCol: bounds.maxCol,
          kind: 'colorScale',
          operator: 'equal',
          value: '',
          minColor: colors[0],
          maxColor: colors[1],
        });
        result.set(bounds.sheet, list);
      }
      continue;
    }
    const dataBar = /<calcext:data-bar\b([^>]*?)(?:\/>|>[\s\S]*?<\/calcext:data-bar>)/.exec(body);
    if (dataBar) {
      const barColor = rgbFromOdfColor(
        getXmlAttr(dataBar[1], 'calcext:positive-color') ?? getXmlAttr(dataBar[1], 'calcext:color')
      );
      if (barColor) {
        const list = result.get(bounds.sheet) ?? [];
        list.push({
          id: newRuleId(),
          minRow: bounds.minRow,
          maxRow: bounds.maxRow,
          minCol: bounds.minCol,
          maxCol: bounds.maxCol,
          kind: 'dataBar',
          operator: 'equal',
          value: '',
          barColor,
        });
        result.set(bounds.sheet, list);
      }
      continue;
    }
    const conditionRe = /<calcext:condition\b((?:[^>"]|"[^"]*")*?)\/?>/g;
    let condition: RegExpExecArray | null;
    while ((condition = conditionRe.exec(body)) !== null) {
      const parsed = parseCondition(getXmlAttr(condition[1], 'calcext:value') ?? '');
      if (!parsed) continue;
      const look = looks.get(getXmlAttr(condition[1], 'calcext:apply-style-name') ?? '');
      const rule: ConditionalFormatRule = {
        id: newRuleId(),
        minRow: bounds.minRow,
        maxRow: bounds.maxRow,
        minCol: bounds.minCol,
        maxCol: bounds.maxCol,
        kind: parsed.kind,
        operator: parsed.operator,
        value: parsed.value,
        ...(parsed.value2 !== undefined ? { value2: parsed.value2 } : {}),
        fontColor: look?.fontColor,
        fillColor: look?.fillColor,
        bold: look?.bold,
      };
      const list = result.get(bounds.sheet) ?? [];
      list.push(rule);
      result.set(bounds.sheet, list);
    }
  }
  return result;
}
