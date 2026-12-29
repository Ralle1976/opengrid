import { sanitizeCriteria } from '../filterCriteria';
import type {
  AutoFilter,
  FilterCriteriaOperator,
  FilterCriterion,
} from '../../types/grid';
import { decodeXmlEntities, getXmlAttr } from './xml';

/**
 * The auto-filter of an .ods, read back for every sheet that has one.
 */
/** A range as the format spells it, "Data.A1:Data.C10", turned back into the grid's bounds. */
export function parseOdsRangeRef(
  ref: string | undefined
): { sheet: string; minRow: number; maxRow: number; minCol: number; maxCol: number } | undefined {
  if (!ref) return undefined;
  const [from, to] = ref.split(':');
  const parse = (part: string): { sheet: string; row: number; col: number } | undefined => {
    const m = /^(?:'((?:[^']|'')+)'|([^'.]+))\.\$?([A-Za-z]+)\$?(\d+)$/.exec(part.trim());
    if (!m) return undefined;
    const sheet = (m[1] ?? m[2] ?? '').replace(/''/g, "'");
    let col = 0;
    for (const letter of m[3].toUpperCase()) col = col * 26 + (letter.charCodeAt(0) - 64);
    return { sheet, row: Number(m[4]) - 1, col: col - 1 };
  };
  const start = parse(from);
  if (!start) return undefined;
  const end = parse(to ?? from) ?? start;
  return {
    sheet: start.sheet,
    minRow: Math.min(start.row, end.row),
    maxRow: Math.max(start.row, end.row),
    minCol: Math.min(start.col, end.col),
    maxCol: Math.max(start.col, end.col),
  };
}


/** The internal comparisons behind the format's operators. */
const ODS_TO_OPS: Record<string, FilterCriteriaOperator> = {
  '=': 'equal',
  '!=': 'notEqual',
  '<': 'lessThan',
  '<=': 'lessOrEqual',
  '>': 'greaterThan',
  '>=': 'greaterOrEqual',
};

/**
 * The filter of the package, for every sheet that has one. Only a database range that
 * shows its filter buttons is an auto-filter; the others are ranges a user named for
 * sorting or for a filter of their own, and the grid has no counterpart for them.
 */
export function parseOdsAutoFilter(contentXml: string): Map<string, AutoFilter> {
  const result = new Map<string, AutoFilter>();
  // A range that says nothing of its conditions closes itself; its attributes are not the opening of the range behind it.
  const blockRe = /<table:database-range\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:database-range>)/g;
  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(contentXml)) !== null) {
    if (getXmlAttr(match[1], 'table:display-filter-buttons') !== 'true') continue;
    const bounds = parseOdsRangeRef(getXmlAttr(match[1], 'table:target-range-address'));
    if (!bounds) continue;
    // The conditions of the filter, kept in the order the XML holds them and marked
    // with whether they stand in an or-group of their own.
    const raw: Array<{ field: number; op: string | undefined; value: string | undefined; items: string[]; inOr: boolean }> = [];
    const scan = (xml: string, inOr: boolean): void => {
      // An attribute value may hold a bare ">" ("&gt;=" is spelled either way in the
      // wild), so the attribute run stops at a ">" outside of quotes, not at the first one.
      const conditionRe =
        /<table:filter-condition\b((?:[^>"]|"[^"]*")*?)(?:\/>|>([\s\S]*?)<\/table:filter-condition>)/g;
      let condition: RegExpExecArray | null;
      while ((condition = conditionRe.exec(xml)) !== null) {
        const field = Number(getXmlAttr(condition[1], 'table:field-number') ?? '-1');
        if (!Number.isInteger(field) || field < 0) continue;
        const items = [...(condition[2] ?? '').matchAll(/<table:filter-set-item\b[^>]*value="([^"]*)"/g)].map(
          (item) => decodeXmlEntities(item[1])
        );
        raw.push({
          field,
          op: decodeXmlEntities(getXmlAttr(condition[1], 'table:operator') ?? ''),
          value: getXmlAttr(condition[1], 'table:value'),
          items,
          inOr,
        });
      }
    };
    // The or-groups first: the conditions they hold count as joined by "or".
    const orless = (match[2] ?? '').replace(/<table:filter-or\b[^>]*>[\s\S]*?<\/table:filter-or>/g, (group) => {
      scan(group, true);
      return '';
    });
    scan(orless, false);
    const fields = new Map<number, typeof raw>();
    for (const entry of raw) {
      const list = fields.get(entry.field) ?? [];
      fields.set(entry.field, list);
      list.push(entry);
    }
    const columns: AutoFilter['columns'] = [];
    for (const [field, entries] of fields) {
      // A column narrowed by its comparisons: an unknown comparison leaves it open.
      const comparable = entries.filter((entry) => entry.op && entry.op !== '=' && entry.op !== 'empty');
      if (comparable.length > 0) {
        const conditions: FilterCriterion[] = [];
        for (const entry of comparable) {
          const op = ODS_TO_OPS[entry.op as string];
          if (!op) {
            conditions.length = 0;
            break;
          }
          conditions.push({ op, value: decodeXmlEntities(entry.value ?? '') });
        }
        if (conditions.length > 0) {
          const joinedByOr = comparable.length >= 2 && comparable.every((entry) => entry.inOr);
          const criteria = sanitizeCriteria({ join: joinedByOr ? 'or' : 'and', conditions });
          if (criteria) columns.push({ col: bounds.minCol + field, values: [], criteria });
        }
        continue;
      }
      // The values that pass: the conditions that name them and the blank of its own.
      const list: string[] = [];
      for (const entry of entries) {
        if (entry.op === 'empty') {
          list.push('');
          continue;
        }
        if (entry.op !== '=') continue;
        if (entry.items.length === 0 && entry.value === undefined) continue;
        list.push(...(entry.items.length > 0 ? entry.items : [entry.value as string]));
      }
      if (list.length > 0) columns.push({ col: bounds.minCol + field, values: list });
    }
    columns.sort((a, b) => a.col - b.col);
    result.set(bounds.sheet, {
      minRow: bounds.minRow,
      maxRow: bounds.maxRow,
      minCol: bounds.minCol,
      maxCol: bounds.maxCol,
      columns,
    });
  }
  return result;
}
