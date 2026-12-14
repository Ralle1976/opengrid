import { formatCellRef } from '../address';
import { sanitizeCriteria } from '../filterCriteria';
import { ruleFormula } from './ruleLiteral';
import { ruleUsesDxf } from './xlsxFeatureXml';
import type { AutoFilter, ConditionalFormatRule, FilterCriteriaOperator } from '../../types/grid';
import { escapeXmlText, getXmlAttr } from './xml';

/**
 * The auto-filter and the conditional formatting of a sheet as the parts of an .ods
 * spell them: the database range of the filter and the rules of the cells in content.xml,
 * the looks the rules paint as named cell styles in styles.xml. OpenDocument has no
 * standard for conditional formatting, so the rules travel in the extension namespace
 * LibreOffice reads and writes - the same way the reference spreadsheet keeps them.
 */

/** The name of a sheet as the format names it; a name with a space is quoted. */
function sheetRef(name: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`;
}

/** The range of the filter as the format spells it: "Data.A1:Data.C10". */
export function odsRangeRef(
  sheetName: string,
  minRow: number,
  minCol: number,
  maxRow: number,
  maxCol: number
): string {
  const sheet = sheetRef(sheetName);
  return `${sheet}.${formatCellRef(minRow, minCol)}:${sheet}.${formatCellRef(maxRow, maxCol)}`;
}

function escapeOdsString(value: string): string {
  // A quote and a backslash are the two characters the reader has to take apart again,
  // so both are escaped - the reader undoes exactly this.
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/** The condition of a rule as the format spells it: ">100", "between(1,5)" or "=&quot;open&quot;". */
export function odsConditionValue(rule: ConditionalFormatRule): string {
  if (rule.kind === 'textContains') {
    return `contains-text("${escapeOdsString(rule.value)}")`;
  }
  if (rule.kind === 'textStartsWith') {
    return `begins-with("${escapeOdsString(rule.value)}")`;
  }
  if (rule.kind === 'textEndsWith') {
    return `ends-with("${escapeOdsString(rule.value)}")`;
  }
  if (rule.kind === 'duplicateValues') return 'duplicate';
  if (rule.kind === 'uniqueValues') return 'unique';
  if (rule.operator === 'between') {
    return `between(${ruleFormula(rule.value)},${ruleFormula(rule.value2 ?? '')})`;
  }
  const operator =
    rule.operator === 'greaterOrEqual'
      ? '>='
      : rule.operator === 'lessOrEqual'
        ? '<='
        : rule.operator === 'greaterThan'
          ? '>'
          : rule.operator === 'lessThan'
            ? '<'
            : rule.operator === 'notEqual'
              ? '!='
              : '=';
  // A text stands in quotes, the way a formula writes a text; bare it would name a cell.
  return `${operator}${ruleFormula(rule.value)}`;
}

/**
 * The filter of a table as the format spells it. The conditions stand side by side and
 * name the field they belong to; a reader groups them by that field, which is how a
 * column with several values that pass is written down.
 */
/** The comparisons of a custom filter as the format spells them. */
const ODS_OPS: Partial<Record<FilterCriteriaOperator, string>> = {
  greaterThan: '>',
  greaterOrEqual: '>=',
  lessThan: '<',
  lessOrEqual: '<=',
  equal: '=',
  notEqual: '!=',
};

export function odsDatabaseRangeXml(
  sheetName: string,
  filter: AutoFilter,
  rangeIndex = 0
): string {
  const conditions = filter.columns
    .map((column) => {
      const field = column.col - filter.minCol;
      // A column narrowed by its conditions carries them as comparisons; the vocabulary
      // of the format has no "begins with" and its kin, so such a column travels open.
      if (column.criteria) {
        const criteria = sanitizeCriteria(column.criteria);
        if (!criteria || !criteria.conditions.every((criterion) => criterion.op in ODS_OPS)) return '';
        const written = criteria.conditions
          .map(
            (criterion) =>
              `<table:filter-condition table:value="${escapeXmlText(criterion.value)}" ` +
              `table:operator="${escapeXmlText(ODS_OPS[criterion.op] ?? '')}" table:field-number="${field}"/>`
          )
          .join('');
        // Two conditions joined by "or" stand in a group of their own; "and" is what
        // the filter's own group already joins them with.
        return criteria.join === 'or' && criteria.conditions.length === 2
          ? `<table:filter-or>${written}</table:filter-or>`
          : written;
      }
      // A column with several values that pass carries them as a set, the way the
      // reference spreadsheet writes them down.
      if (column.values.length <= 1) {
        const value = column.values[0];
        if (value === undefined) return '';
        return `<table:filter-condition table:value="${escapeXmlText(value)}" table:operator="=" table:field-number="${field}"/>`;
      }
      const items = column.values
        .map((value) => `<table:filter-set-item table:value="${escapeXmlText(value)}"/>`)
        .join('');
      return (
        `<table:filter-condition table:value="${escapeXmlText(column.values[0])}" table:operator="=" ` +
        `table:field-number="${field}">${items}</table:filter-condition>`
      );
    })
    .join('');
  const filterBlock = conditions
    ? `<table:filter><table:filter-and>${conditions}</table:filter-and></table:filter>`
    : '';
  // The name of a database range is its identifier in the package, so every sheet needs
  // one of its own. The sheet's name goes into the address, and a name may hold a "&" or
  // a quote, so the address is escaped the way any other attribute value is.
  return (
    `<table:database-range table:name="__Anonymous_Sheet_DB__${rangeIndex}" ` +
    `table:target-range-address="${escapeXmlText(odsRangeRef(sheetName, filter.minRow, filter.minCol, filter.maxRow, filter.maxCol))}" ` +
    `table:display-filter-buttons="true">${filterBlock}</table:database-range>`
  );
}

/**
 * Marks the rows hidden. A row the filter took out carries the visibility "filter",
 * which is how the format says that a filter and not the user hid it; one hidden by
 * hand carries "collapse". The library writes empty rows as one band of equal rows; a
 * band that hides some of them falls apart into the rows in front, the hidden one and
 * the rest.
 */
export function hideFilteredRows(
  tableBody: string,
  hiddenRows: Set<number>,
  visibility: 'filter' | 'collapse' = 'filter'
): string {
  if (hiddenRows.size === 0) return tableBody;
  // The rows come in order, so the hidden ones are walked once and not per band again.
  const wanted = [...hiddenRows].sort((a, b) => a - b);
  let next = 0;
  let rowCursor = 0;
  return tableBody.replace(
    /<table:table-row\b([^>]*?)(\/>|>([\s\S]*?)<\/table:table-row>)/g,
    (match, attrs: string, close: string, body: string) => {
      const at = rowCursor;
      rowCursor += Number(getXmlAttr(attrs, 'table:number-rows-repeated') ?? '1') || 1;
      while (wanted[next] < at) next++;
      // A row the file already hides stays as it is.
      if (getXmlAttr(attrs, 'table:visibility')) return match;
      let last = next;
      while (wanted[last] < rowCursor) last++;
      if (last === next) return match;
      const plain = attrs.replace(/\s*table:number-rows-repeated="\d+"/, '');
      // Every part of the band is a row of its own and carries the cells of the band.
      const row = (count: number, hidden: boolean): string =>
        `<table:table-row${count > 1 ? ` table:number-rows-repeated="${count}"` : ''}${plain}` +
        `${hidden ? ` table:visibility="${visibility}"` : ''}` +
        `${close === '/>' ? close : `>${body}</table:table-row>`}`;
      const parts: string[] = [];
      let shown = at;
      for (let index = next; index < last; index++) {
        if (wanted[index] > shown) parts.push(row(wanted[index] - shown, false));
        parts.push(row(1, true));
        shown = wanted[index] + 1;
      }
      if (shown < rowCursor) parts.push(row(rowCursor - shown, false));
      next = last;
      return parts.join('');
    }
  );
}

/**
 * Marks the columns hidden by hand, which the format spells with the visibility
 * "collapse". A column entry covers a band of equal columns through its repeat count;
 * a band that hides some of them falls apart into the columns in front, the hidden
 * ones and the rest. A table that declares no columns of its own gets the runs of the
 * sheet's width written in front of its rows, where the format wants them. An entry
 * that carries a visibility already stays as it is.
 */
export function hideOdsColumns(
  tableBody: string,
  hiddenCols: Set<number>,
  columns: number
): string {
  if (hiddenCols.size === 0) return tableBody;
  if (!/<table:table-column\b/.test(tableBody)) {
    // The runs of the sheet's width: a visible stretch and a collapsed one in turn.
    const entry = (count: number, hidden: boolean): string =>
      `<table:table-column${count > 1 ? ` table:number-columns-repeated="${count}"` : ''}` +
      `${hidden ? ' table:visibility="collapse"' : ''}/>`;
    const parts: string[] = [];
    let start = 0;
    let runHidden = hiddenCols.has(0);
    for (let col = 1; col <= columns; col++) {
      const state = col < columns ? hiddenCols.has(col) : !runHidden;
      if (state === runHidden) continue;
      parts.push(entry(col - start, runHidden));
      start = col;
      runHidden = state;
    }
    const rows = /<table:table-row\b/.exec(tableBody);
    const at = rows ? rows.index : 0;
    return tableBody.slice(0, at) + parts.join('') + tableBody.slice(at);
  }
  // The columns come in order, so the hidden ones are walked once and not per band again.
  const wanted = [...hiddenCols].sort((a, b) => a - b);
  let next = 0;
  let colCursor = 0;
  return tableBody.replace(
    /<table:table-column\b([^>]*?)(\/>|>([\s\S]*?)<\/table:table-column>)/g,
    (match, attrs: string, close: string, body: string) => {
      const at = colCursor;
      colCursor += Number(getXmlAttr(attrs, 'table:number-columns-repeated') ?? '1') || 1;
      while (wanted[next] < at) next++;
      // A column the file already hides stays as it is.
      if (getXmlAttr(attrs, 'table:visibility')) return match;
      let last = next;
      while (wanted[last] < colCursor) last++;
      if (last === next) return match;
      const plain = attrs.replace(/\s*table:number-columns-repeated="\d+"/, '');
      // Every part of the band is a column of its own and carries the rest of the band.
      const column = (count: number, hidden: boolean): string =>
        `<table:table-column${count > 1 ? ` table:number-columns-repeated="${count}"` : ''}${plain}` +
        `${hidden ? ' table:visibility="collapse"' : ''}` +
        `${close === '/>' ? close : `>${body}</table:table-column>`}`;
      const parts: string[] = [];
      let shown = at;
      for (let index = next; index < last; index++) {
        if (wanted[index] > shown) parts.push(column(wanted[index] - shown, false));
        parts.push(column(1, true));
        shown = wanted[index] + 1;
      }
      if (shown < colCursor) parts.push(column(colCursor - shown, false));
      next = last;
      return parts.join('');
    }
  );
}

/** The name the look of a rule gets; the names avoid the ones the format reserves. */
export function odsStyleNameOf(index: number): string {
  return `OpenGridCond${index + 1}`;
}

/** The look of a rule as a named cell style of the format. */
export function odsStyleXml(name: string, rule: ConditionalFormatRule): string {
  const cellProps = rule.fillColor
    ? `<style:table-cell-properties fo:background-color="#${rule.fillColor.toLowerCase()}"/>`
    : '';
  const textProps = [
    rule.bold ? 'fo:font-weight="bold"' : '',
    rule.fontColor ? `fo:color="#${rule.fontColor.toLowerCase()}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const text = textProps ? `<style:text-properties ${textProps}/>` : '';
  return (
    `<style:style style:name="${name}" style:display-name="${name}" style:family="table-cell" ` +
    `style:parent-style-name="Default">${cellProps}${text}</style:style>`
  );
}

