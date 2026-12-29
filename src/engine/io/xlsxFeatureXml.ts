import { formatCellRef, formatRangeRef } from '../address';
import { filterRangeRef } from '../autofilter';
import { sanitizeCriteria } from '../filterCriteria';
import { ruleFormula } from './ruleLiteral';
import type { AutoFilter, ColumnFilterCriteria, ConditionalFormatRule, FilterCriteriaOperator } from '../../types/grid';
import { escapeXmlText, getXmlAttr } from './xml';

/**
 * The auto-filter and the conditional formatting of a sheet as the parts of an .xlsx
 * spell them: the criteria of the filter and the rules of the cells in the worksheet
 * part, the looks the rules paint in the styles part.
 */

/** The range of a rule as a file spells it: "A1:C10". */
export function ruleRangeRef(rule: ConditionalFormatRule): string {
  return formatRangeRef({
    start: { row: rule.minRow, col: rule.minCol },
    end: { row: rule.maxRow, col: rule.maxCol },
  });
}

/** The cells a rule paints, as the styles part names them. */
export function dxfXml(rule: ConditionalFormatRule): string {
  const parts: string[] = [];
  if (rule.bold) parts.push('<b/>');
  if (rule.fontColor) parts.push(`<color rgb="FF${rule.fontColor.toUpperCase()}"/>`);
  const font = parts.length > 0 ? `<font>${parts.join('')}</font>` : '';
  // Excel writes the colour of a rule in the background of the pattern, and so does
  // LibreOffice; a foreground colour alone would leave the cell without its fill.
  const fill = rule.fillColor
    ? `<fill><patternFill><bgColor rgb="FF${rule.fillColor.toUpperCase()}"/></patternFill></fill>`
    : '';
  return `<dxf>${font}${fill}</dxf>`;
}

/** Whether a rule stores a differential style (`<dxf>`) in `xl/styles.xml`. */
export function ruleUsesDxf(rule: ConditionalFormatRule): boolean {
  return rule.kind !== 'colorScale' && rule.kind !== 'dataBar';
}

/** The rule as the worksheet part writes it. */
export function cfRuleXml(
  rule: ConditionalFormatRule,
  dxfId: number,
  priority: number,
  renames?: Map<string, string>
): string {
  const sqref = ruleRangeRef(rule);
  if (rule.kind === 'colorScale' && rule.minColor && rule.maxColor) {
    return (
      `<conditionalFormatting sqref="${sqref}">` +
      `<cfRule type="colorScale" priority="${priority}">` +
      `<colorScale><cfvo type="min"/><cfvo type="max"/>` +
      `<color rgb="FF${rule.minColor.toUpperCase()}"/><color rgb="FF${rule.maxColor.toUpperCase()}"/>` +
      `</colorScale></cfRule></conditionalFormatting>`
    );
  }
  if (rule.kind === 'dataBar' && rule.barColor) {
    return (
      `<conditionalFormatting sqref="${sqref}">` +
      `<cfRule type="dataBar" priority="${priority}">` +
      `<dataBar><cfvo type="min"/><cfvo type="max"/>` +
      `<color rgb="FF${rule.barColor.toUpperCase()}"/>` +
      `</dataBar></cfRule></conditionalFormatting>`
    );
  }
  if (rule.kind === 'duplicateValues' || rule.kind === 'uniqueValues') {
    return (
      `<conditionalFormatting sqref="${sqref}">` +
      `<cfRule type="${rule.kind}" dxfId="${dxfId}" priority="${priority}"/>` +
      `</conditionalFormatting>`
    );
  }
  // The formula of the rule is written for the first cell of its range.
  const anchor = formatCellRef(rule.minRow, rule.minCol);
  if (
    rule.kind === 'textContains' ||
    rule.kind === 'textStartsWith' ||
    rule.kind === 'textEndsWith'
  ) {
    const text = escapeXmlText(rule.value);
    // The formula writes the text as the literal of a formula, where a quote inside it stands
    // twice: written once it would end the literal, and what follows the text would run as a formula.
    const literal = escapeXmlText(`"${rule.value.replace(/"/g, '""')}"`);
    const typeAndOp =
      rule.kind === 'textStartsWith'
        ? 'beginsWith'
        : rule.kind === 'textEndsWith'
          ? 'endsWith'
          : 'containsText';
    const formulaExpr =
      rule.kind === 'textStartsWith'
        ? `LEFT(${anchor},LEN(${literal}))=${literal}`
        : rule.kind === 'textEndsWith'
          ? `RIGHT(${anchor},LEN(${literal}))=${literal}`
          : `NOT(ISERROR(SEARCH(${literal},${anchor})))`;
    return (
      `<conditionalFormatting sqref="${sqref}">` +
      `<cfRule type="${typeAndOp}" dxfId="${dxfId}" priority="${priority}" operator="${typeAndOp}" text="${text}">` +
      `<formula>${formulaExpr}</formula>` +
      `</cfRule></conditionalFormatting>`
    );
  }
  const operator =
    rule.operator === 'greaterOrEqual'
      ? 'greaterThanOrEqual'
      : rule.operator === 'lessOrEqual'
        ? 'lessThanOrEqual'
        : rule.operator;
  // A text stands in quotes, the way a formula writes a text; bare it would name a cell.
  const value = escapeXmlText(ruleFormula(rule.value, renames));
  const value2 =
    rule.operator === 'between' && rule.value2
      ? `<formula>${escapeXmlText(ruleFormula(rule.value2, renames))}</formula>`
      : '';
  return (
    `<conditionalFormatting sqref="${sqref}">` +
    `<cfRule type="cellIs" dxfId="${dxfId}" priority="${priority}" operator="${operator}">` +
    `<formula>${value}</formula>${value2}` +
    `</cfRule></conditionalFormatting>`
  );
}

