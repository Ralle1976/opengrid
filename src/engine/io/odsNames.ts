import * as XLSX from 'xlsx';
import type { WorkbookEngine } from '../workbookEngine';
import { a1ToOdfFormula, a1ToOdfRange, sheetInOdfAddress } from './odsFormula';
import { fileNames, fileSheets, type FileDefinedName } from './fileNames';
import { escapeXmlText, getXmlAttr } from './xml';
import { inspectFormula } from './formulaSafety';

/**
 * Puts the names of the workbook into the .ods, which the library does not write. The
 * format keeps two kinds of names in two places: the ones of the whole workbook stand
 * behind the tables, the ones of a single sheet inside the table of their sheet. A package
 * that resists the rewrite keeps its bytes. The names the file does not carry go to `keptOut`.
 */

// The namespace the charts of this app travel in; a comment of a name travels there too,
// as the format has no place for it.
const NAMESPACE = 'https://opengrid.app/ns/1.0';
// A table as a whole: its opening tag, and its body unless it closed with the opening tag.
// The rows and columns of a table are tags of their own, and are not counted as tables.
const TABLE = /<table:table(?=[\s/>])([^>]*?)(?:\/>|>([\s\S]*?)<\/table:table>)/g;
// Where the names of the workbook stand: before the ranges of the filters, or at the end.
const SPREADSHEET_END = /<table:database-ranges\b|<\/office:spreadsheet>/;
const SHEET_REFERENCE = /(?:'((?:[^']|'')*)'|([A-Za-z_][A-Za-z0-9_]*))!/;

const decodeEntry = (content: ArrayBuffer | Uint8Array): string =>
  new TextDecoder().decode(content instanceof Uint8Array ? content : new Uint8Array(content));

/** The entry of a package part, or null when the package does not hold it. */
function partOf(cfb: any, path: string): any {
  const index = cfb.FullPaths.findIndex(
    (fullPath: string) => fullPath.replace(/^Root Entry\//, '') === path
  );
  return index === -1 ? null : cfb.FileIndex[index];
}

/** The first sheet an expression reads, spelled as the package spells it; `fallback` when it names none of them. */
function firstSheetOf(expression: string, tableNames: string[], fallback: string): string {
  const match = SHEET_REFERENCE.exec(expression);
  if (!match) return fallback;
  const sheet = match[1]?.split("''").join("'") ?? match[2];
  const index = tableNames.findIndex((name) => name.toLowerCase() === sheet.toLowerCase());
  return index === -1 ? fallback : tableNames[index];
}

/**
 * One name the way the format keeps it. A name that stands for a range and nothing more is
 * a named range; any other expression is a named expression, in the formula language of
 * the format.
 */
function nameXml(
  name: FileDefinedName,
  fallbackSheet: string,
  tableNames: string[],
  isName: (word: string) => boolean
): string {
  const comment = name.comment ? ` og:comment="${escapeXmlText(name.comment)}"` : '';
  const attrs = `table:name="${escapeXmlText(name.name)}"${comment}`;
  const range = a1ToOdfRange(name.expression);
  if (range !== null) {
    const [base] = range.split(':');
    return `<table:named-range ${attrs} table:base-cell-address="${escapeXmlText(base)}" table:cell-range-address="${escapeXmlText(range)}"/>`;
  }
  const base = `${sheetInOdfAddress(firstSheetOf(name.expression, tableNames, fallbackSheet))}.$A$1`;
  const expression = escapeXmlText(a1ToOdfFormula(name.expression, isName));
  return `<table:named-expression ${attrs} table:base-cell-address="${escapeXmlText(base)}" table:expression="of:=${expression}"/>`;
}

function blockXml(
  names: FileDefinedName[],
  sheet: string,
  tableNames: string[],
  isName: (word: string) => boolean
): string {
  const entries = names.map((name) => nameXml(name, sheet, tableNames, isName)).join('');
  return `<table:named-expressions xmlns:og="${NAMESPACE}">${entries}</table:named-expressions>`;
}

/** Where the names of a table go: behind its rows. The charts of this app stand after them. */
function afterRows(body: string): number {
  const charts = body.lastIndexOf('<og:charts');
  return charts > 0 ? charts : body.length;
}

/** Puts every name of the workbook into the content of the .ods, each where its scope lives.
 * A name whose expression would make another program act is not written: a cell that reads
 * it would be armed again, so the name is dropped and its name goes to `keptOut`. */
export function injectOdsNames(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine,
  sheetNames: string[],
  keptOut: string[] = []
): Uint8Array<ArrayBuffer> {
  if (engine.names.list().length === 0) return bytes;

  try {
    const cfb = XLSX.CFB.read(bytes, { type: 'array' });
    const contentEntry = partOf(cfb, 'content.xml');
    if (!contentEntry?.content) return bytes;
    let content = decodeEntry(contentEntry.content);

    const tables = [...content.matchAll(TABLE)];
    const { finalNames } = fileSheets(sheetNames);
    // The tables of the package stand in the order of the sheets of the workbook. The package
    // may spell a sheet by another name than the workbook does; its name is the one an address names.
    const tableNames = tables.map((table, index) => getXmlAttr(table[1], 'table:name') ?? finalNames[index]);
    const renames = new Map<string, string>();
    sheetNames.forEach((name, index) => {
      if (tableNames[index] !== undefined && tableNames[index] !== name) renames.set(name, tableNames[index]);
    });
    const names = fileNames(engine, renames, keptOut);
    // Filter out names whose expressions would make another program act (C2 Export Gate)
    const safeNames = names.filter((entry) => {
      const verdict = inspectFormula(entry.expression);
      if (!verdict.safe) {
        keptOut.push(entry.name);
        return false;
      }
      return true;
    });
    const keys = new Set(safeNames.map((entry) => entry.name.toLowerCase()));
    const isName = (word: string) => keys.has(word.toLowerCase());

    // From the last table backwards, so that rewriting one does not move the tables before it.
    for (let index = sheetNames.length - 1; index >= 0; index--) {
      const table = tables[index];
      const body = table?.[2];
      // A table that closed with its opening tag has no rows, and nothing of a sheet's own to keep.
      if (!body) continue;
      const local = safeNames.filter((entry) => entry.sheetIndex === index);
      if (local.length === 0) continue;
      const at = afterRows(body);
      content =
        content.slice(0, table.index) +
        `<table:table${table[1]}>${body.slice(0, at)}${blockXml(local, tableNames[index], tableNames, isName)}${body.slice(at)}` +
        '</table:table>' +
        content.slice(table.index + table[0].length);
    }

    const shared = safeNames.filter((entry) => entry.sheetIndex === undefined);
    if (shared.length > 0) {
      const at = content.search(SPREADSHEET_END);
      if (at !== -1) {
        const block = blockXml(shared, tableNames[0] ?? 'Sheet1', tableNames, isName);
        content = content.slice(0, at) + block + content.slice(at);
      }
    }

    const encoded = new TextEncoder().encode(content);
    contentEntry.content = encoded;
    contentEntry.size = encoded.length;
    return new Uint8Array(XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip' }));
  } catch {
    return bytes;
  }
}
