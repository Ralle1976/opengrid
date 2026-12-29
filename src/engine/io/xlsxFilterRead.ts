// The auto-filter of an .xlsx worksheet part, read back out of the file: the range,
// the list values with their blank, and the conditions of a custom filter.

import type {
  AutoFilter,
  ColumnFilterCriteria,
  FilterCriteriaOperator,
  FilterCriterion,
} from '../../types/grid';
import { decodeXmlEntities, getXmlAttr } from './xml';
import { sanitizeCriteria } from '../filterCriteria';

/** A range as the file spells it, "A1:C10", turned back into the bounds of the grid. */
export function parseRangeRef(ref: string | undefined): { minRow: number; maxRow: number; minCol: number; maxCol: number } | undefined {
  if (!ref) return undefined;
  const [start, end] = ref.split(':');
  const parse = (address: string): { row: number; col: number } | undefined => {
    const m = /^([A-Za-z]+)(\d+)$/.exec(address.trim());
    if (!m) return undefined;
    let col = 0;
    for (const letter of m[1].toUpperCase()) col = col * 26 + (letter.charCodeAt(0) - 64);
    return { row: Number(m[2]) - 1, col: col - 1 };
  };
  const from = parse(start);
  if (!from) return undefined;
  const to = parse(end ?? start) ?? from;
  return {
    minRow: Math.min(from.row, to.row),
    maxRow: Math.max(from.row, to.row),
    minCol: Math.min(from.col, to.col),
    maxCol: Math.max(from.col, to.col),
  };
}

/** The auto-filter of a worksheet part. */
export function parseXlsxAutoFilter(sheetXml: string): AutoFilter | undefined {
  const block = /<autoFilter\b([^>]*)>([\s\S]*?)<\/autoFilter>/.exec(sheetXml);
  const selfClosing = /<autoFilter\b([^>]*)\/>/.exec(sheetXml);
  const attrs = block?.[1] ?? selfClosing?.[1];
  if (!attrs) return undefined;
  const bounds = parseRangeRef(getXmlAttr(attrs, 'ref'));
  if (!bounds) return undefined;
  const columns: AutoFilter['columns'] = [];
  // A column that says nothing closes itself; its attributes are not the opening of the column behind it.
  for (const match of (block?.[2] ?? '').matchAll(/<filterColumn\b([^>]*?)(?:\/>|>([\s\S]*?)<\/filterColumn>)/g)) {
    const body = match[2] ?? '';
    const colId = Number(getXmlAttr(match[1], 'colId') ?? '0');
    const col = bounds.minCol + (Number.isFinite(colId) ? colId : 0);
    // A custom filter narrows by its conditions; an unknown comparison leaves the column open.
    const custom = /<customFilters\b([^>]*?)(?:\/>|>([\s\S]*?)<\/customFilters>)/.exec(body);
    if (custom) {
      const criteria = parseCustomFilters(custom[1], custom[2] ?? '');
      if (criteria) columns.push({ col, values: [], criteria });
      continue;
    }
    const filters = /<filters\b([^>]*)\/?>/.exec(body);
    if (!filters) continue;
    const values = [...body.matchAll(/<filter\b[^>]*val="([^"]*)"[^>]*\/?>/g)].map((value) =>
      decodeXmlEntities(value[1])
    );
    // The blank of a column passes through its own attribute; the grid knows it as the empty text.
    if (getXmlAttr(filters[1], 'blank') === '1') values.push('');
    columns.push({ col, values });
  }
  return { ...bounds, columns };
}

/** The internal operator behind the file's custom-filter spelling. */
const FROM_XLSX_OPS: Record<string, FilterCriteriaOperator> = {
  greaterThan: 'greaterThan',
  greaterThanOrEqual: 'greaterOrEqual',
  lessThan: 'lessThan',
  lessThanOrEqual: 'lessOrEqual',
  notEqual: 'notEqual',
  beginsWith: 'beginsWith',
  endsWith: 'endsWith',
  containsText: 'contains',
};

/** The conditions of a customFilters element; undefined leaves the column open. */
function parseCustomFilters(attrs: string, body: string): ColumnFilterCriteria | undefined {
  const conditions: FilterCriterion[] = [];
  for (const match of body.matchAll(/<customFilter\b([^>]*?)\/?>/g)) {
    const operator = getXmlAttr(match[1], 'operator');
    const op = !operator ? 'equal' : FROM_XLSX_OPS[operator];
    if (!op) return undefined;
    conditions.push({ op, value: decodeXmlEntities(getXmlAttr(match[1], 'val') ?? '') });
  }
  if (conditions.length === 0) return undefined;
  return sanitizeCriteria({
    join: getXmlAttr(attrs, 'and') === '0' ? 'or' : 'and',
    conditions,
  });
}
