import * as XLSX from 'xlsx';
import type { ForeignDefinedName, ParsedDefinedName, UnsafeName } from '../../types/grid';
import { sheetPrefix } from '../sheetNames';
import { normalizeImportedFormula } from './formats';
import { odfFormulaToA1, odfReferenceToA1, odfSheetOf } from './odsFormula';
import { inspectFormula } from './formulaSafety';
import { decodeXmlEntities, getXmlAttr } from './xml';

/**
 * The defined names a file carries, told apart by whether the reader could take them
 * over. What the engine reads comes back spelled the way the engine spells it. What it
 * cannot — a reference into another workbook, a column of a table — comes back the way
 * the file spells it, for the names' seam to answer for before it is dropped.
 *
 * A name whose expression would make another program act is taken over by none of them:
 * a cell that reads the name would resolve to what the name says, and a file written from
 * here would carry it on. It comes back under its name, with what it would do.
 */
export interface FileNames {
  definedNames: ParsedDefinedName[];
  foreignNames: ForeignDefinedName[];
  unsafeNames: UnsafeName[];
}

// The library types what it reads of the names loosely; only the fields read here matter.
type RawName = Record<string, unknown>;

function textOf(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/** The sheet a local name belongs to by its place in the workbook; anything but a whole number is none. */
function sheetOf(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) ? value : undefined;
}

