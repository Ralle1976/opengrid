import * as XLSX from 'xlsx';
import type {
  AutoFilter,
  ConditionalFormatRule,
  PageSetup,
} from '../../types/grid';
import type { SheetChart } from '../../types/chart';
import type { PivotDefinition } from '../../types/pivot';
import { parseChartsXml } from './chartXml';
import { getXmlAttr } from './xml';
import { sheetPaths } from './xlsxStylesRead';
import { parseXlsxPageSetup, parseXlsxPrintAreas } from './xlsxPageSetup';
import { parsePivotXml } from './pivotXml';
import { DEFAULT_PAGE_SETUP } from '../pageSetup';
import { MAX_COLUMNS } from '../limits';
import { parseXlsxAutoFilter } from './xlsxFilterRead';
import { parseDxfs, parseXlsxConditionalFormats } from './xlsxRulesRead';
import { parseXlsxValidations } from './xlsxValidation';
import type { ValidationRule } from '../../types/validation';

export { parseXlsxAutoFilter } from './xlsxFilterRead';
export { parseDxfs, parseXlsxConditionalFormats } from './xlsxRulesRead';

/**
 * Reads the features of the sheets back out of an .xlsx that the library leaves out. A
 * file that cannot be read simply has none of them - the import never fails because of them.
 * The filter and the rules live in xlsxFilterRead.ts and xlsxRulesRead.ts beside this
 * file; this file keeps the hidden rows and columns and walks the package.
 */

/**
 * The rows and the columns a worksheet part hides: a row carries hidden="1", a column
 * entry covers a range through min and max, and every column of a hidden range counts.
 * A range wider than the grid holds is capped at its column limit.
 */
export function parseXlsxHidden(sheetXml: string): { rows: number[]; cols: number[] } {
  const rows: number[] = [];
  const cols: number[] = [];
  for (const match of sheetXml.matchAll(/<row\b([^>]*)>/g)) {
    const hidden = getXmlAttr(match[1], 'hidden');
    if (hidden !== '1' && hidden !== 'true') continue;
    const r = Number(getXmlAttr(match[1], 'r') ?? '0');
    if (r >= 1) rows.push(r - 1);
  }
  const block = /<cols\b[^>]*>([\s\S]*?)<\/cols>/.exec(sheetXml)?.[1] ?? '';
  for (const entry of block.matchAll(/<col\b([^>]*?)\/?>/g)) {
    const hidden = getXmlAttr(entry[1], 'hidden');
    if (hidden !== '1' && hidden !== 'true') continue;
    const min = Math.max(Number(getXmlAttr(entry[1], 'min') ?? '1'), 1);
    const max = Math.min(Number(getXmlAttr(entry[1], 'max') ?? String(min)), MAX_COLUMNS);
    for (let col = min; col <= max; col++) cols.push(col - 1);
  }
  return { rows, cols };
}

/**
 * Reads the frozen pane counts out of an .xlsx worksheet part. Only panes with
 * `state="frozen"` or `"frozenSplit"` count; plain split views are ignored.
 */
export function parseXlsxFreeze(sheetXml: string): { rows: number; cols: number } | undefined {
  const views = /<sheetViews\b[^>]*>([\s\S]*?)<\/sheetViews>/.exec(sheetXml)?.[1] ?? sheetXml;
  const pane = /<pane\b([^>]*?)\/?>/.exec(views);
  if (!pane) return undefined;
  const state = getXmlAttr(pane[1], 'state');
  if (state !== 'frozen' && state !== 'frozenSplit') return undefined;
  const count = (value: string | undefined): number => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  };
  const rows = count(getXmlAttr(pane[1], 'ySplit'));
  const cols = count(getXmlAttr(pane[1], 'xSplit'));
  return rows > 0 || cols > 0 ? { rows, cols } : undefined;
}

/**
 * The auto-filter and the rules of every sheet of a package, keyed by the name of the
 * sheet. A package that cannot be read gives neither.
 */
