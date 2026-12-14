import * as XLSX from 'xlsx';
import { hiddenRowsOf } from '../autofilter';
import type { ConditionalFormatRule, SheetMeta } from '../../types/grid';
import type { WorkbookEngine } from '../workbookEngine';
import { getXmlAttr } from './xml';
import { chartsXml } from './chartXml';
import {
  hideFilteredRows,
  hideOdsColumns,
  odsConditionalFormatsXml,
  odsDatabaseRangeXml,
  odsStyleNameOf,
  odsStyleXml,
} from './odsFeatureXml';
import { ruleUsesDxf } from './xlsxFeatureXml';

/**
 * Puts the two sheet features into the parts of an .ods. Neither is written by the
 * library, so the package is opened, the parts are rewritten and the package is closed
 * again. A package that resists the rewrite keeps its bytes.
 */

/** Whether a sheet holds rows or columns the user hid by hand. */
const hidesByHand = (sheet: SheetMeta): boolean =>
  (sheet.hiddenRows?.length ?? 0) > 0 || (sheet.hiddenCols?.length ?? 0) > 0;

const decodeEntry = (content: ArrayBuffer | Uint8Array): string =>
  new TextDecoder().decode(content instanceof Uint8Array ? content : new Uint8Array(content));

/** The entry of a package part, or null when the package does not hold it. */
function partOf(cfb: any, path: string): any {
  const index = cfb.FullPaths.findIndex(
    (fullPath: string) => fullPath.replace(/^Root Entry\//, '') === path
  );
  return index === -1 ? null : cfb.FileIndex[index];
}

/** Writes an entry back into the package. */
function putPart(entry: any, xml: string): void {
  const encoded = new TextEncoder().encode(xml);
  entry.content = encoded;
  entry.size = encoded.length;
}

/**
 * Puts the auto-filter, the conditional formatting and the manual hiding of every sheet
 * into the .ods: the ranges and the rules travel in content.xml, the looks they paint
 * in styles.xml.
 */
export function injectOdsFeatures(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  if (
    !sheets.some(
      (sheet) => sheet.filter || (sheet.conditionalFormats ?? []).length > 0 || hidesByHand(sheet)
    )
  ) {
    return bytes;
  }

  try {
    const cfb = XLSX.CFB.read(bytes, { type: 'array' });
    const contentEntry = partOf(cfb, 'content.xml');
    if (!contentEntry?.content) return bytes;
    let content = decodeEntry(contentEntry.content);

    // The tables of the package stand in the order of the sheets of the workbook.
    const tables = [...content.matchAll(/<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/g)];
    const ranges: string[] = [];
    const named: Array<{ name: string; rule: ConditionalFormatRule }> = [];
    let ruleIndex = 0;

    // From the last table backwards, so that rewriting one does not move the tables
    // before it.
    for (let index = sheets.length - 1; index >= 0; index--) {
      const sheet = sheets[index];
      const table = tables[index];
      if (!table) continue;
      // The package may have renamed the sheet; its name is the one the address names.
      const tableName = getXmlAttr(table[1], 'table:name') ?? sheet.name;
      let body = table[2];
      const hiddenByHand = new Set<number>();

      // The rules of a table belong into the table, behind its rows.
      const rules = sheet.conditionalFormats ?? [];
      if (rules.length > 0) {
        body += odsConditionalFormatsXml(tableName, rules, ruleIndex);
        rules.forEach((rule) => {
          if (!ruleUsesDxf(rule)) return;
          named.push({ name: odsStyleNameOf(ruleIndex), rule });
          ruleIndex += 1;
        });
      }

      // The range of a filter belongs beside the tables, as the format names them.
      if (sheet.filter) {
        ranges.push(odsDatabaseRangeXml(tableName, sheet.filter, index));
        // The rows the filter hides travel with the file, so it looks like the screen.
        const hidden = hiddenRowsOf(sheet.filter, (row, col) =>
          engine.cellDisplay(index, row, col)
        );
        body = hideFilteredRows(body, hidden);
      }

      // The rows and the columns hidden by hand travel with the file, too; the format
      // names their visibility "collapse", unlike the filter's own "filter".
      for (const row of sheet.hiddenRows ?? []) hiddenByHand.add(row);
      if (hiddenByHand.size > 0) body = hideFilteredRows(body, hiddenByHand, 'collapse');
      if ((sheet.hiddenCols?.length ?? 0) > 0) {
        body = hideOdsColumns(body, new Set(sheet.hiddenCols), sheet.cols);
      }

      if (body === table[2]) continue;
      // The table is rebuilt from its opening tag and its new body; the old body goes.
      const head = `<table:table${table[1]}>`;
      const at = table.index;
      content =
        content.slice(0, at) + head + body + '</table:table>' + content.slice(at + table[0].length);
    }

    if (ranges.length > 0) {
      const block = `<table:database-ranges>${ranges.join('')}</table:database-ranges>`;
      const at = content.lastIndexOf('</office:spreadsheet>');
      if (at !== -1) content = content.slice(0, at) + block + content.slice(at);
    }

    putPart(contentEntry, content);

    // The looks the rules paint are named cell styles of the format.
    if (named.length > 0) {
      const stylesEntry = partOf(cfb, 'styles.xml');
      if (stylesEntry?.content) {
        const styles = decodeEntry(stylesEntry.content);
        const block =
          `<office:styles><style:style style:name="Default" style:family="table-cell"/>` +
          named.map((entry) => odsStyleXml(entry.name, entry.rule)).join('') +
          `</office:styles>`;
        const at = styles.indexOf('<office:master-styles>');
        if (at !== -1) {
          putPart(stylesEntry, styles.slice(0, at) + block + styles.slice(at));
        }
      }
    }

    return new Uint8Array(XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip' }));
  } catch {
    return bytes;
  }
}

/**
 * Puts the charts of every sheet into the .ods: they live in the table of their sheet,
 * in a namespace of their own, so that a spreadsheet reads the table and leaves them.
 */
export function injectOdsCharts(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  if (!sheets.some((sheet) => (sheet.charts ?? []).length > 0)) return bytes;

  try {
    const cfb = XLSX.CFB.read(bytes, { type: 'array' });
    const contentEntry = partOf(cfb, 'content.xml');
    if (!contentEntry?.content) return bytes;
    let content = decodeEntry(contentEntry.content);

    const tables = [...content.matchAll(/<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/g)];
    // From the last table backwards, so that rewriting one does not move the tables
    // before it.
    for (let index = sheets.length - 1; index >= 0; index--) {
      const charts = sheets[index].charts ?? [];
      const table = tables[index];
      if (charts.length === 0 || !table) continue;
      const head = `<table:table${table[1]}>`;
      const body = `${table[2]}${chartsXml(charts)}`;
      const at = table.index;
      content =
        content.slice(0, at) + head + body + '</table:table>' + content.slice(at + table[0].length);
    }

    putPart(contentEntry, content);
    return new Uint8Array(XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip' }));
  } catch {
    return bytes;
  }
}