/** The operator of a custom filter as the file spells it; equal carries none. */
const XLSX_OPS: Partial<Record<FilterCriteriaOperator, string>> = {
  greaterThan: 'greaterThan',
  greaterOrEqual: 'greaterThanOrEqual',
  lessThan: 'lessThan',
  lessOrEqual: 'lessThanOrEqual',
  equal: '',
  notEqual: 'notEqual',
  beginsWith: 'beginsWith',
  endsWith: 'endsWith',
  contains: 'containsText',
};

/** The customFilters element of a criteria column; empty when nothing survives the write. */
function criteriaCustomFiltersXml(criteria: ColumnFilterCriteria): string {
  const kept = sanitizeCriteria(criteria)?.conditions ?? [];
  if (kept.length === 0) return '';
  const filters = kept
    .map((criterion) => {
      const operator = XLSX_OPS[criterion.op];
      const attr = operator ? ` operator="${operator}"` : '';
      return `<customFilter${attr} val="${escapeXmlText(criterion.value)}"/>`;
    })
    .join('');
  const and = criteria.join === 'or' ? ' and="0"' : '';
  return `<customFilters${and}>${filters}</customFilters>`;
}

/** The filter of a sheet as the worksheet part writes it. */
export function autoFilterXml(filter: AutoFilter): string {
  const ref = filterRangeRef(filter);
  const columns = filter.columns
    .map((column) => {
      const colId = column.col - filter.minCol;
      const custom = column.criteria ? criteriaCustomFiltersXml(column.criteria) : '';
      if (column.criteria) {
        return custom ? `<filterColumn colId="${colId}">${custom}</filterColumn>` : '';
      }
      const values = column.values
        .filter((value) => value !== '')
        .map((value) => `<filter val="${escapeXmlText(value)}"/>`)
        .join('');
      // The blank of a column is not a value of the list; the element says that it passes.
      const blank = column.values.includes('') ? ' blank="1"' : '';
      return `<filterColumn colId="${colId}"><filters${blank}>${values}</filters></filterColumn>`;
    })
    .join('');
  if (!columns) return `<autoFilter ref="${ref}"/>`;
  return `<autoFilter ref="${ref}">${columns}</autoFilter>`;
}

/**
 * A sheet without cells may close its `sheetData` in the opening tag; what goes between the
 * two needs the pair, so the element is written out open and closed.
 */
export function expandSheetData(xml: string): string {
  return xml.replace(/<sheetData\b([^>]*)\/>/, '<sheetData$1></sheetData>');
}

/**
 * Marks the rows the filter hides. The library leaves out a row without content, so a
 * hidden row of that kind is written in its place, in front of the first row behind it.
 */
export function hideXlsxRows(xml: string, hidden: Set<number>): string {
  if (hidden.size === 0) return xml;
  xml = expandSheetData(xml);
  const rows = [...xml.matchAll(/<row r="(\d+)"/g)];
  const written = new Set(rows.map((row) => Number(row[1])));
  const end = xml.indexOf('</sheetData>');
  const missing = [...hidden].filter((row) => !written.has(row + 1)).sort((a, b) => a - b);
  let cursor = 0;
  let added = 0;
  for (const row of missing) {
    while (cursor < rows.length && Number(rows[cursor][1]) < row + 1) cursor++;
    const next = (cursor < rows.length ? rows[cursor].index : end) + added;
    const tag = `<row r="${row + 1}" hidden="1"/>`;
    xml = xml.slice(0, next) + tag + xml.slice(next);
    added += tag.length;
  }
  return xml.replace(/<row r="(\d+)"([^>]*)>/g, (match, number: string, attrs: string) =>
    hidden.has(Number(number) - 1) && !/\bhidden="/.test(attrs)
      ? `<row r="${number}" hidden="1"${attrs}>`
      : match
  );
}

/**
 * Marks the columns hidden by hand. A col element covers a range of columns, so a range
 * that hides only some of them falls apart into the parts in front, the hidden ones and
 * the rest; the rest of the sheet keeps its widths. A sheet whose part holds no cols
 * block gets one in front of its cells, where the schema wants it.
 */