export function parseXlsxFeatures(
  bytes: Uint8Array<ArrayBuffer>
): {
  filter: Map<string, AutoFilter>;
  rules: Map<string, ConditionalFormatRule[]>;
  charts: Map<string, SheetChart[]>;
  freeze: Map<string, { rows: number; cols: number }>;
  hiddenRows: Map<string, number[]>;
  hiddenCols: Map<string, number[]>;
  pageSetup: Map<string, PageSetup>;
  pivots: Map<string, PivotDefinition>;
  /** The validation rules of the cells, keyed by the name of the sheet. */
  validations: Map<string, ValidationRule[]>;
  /** The sheets whose lock is on. */
  protected: Map<string, true>;
} {
  const filter = new Map<string, AutoFilter>();
  const rules = new Map<string, ConditionalFormatRule[]>();
  const charts = new Map<string, SheetChart[]>();
  const freeze = new Map<string, { rows: number; cols: number }>();
  const hiddenRows = new Map<string, number[]>();
  const hiddenCols = new Map<string, number[]>();
  const pageSetup = new Map<string, PageSetup>();
  const pivots = new Map<string, PivotDefinition>();
  const validations = new Map<string, ValidationRule[]>();
  const protectedSheets = new Map<string, true>();
  try {
    const cfb = XLSX.CFB.read(bytes, { type: 'array' });
    const read = (path: string): string | null => {
      const index = cfb.FullPaths.findIndex(
        (fullPath: string) => fullPath.replace(/^Root Entry\//, '') === path
      );
      if (index === -1) return null;
      const entry = cfb.FileIndex[index];
      if (!entry?.content) return null;
      return new TextDecoder().decode(
        entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content)
      );
    };

    const stylesXml = read('xl/styles.xml');
    const looks = stylesXml ? parseDxfs(stylesXml) : [];
    const areas = parseXlsxPrintAreas(read('xl/workbook.xml') ?? '');

    sheetPaths(read).forEach(([name, path], index) => {
      const sheetXml = read(path);
      if (!sheetXml) return;
      const autoFilter = parseXlsxAutoFilter(sheetXml);
      if (autoFilter) filter.set(name, autoFilter);
      const sheetRules = parseXlsxConditionalFormats(sheetXml, looks);
      if (sheetRules.length > 0) rules.set(name, sheetRules);
      const sheetCharts = parseChartsXml(sheetXml);
      if (sheetCharts.length > 0) charts.set(name, sheetCharts);
      const sheetFreeze = parseXlsxFreeze(sheetXml);
      if (sheetFreeze) freeze.set(name, sheetFreeze);
      const hidden = parseXlsxHidden(sheetXml);
      if (hidden.rows.length > 0) hiddenRows.set(name, hidden.rows);
      if (hidden.cols.length > 0) hiddenCols.set(name, hidden.cols);
      const page = parseXlsxPageSetup(sheetXml);
      const area = areas.get(index);
      if (page || area) {
        // An Excel sheet with only a print area and no <pageSetup> prints upright (portrait), not landscape.
        pageSetup.set(name, { ...(page ?? { ...DEFAULT_PAGE_SETUP, orientation: 'portrait' }), ...(area ? { area } : {}) });
      }
      const pivot = parsePivotXml(sheetXml);
      if (pivot) pivots.set(name, pivot);
      // The rules that hold the cells, and the lock of the sheet, stand in the same part.
      const sheetValidations = parseXlsxValidations(sheetXml);
      if (sheetValidations.length > 0) validations.set(name, sheetValidations);
      if (/<sheetProtection\b[^>]*\ssheet="(?:1|true)"/.test(sheetXml)) protectedSheets.set(name, true);
    });
  } catch {
    // A package that cannot be read simply has neither.
  }
  return {
    filter,
    rules,
    charts,
    freeze,
    hiddenRows,
    hiddenCols,
    pageSetup,
    pivots,
    validations,
    protected: protectedSheets,
  };
}