const SHEET_BOUNDARY_BEFORE = /[=(,;+\-*/^&<>:\s]/;

/** Quotes unquoted sheet references like `Bob's Sheet!$B$2` against known workbook sheet names. */
function quoteKnownSheetRefs(expression: string, sheetNames: readonly string[]): string {
  const sheets = [...new Set(sheetNames.filter(Boolean))].sort((a, b) => b.length - a.length);
  if (sheets.length === 0 || !expression.includes('!')) return expression;
  const lowered = sheets.map((name) => name.toLowerCase());
  const lowerExpr = expression.toLowerCase();
  let out = '';
  let i = 0;
  while (i < expression.length) {
    const ch = expression[i];
    if (ch === '"' || ch === "'") {
      let end = i + 1;
      while (end < expression.length) {
        if (expression[end] === ch && expression[end + 1] === ch) {
          end += 2;
          continue;
        }
        if (expression[end] === ch) {
          end++;
          break;
        }
        end++;
      }
      out += expression.slice(i, end);
      i = end;
      continue;
    }
    if (i === 0 || SHEET_BOUNDARY_BEFORE.test(expression[i - 1])) {
      let matched = false;
      for (let s = 0; s < sheets.length; s++) {
        const name = sheets[s];
        const end = i + name.length;
        if (expression[end] === '!' && lowerExpr.startsWith(lowered[s], i)) {
          out += sheetPrefix(name);
          i = end + 1;
          matched = true;
          break;
        }
      }
      if (matched) continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/** The names an Excel workbook keeps in its workbook part. */
export function readXlsxNames(workbook: XLSX.WorkBook): FileNames {
  const names: FileNames = { definedNames: [], foreignNames: [], unsafeNames: [] };
  const entries: unknown = workbook.Workbook?.Names;
  if (!Array.isArray(entries)) return names;
  const sheetNames = workbook.SheetNames ?? [];
  for (const entry of entries as RawName[]) {
    const name = textOf(entry?.Name);
    // The names Excel keeps for its own features are none of the user's; the page setup reads the print area itself.
    if (!name || name.startsWith('_xlnm.')) continue;
    const rawDefinition = textOf(entry.Ref) ?? '';
    const definition = quoteKnownSheetRefs(rawDefinition, sheetNames);
    // The library leaves the entities of a comment the way the file spells them.
    const comment = textOf(entry.Comment);
    const sheetIndex = sheetOf(entry.Sheet);
    const carried = {
      name,
      ...(sheetIndex === undefined ? {} : { sheetIndex }),
      ...(comment ? { comment: decodeXmlEntities(comment) } : {}),
    };
    // The expression of a name is a formula by another door, and is read like one: a link
    // into another workbook spells its brackets here and is named by what it would do.
    const verdict = inspectFormula(definition);
    if (!verdict.safe) names.unsafeNames.push({ name, risk: verdict.risk });
    // What is left in brackets is a column of a table; the grid spells no column of a table.
    else if (definition.includes('[')) names.foreignNames.push({ ...carried, definition });
    else names.definedNames.push({ ...carried, expression: `=${definition}` });
  }
  return names;
}

// An opening tag of a table, a self-closing one included, so that the sheets keep their order.
// A word boundary would end the name before the hyphen of a row's tag and count the rows as tables.
const TABLE_OPEN = /<table:table(?=[\s>])([^>]*)>/g;
const TABLE_CLOSE = '</table:table>';
// A block of names, with or without attributes — LibreOffice writes none; one that was
// closed with its opening tag holds nothing, and its body is absent.
const NAME_BLOCKS = /<table:named-expressions\b([^>]*?)(?:\/>|>([\s\S]*?)<\/table:named-expressions>)/g;
const NAME_ENTRIES = /<table:named-(range|expression)\b([^>]*)>/g;

/**
 * The names an OpenDocument spreadsheet keeps in its content: the ones of the whole
 * workbook, and the ones of a single sheet, which stand inside that sheet's table.
 */
export function readOdsNames(contentXml: string): FileNames {
  const names: FileNames = { definedNames: [], foreignNames: [], unsafeNames: [] };
  // The sheet a local name belongs to is the table its block stands in, by the order of the tables.
  const tables: { start: number; end: number; sheetIndex: number; name: string }[] = [];
  for (const match of contentXml.matchAll(TABLE_OPEN)) {
    const attrs = match[1] ?? '';
    const start = match.index;
    // A table that was closed with its opening tag ends where it began.
    const end = attrs.endsWith('/') ? start + match[0].length : contentXml.indexOf(TABLE_CLOSE, start) + TABLE_CLOSE.length;
    tables.push({ start, end, sheetIndex: tables.length, name: getXmlAttr(attrs, 'table:name') ?? '' });
  }
  const tableNames = tables.map((t) => t.name).filter(Boolean);
  const blocks = [...contentXml.matchAll(NAME_BLOCKS)].map((block) => ({
    block,
    table: tables.find((candidate) => candidate.start < block.index && block.index < candidate.end),
  }));
  // The names of the workbook come first, the way the engine lists them, wherever the file keeps them.
  blocks.sort((a, b) => Number(Boolean(a.table)) - Number(Boolean(b.table)));
  for (const { block, table } of blocks) {
    const body = block[2];
    if (!body) continue;
    for (const entry of body.matchAll(NAME_ENTRIES)) {
      const name = getXmlAttr(entry[2], 'table:name');
      if (!name) continue;
      // A comment travels in the extension of this app: the format has no place for it.
      const comment = getXmlAttr(entry[2], 'og:comment');
      // A reference without a sheet of its own is read against the base cell of the name, or against its sheet.
      const base = getXmlAttr(entry[2], 'table:base-cell-address');
      const context = (base ? odfSheetOf(base) : undefined) ?? table?.name ?? '';
      const isRange = entry[1] === 'range';
      const definition = getXmlAttr(entry[2], isRange ? 'table:cell-range-address' : 'table:expression') ?? '';
      let a1 = isRange ? odfReferenceToA1(definition, context) : odfFormulaToA1(definition, context);
      if (a1 === null) {
        const hasOdfPrefix = /^(?:of|oooc):=/i.test(definition.trim());
        const stripped = definition.trim().replace(/^(?:of|oooc):=/i, '').replace(/^=/, '');
        const quoted = quoteKnownSheetRefs(stripped, tableNames);
        if (quoted !== stripped && !quoted.includes('[')) {
          a1 = hasOdfPrefix ? normalizeImportedFormula(`of:=${quoted}`).slice(1) : quoted;
        }
      }
      const carried = {
        name,
        ...(table ? { sheetIndex: table.sheetIndex } : {}),
        ...(comment ? { comment } : {}),
      };
      if (a1 === null) {
        names.foreignNames.push({ ...carried, definition });
        continue;
      }
      // The expression of a name is a formula by another door, and is read like one.
      const verdict = inspectFormula(a1);
      if (!verdict.safe) names.unsafeNames.push({ name, risk: verdict.risk });
      else names.definedNames.push({ ...carried, expression: `=${a1}` });
    }
  }
  return names;
}