export function hideXlsxCols(xml: string, hidden: Set<number>): string {
  if (hidden.size === 0) return xml;
  const wanted = [...hidden].sort((a, b) => a - b);
  const block = /<cols\b[^>]*>([\s\S]*?)<\/cols>/.exec(xml);
  const entries: Array<{ min: number; max: number; attrs: string; isHidden: boolean }> = [];

  // A plain attrs run keeps the widths and drops the bounds and the visibility flag,
  // both of which every rebuilt entry names for itself.
  const plain = (attrs: string): string =>
    attrs
      .replace(/\s+min="\d+"/, '')
      .replace(/\s+max="\d+"/, '')
      .replace(/\s+hidden="[^"]*"/, '');

  const ranges: Array<{ min: number; max: number; attrs: string }> = [];
  for (const entry of (block?.[1] ?? '').matchAll(/<col\b([^>]*?)\/?>/g)) {
    const attrs = entry[1];
    const min = Number(getXmlAttr(attrs, 'min') ?? '1');
    const max = Number(getXmlAttr(attrs, 'max') ?? String(min));
    if (min >= 1 && max >= min) ranges.push({ min, max, attrs });
  }
  for (const range of ranges) {
    let start = range.min;
    let runHidden = hidden.has(start - 1);
    for (let col = range.min + 1; col <= range.max + 1; col++) {
      const state = col <= range.max ? hidden.has(col - 1) : !runHidden;
      if (state === runHidden) continue;
      entries.push({ min: start, max: col - 1, attrs: plain(range.attrs), isHidden: runHidden });
      start = col;
      runHidden = state;
    }
  }

  // A hidden column no entry of the file covers gets one of its own, run by run.
  let runStart = -1;
  let prev = -2;
  for (const index of wanted) {
    const covered = ranges.some((range) => index + 1 >= range.min && index + 1 <= range.max);
    if (covered) {
      if (runStart >= 0) {
        entries.push({ min: runStart + 1, max: prev + 1, attrs: '', isHidden: true });
        runStart = -1;
      }
    } else if (runStart < 0 || index !== prev + 1) {
      if (runStart >= 0) {
        entries.push({ min: runStart + 1, max: prev + 1, attrs: '', isHidden: true });
      }
      runStart = index;
    }
    prev = index;
  }
  if (runStart >= 0) {
    entries.push({ min: runStart + 1, max: prev + 1, attrs: '', isHidden: true });
  }

  const written = entries
    .sort((a, b) => a.min - b.min)
    .map(
      (entry) =>
        `<col min="${entry.min}" max="${entry.max}"${entry.attrs}` +
        `${entry.isHidden ? ' hidden="true"' : ''}/>`
    )
    .join('');
  const colsXml = `<cols>${written}</cols>`;
  if (block) return xml.slice(0, block.index) + colsXml + xml.slice(block.index + block[0].length);
  return xml.replace(/<sheetData\b/, () => `${colsXml}<sheetData`);
}

/** How many looks the styles part already holds. */
export function countDxfs(stylesXml: string): number {
  const block = /<dxfs\b[^>]*>([\s\S]*?)<\/dxfs>/.exec(stylesXml)?.[1] ?? '';
  return [...block.matchAll(/<dxf(?:\s[^>]*)?\/>|<dxf(?:\s[^>]*)?>[\s\S]*?<\/dxf>/g)].length;
}

/** Puts the looks behind the block's tag and keeps its count in step with them. */
export function putDxfs(xml: string, entries: string[]): string {
  if (entries.length === 0) return xml;
  const selfClosing = /<dxfs\b([^>]*)\/>/.exec(xml);
  if (selfClosing) {
    const attrs = selfClosing[1].replace(/\scount="\d+"/, '');
    return xml.replace(
      selfClosing[0],
      `<dxfs${attrs} count="${entries.length}">${entries.join('')}</dxfs>`
    );
  }
  const block = /<dxfs\b([^>]*)>([\s\S]*?)<\/dxfs>/.exec(xml);
  if (block) {
    const attrs = block[1].replace(/\scount="\d+"/, '');
    return xml.replace(
      block[0],
      `<dxfs${attrs} count="${countDxfs(xml) + entries.length}">${block[2]}${entries.join('')}</dxfs>`
    );
  }
  // A file without the block gets it in front of the table styles, where the schema wants it.
  return xml.replace(
    /<tableStyles\b/,
    (head) => `<dxfs count="${entries.length}">${entries.join('')}</dxfs>${head}`
  );
}

/** The place the rules of a sheet go: behind the cells and the merges, ahead of the rest. */
export function insertConditionalFormats(xml: string, block: string): string {
  if (!block) return xml;
  const afterMerges = /<\/mergeCells>/.exec(xml);
  if (afterMerges) {
    const at = afterMerges.index + afterMerges[0].length;
    return xml.slice(0, at) + block + xml.slice(at);
  }
  const markers = [
    '<dataValidations',
    '<hyperlinks',
    '<printOptions',
    '<pageMargins',
    '<pageSetup',
    '<headerFooter',
    '<rowBreaks',
    '<colBreaks',
    '<customProperties',
    '<cellWatches',
    '<ignoredErrors',
    '<drawing',
    '</worksheet>',
  ];
  let at = xml.length;
  for (const marker of markers) {
    const found = xml.indexOf(marker);
    if (found !== -1 && found < at) at = found;
  }
  return xml.slice(0, at) + block + xml.slice(at);
}