/** The rules of a table as the format spells them. */
export function odsConditionalFormatsXml(
  sheetName: string,
  rules: ConditionalFormatRule[],
  firstIndex = 0
): string {
  let dxfAt = firstIndex;
  const blocks = rules
    .map((rule) => {
      const target = escapeXmlText(
        odsRangeRef(sheetName, rule.minRow, rule.minCol, rule.maxRow, rule.maxCol)
      );
      if (rule.kind === 'colorScale' && rule.minColor && rule.maxColor) {
        return (
          `<calcext:conditional-format calcext:target-range-address="${target}">` +
          `<calcext:color-scale>` +
          `<calcext:color-scale-entry calcext:type="minimum" calcext:color="#${rule.minColor.toLowerCase()}"/>` +
          `<calcext:color-scale-entry calcext:type="maximum" calcext:color="#${rule.maxColor.toLowerCase()}"/>` +
          `</calcext:color-scale></calcext:conditional-format>`
        );
      }
      if (rule.kind === 'dataBar' && rule.barColor) {
        const hex = `#${rule.barColor.toLowerCase()}`;
        return (
          `<calcext:conditional-format calcext:target-range-address="${target}">` +
          `<calcext:data-bar calcext:positive-color="${hex}" calcext:color="${hex}">` +
          `<calcext:formatting-entry calcext:type="minimum"/>` +
          `<calcext:formatting-entry calcext:type="maximum"/>` +
          `</calcext:data-bar></calcext:conditional-format>`
        );
      }
      if (!ruleUsesDxf(rule)) return '';
      const styleName = odsStyleNameOf(dxfAt);
      dxfAt += 1;
      const base = escapeXmlText(
        `${sheetRef(sheetName)}.${formatCellRef(rule.minRow, rule.minCol)}`
      );
      return (
        `<calcext:conditional-format calcext:target-range-address="${target}">` +
        `<calcext:condition calcext:apply-style-name="${styleName}" ` +
        `calcext:value="${escapeXmlText(odsConditionValue(rule))}" ` +
        `calcext:base-cell-address="${base}"/>` +
        `</calcext:conditional-format>`
      );
    })
    .join('');
  if (!blocks) return '';
  return `<calcext:conditional-formats>${blocks}</calcext:conditional-formats>`;
}
