import * as XLSX from 'xlsx';
import { hiddenRowsOf } from '../autofilter';
import type { ConditionalFormatRule, SheetMeta } from '../../types/grid';
import type { WorkbookEngine } from '../workbookEngine';
import { fileSheets } from './fileNames';
import {
  autoFilterXml,
  cfRuleXml,
  countDxfs,
  dxfXml,
  expandSheetData,
  hideXlsxCols,
  hideXlsxRows,
  insertConditionalFormats,
  putDxfs,
  ruleUsesDxf,
} from './xlsxFeatureXml';
import { insertChartsXlsx } from './chartXml';

/**
 * Puts the two sheet features into the parts of an .xlsx. Neither is written by the
 * library, so the package is opened, the parts are rewritten and the package is closed
 * again.
 */

/** Whether a sheet holds rows or columns the user hid by hand. */
const hidesByHand = (sheet: SheetMeta): boolean =>
  (sheet.hiddenRows?.length ?? 0) > 0 || (sheet.hiddenCols?.length ?? 0) > 0;

const decodeEntry = (content: ArrayBuffer | Uint8Array): string =>
  new TextDecoder().decode(content instanceof Uint8Array ? content : new Uint8Array(content));

/** Writes an entry back into the package. */
function putPart(entry: any, xml: string): void {
  const encoded = new TextEncoder().encode(xml);
  entry.content = encoded;
  entry.size = encoded.length;
}

/**
 * Opens the package of a file for a rewrite. The edit answers false when it changed
 * nothing; a package that resists the rewrite keeps its bytes.
 */
export function rewritePackage(
  bytes: Uint8Array<ArrayBuffer>,
  edit: (part: (path: string) => any, write: typeof putPart) => boolean
): Uint8Array<ArrayBuffer> {
  try {
    const cfb = XLSX.CFB.read(bytes, { type: 'array' });
    const part = (path: string): any => {
      const index = cfb.FullPaths.findIndex(
        (fullPath: string) => fullPath.replace(/^Root Entry\//, '') === path
      );
      return index === -1 ? null : cfb.FileIndex[index];
    };
    if (!edit(part, putPart)) return bytes;
    return new Uint8Array(XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip' }));
  } catch {
    return bytes;
  }
}

/**
 * Puts the auto-filter of every sheet into the .xlsx: the criteria of the columns and
 * the rows the filter hides. The rows and the columns hidden by hand travel along, so
 * the file looks like the screen whether or not a filter is set.
 */
export function injectXlsxAutoFilter(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  if (!sheets.some((sheet) => sheet.filter || hidesByHand(sheet))) return bytes;
  return rewritePackage(bytes, (part, write) => {
    let written = 0;
    sheets.forEach((sheet, index) => {
      const filter = sheet.filter;
      const manualRows = sheet.hiddenRows ?? [];
      const manualCols = sheet.hiddenCols ?? [];
      if (!filter && manualRows.length === 0 && manualCols.length === 0) return;
      const entry = part(`xl/worksheets/sheet${index + 1}.xml`);
      if (!entry?.content) return;

      const xml = decodeEntry(entry.content);
      let patched = xml;
      if (filter) {
        // The library writes the range of the filter; the criteria go into it. The element
        // carries the values a user typed, and a replacement string would read a "$&" or a
        // "$'" in one of them as a pattern of its own - so the element is handed over as a
        // function's result, which is taken as it is.
        const element = autoFilterXml(filter);
        if (/<autoFilter\b[^>]*\/>/.test(patched)) {
          patched = patched.replace(/<autoFilter\b[^>]*\/>/, () => element);
        } else if (/<autoFilter\b[^>]*>/.test(patched)) {
          patched = patched.replace(/<autoFilter\b[^>]*>[\s\S]*?<\/autoFilter>/, () => element);
        } else {
          // A sheet without cells closes its `sheetData` in the opening tag, which is opened here first.
          patched = expandSheetData(patched).replace('</sheetData>', () => `</sheetData>${element}`);
        }
        // The filter is on, so the sheet says so.
        if (!/<sheetPr\b/.test(patched)) {
          patched = patched.replace(/(<worksheet\b[^>]*>)/, '$1<sheetPr filterMode="true"/>');
        }
      }
      // The rows out of sight travel with the file: the ones the filter hides and the
      // ones hidden by hand.
      const hidden = filter
        ? hiddenRowsOf(filter, (row, col) => engine.cellDisplay(index, row, col))
        : new Set<number>();
      for (const row of manualRows) hidden.add(row);
      patched = hideXlsxRows(patched, hidden);
      if (manualCols.length > 0) {
        patched = hideXlsxCols(patched, new Set(manualCols));
      }
      if (patched === xml) return;
      write(entry, patched);
      written++;
    });
    return written > 0;
  });
}

/**
 * Puts the conditional formatting of every sheet into the .xlsx: the rules of the sheet
 * part and the looks they paint in the styles part.
 */
export function injectXlsxConditionalFormats(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine,
  sheetNames?: string[]
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  if (!sheets.some((sheet) => (sheet.conditionalFormats ?? []).length > 0)) return bytes;
  const { renames } = fileSheets(sheetNames ?? sheets.map((s) => s.name));
  return rewritePackage(bytes, (part, write) => {
    const stylesEntry = part('xl/styles.xml');
    if (!stylesEntry?.content) return false;
    const stylesXml = decodeEntry(stylesEntry.content);
    // The looks the file already holds come first, so the rules name theirs after them.
    const base = countDxfs(stylesXml);

    const looks: string[] = [];
    const dxfIdOf = (rule: ConditionalFormatRule): number => {
      if (!ruleUsesDxf(rule)) return -1;
      const xml = dxfXml(rule);
      const at = looks.indexOf(xml);
      if (at !== -1) return base + at;
      looks.push(xml);
      return base + looks.length - 1;
    };

    let written = 0;
    sheets.forEach((sheet, index) => {
      const rules = sheet.conditionalFormats ?? [];
      if (rules.length === 0) return;
      const block = rules.map((rule, at) => cfRuleXml(rule, dxfIdOf(rule), at + 1, renames)).join('');
      const entry = part(`xl/worksheets/sheet${index + 1}.xml`);
      if (!entry?.content) return;
      const xml = decodeEntry(entry.content);
      const patched = insertConditionalFormats(xml, block);
      if (patched === xml) return;
      write(entry, patched);
      written++;
    });
    if (written === 0) return false;
    if (looks.length > 0) write(stylesEntry, putDxfs(stylesXml, looks));
    return true;
  });
}

/**
 * Puts the charts of every sheet into the .xlsx: they live in the extension of the
 * worksheet part, in a namespace of their own.
 */
export function injectXlsxCharts(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  if (!sheets.some((sheet) => (sheet.charts ?? []).length > 0)) return bytes;
  return rewritePackage(bytes, (part, write) => {
    let written = 0;
    sheets.forEach((sheet, index) => {
      const charts = sheet.charts ?? [];
      if (charts.length === 0) return;
      const entry = part(`xl/worksheets/sheet${index + 1}.xml`);
      if (!entry?.content) return;
      const xml = decodeEntry(entry.content);
      const patched = insertChartsXlsx(xml, charts);
      if (patched === xml) return;
      write(entry, patched);
      written++;
    });
    return written > 0;
  });
}
