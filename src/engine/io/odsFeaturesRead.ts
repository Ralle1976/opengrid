import * as XLSX from 'xlsx';
import type { AutoFilter, ConditionalFormatRule } from '../../types/grid';
import type { SheetChart } from '../../types/chart';
import type { PivotDefinition } from '../../types/pivot';
import type { ValidationRule } from '../../types/validation';
import { parseChartsXml } from './chartXml';
import { ImportError } from './errors';
import { parseOdsAutoFilter } from './odsFilterRead';
import { parseOdsConditionalFormats } from './odsRulesRead';
import { parseOdsProtection } from './odsProtection';
import { parseOdsValidations } from './odsValidationRead';
import { parsePivotXml } from './pivotXml';
import { getXmlAttr, parseOdfRepeat } from './xml';
import { MAX_COLUMNS, MAX_ROWS } from '../limits';

export { parseOdsAutoFilter } from './odsFilterRead';
export { parseOdsConditionalFormats } from './odsRulesRead';
/**
 * Reads the auto-filter, the rules of the cells, their validations and the protection
 * back out of an .ods. A file that cannot be read simply has none - the import never
 * fails because of them.
 */

/**
 * The rows and the columns every table of the content hides, keyed by the name of the
 * sheet. The format spells a hidden row "filter" when a filter hid it and "collapse"
 * when the user did; the grid reads both as hidden. Bands of equal rows or columns are
 * counted through their repeat counts, and a run is capped at the grid's limits.
 */
export function parseOdsHidden(
  contentXml: string
): Map<string, { rows: number[]; cols: number[] }> {
  const result = new Map<string, { rows: number[]; cols: number[] }>();
  const tableRe = /<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/g;
  let match: RegExpExecArray | null;
  while ((match = tableRe.exec(contentXml)) !== null) {
    const name = getXmlAttr(match[1], 'table:name');
    if (!name) continue;
    const rows: number[] = [];
    const cols: number[] = [];
    let rowCursor = 0;
    for (const row of match[2].matchAll(
      /<table:table-row\b([^>]*?)(?:\/>|>[\s\S]*?<\/table:table-row>)/g
    )) {
      if (rowCursor >= MAX_ROWS) break;
      const count = parseOdfRepeat(getXmlAttr(row[1], 'table:number-rows-repeated'));
      const visibility = getXmlAttr(row[1], 'table:visibility');
      if (visibility === 'filter' || visibility === 'collapse') {
        const end = Math.min(rowCursor + count, MAX_ROWS);
        for (let index = rowCursor; index < end; index++) rows.push(index);
      }
      rowCursor += count;
    }
    let colCursor = 0;
    for (const col of match[2].matchAll(
      /<table:table-column\b([^>]*?)(?:\/>|>[\s\S]*?<\/table:table-column>)/g
    )) {
      if (colCursor >= MAX_COLUMNS) break;
      const count = parseOdfRepeat(getXmlAttr(col[1], 'table:number-columns-repeated'));
      const visibility = getXmlAttr(col[1], 'table:visibility');
      if (visibility === 'collapse') {
        const end = Math.min(colCursor + count, MAX_COLUMNS);
        for (let index = colCursor; index < end; index++) cols.push(index);
      }
      colCursor += count;
    }
    if (rows.length > 0 || cols.length > 0) result.set(name, { rows, cols });
  }
  return result;
}

/**
 * The auto-filter, the rules of the cells, their validations and the protection of
 * every sheet of a package, keyed by the name of the sheet. A package that cannot be
 * read gives none of them.
 */
export function parseOdsFeatures(
  buffer: ArrayBuffer
): {
  filter: Map<string, AutoFilter>;
  rules: Map<string, ConditionalFormatRule[]>;
  charts: Map<string, SheetChart[]>;
  hiddenRows: Map<string, number[]>;
  hiddenCols: Map<string, number[]>;
  pivots: Map<string, PivotDefinition>;
  validations: Map<string, ValidationRule[]>;
  protected: Map<string, true>;
} {
  const filter = new Map<string, AutoFilter>();
  const rules = new Map<string, ConditionalFormatRule[]>();
  const charts = new Map<string, SheetChart[]>();
  const hiddenRows = new Map<string, number[]>();
  const hiddenCols = new Map<string, number[]>();
  const pivots = new Map<string, PivotDefinition>();
  const validations = new Map<string, ValidationRule[]>();
  const protected_ = new Map<string, true>();
  try {
    const cfb = XLSX.CFB.read(new Uint8Array(buffer), { type: 'array' });
    const read = (path: string): string | undefined => {
      const entry = XLSX.CFB.find(cfb, path);
      if (!entry?.content) return undefined;
      return new TextDecoder().decode(
        entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content)
      );
    };
    const contentXml = read('content.xml');
    if (!contentXml) return { filter, rules, charts, hiddenRows, hiddenCols, pivots, validations, protected: protected_ };
    const stylesXml = read('styles.xml') ?? '';
    for (const [name, value] of parseOdsAutoFilter(contentXml)) filter.set(name, value);
    for (const [name, value] of parseOdsConditionalFormats(contentXml, stylesXml)) rules.set(name, value);
    for (const [name, value] of parseOdsCharts(contentXml)) charts.set(name, value);
    for (const [name, value] of parseOdsPivots(contentXml)) pivots.set(name, value);
    for (const [name, value] of parseOdsHidden(contentXml)) {
      if (value.rows.length > 0) hiddenRows.set(name, value.rows);
      if (value.cols.length > 0) hiddenCols.set(name, value.cols);
    }
    for (const [name, value] of parseOdsValidations(contentXml)) validations.set(name, value);
    for (const table of contentXml.matchAll(/<table:table\b([^>]*)>/g)) {
      if (parseOdsProtection(table[1])) protected_.set(getXmlAttr(table[1], 'table:name') ?? '', true);
    }
  } catch (error) {
    if (error instanceof ImportError) throw error;
    // A package that cannot be read simply has none.
  }
  return { filter, rules, charts, hiddenRows, hiddenCols, pivots, validations, protected: protected_ };
}

/**
 * What the tables of the content hold in the namespace of this app, keyed by the name of
 * the sheet: a table stands for a sheet, in the order of the sheets.
 */
function ogOfTables<T>(contentXml: string, read: (body: string) => T | undefined): Map<string, T> {
  const result = new Map<string, T>();
  const tableRe = /<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/g;
  let match: RegExpExecArray | null;
  while ((match = tableRe.exec(contentXml)) !== null) {
    const name = getXmlAttr(match[1], 'table:name');
    const value = name ? read(match[2]) : undefined;
    if (name && value !== undefined) result.set(name, value);
  }
  return result;
}

/** The charts of every table of the content, keyed by the name of the sheet. */
function parseOdsCharts(contentXml: string): Map<string, SheetChart[]> {
  return ogOfTables(contentXml, (body) => {
    const charts = parseChartsXml(body);
    return charts.length > 0 ? charts : undefined;
  });
}

/** The pivot of every table of the content, keyed by the name of the sheet. */
function parseOdsPivots(contentXml: string): Map<string, PivotDefinition> {
  return ogOfTables(contentXml, parsePivotXml);
}
