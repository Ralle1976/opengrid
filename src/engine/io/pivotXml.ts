import type { PivotDefinition } from '../../types/pivot';
import type { WorkbookEngine } from '../workbookEngine';
import { sanitizePivot } from '../pivot/pivotDefinition';
import { CHART_NS } from './chartXml';
import { rewritePackage } from './xlsxFeatures';
import { escapeXmlText, getXmlAttr } from './xml';

/**
 * The definition of a pivot in the files. It stands on the sheet the pivot writes into,
 * beside the values, in a namespace of the grid's own. The values are ordinary cells, so a
 * spreadsheet that knows nothing of the namespace shows the table and steps over the
 * definition. A pivot of the file format itself is neither read nor written.
 */

// Not the extension the charts travel in: a list of extensions names each of them once.
const PIVOT_EXT_URI = '{8E4F2A61-7C3D-4B9E-9A52-3F1D6C0B7E24}';

// A table of the content of an .ods: its opening tag, and its body.
const TABLE = /<table:table\b([^>]*)>([\s\S]*?)<\/table:table>/g;

const decodeEntry = (content: ArrayBuffer | Uint8Array): string =>
  new TextDecoder().decode(content instanceof Uint8Array ? content : new Uint8Array(content));

/** The fields of the definition, in the order its names are kept: the rows, the columns, the values. */
function fieldsXml(definition: PivotDefinition): string {
  const { rows, columns, values, fieldNames } = definition;
  const nameOf = (at: number): string => {
    const name = fieldNames?.[at];
    return name === undefined ? '' : ` name="${escapeXmlText(name)}"`;
  };
  return (
    rows.map((col, at) => `<og:field kind="row" col="${col}"${nameOf(at)}/>`).join('') +
    columns.map((col, at) => `<og:field kind="column" col="${col}"${nameOf(rows.length + at)}/>`).join('') +
    values
      .map(
        (field, at) =>
          `<og:field kind="value" col="${field.col}" agg="${field.agg}"${nameOf(rows.length + columns.length + at)}/>`
      )
      .join('')
  );
}

/** The definition of a pivot as the sheet it writes into keeps it. A sheet holds at most one. */
export function pivotsXml(definition: PivotDefinition): string {
  const { source, totals, valueFormat } = definition;
  const { minRow, maxRow, minCol, maxCol } = source.bounds;
  const fmtAttr = valueFormat && valueFormat !== 'auto' ? ` valueFormat="${escapeXmlText(valueFormat)}"` : '';
  return (
    `<og:pivots xmlns:og="${CHART_NS}"><og:pivot version="1" source="${escapeXmlText(source.sheetName)}"` +
    ` minRow="${minRow}" maxRow="${maxRow}" minCol="${minCol}" maxCol="${maxCol}" header="${source.hasHeader}"` +
    ` totalsRows="${totals.rows}" totalsColumns="${totals.columns}"${fmtAttr}>${fieldsXml(definition)}</og:pivot></og:pivots>`
  );
}

/** A count as the file spells it, or NaN when it spells none: only digits are a count. */
function countOf(attrs: string, name: string): number {
  const text = getXmlAttr(attrs, name);
  return text !== undefined && /^\d+$/.test(text) ? Number(text) : NaN;
}

/**
 * The definition a sheet's XML keeps, or undefined when it keeps none a refresh could read.
 * Whatever is not spelled the way this grid spells it is left out, never guessed.
 */
export function parsePivotXml(xml: string): PivotDefinition | undefined {
  const block = /<og:pivot\b([^>]*)>([\s\S]*?)<\/og:pivot>/.exec(xml);
  if (!block) return undefined;
  const attrs = block[1];
  const fields = { row: [], column: [], value: [] } as Record<
    'row' | 'column' | 'value',
    { col: number; agg: string | undefined; name: string | undefined }[]
  >;
  for (const match of block[2].matchAll(/<og:field\b([^>]*)\/?>/g)) {
    const kind = getXmlAttr(match[1], 'kind');
    if (kind !== 'row' && kind !== 'column' && kind !== 'value') continue;
    fields[kind].push({
      col: countOf(match[1], 'col'),
      agg: getXmlAttr(match[1], 'agg'),
      name: getXmlAttr(match[1], 'name'),
    });
  }
  return sanitizePivot({
    version: Number(getXmlAttr(attrs, 'version')),
    source: {
      sheetName: getXmlAttr(attrs, 'source'),
      bounds: {
        minRow: countOf(attrs, 'minRow'),
        maxRow: countOf(attrs, 'maxRow'),
        minCol: countOf(attrs, 'minCol'),
        maxCol: countOf(attrs, 'maxCol'),
      },
      hasHeader: getXmlAttr(attrs, 'header') === 'true',
    },
    rows: fields.row.map((field) => field.col),
    columns: fields.column.map((field) => field.col),
    values: fields.value.map(({ col, agg }) => ({ col, agg })),
    totals: {
      rows: getXmlAttr(attrs, 'totalsRows') === 'true',
      columns: getXmlAttr(attrs, 'totalsColumns') === 'true',
    },
    valueFormat: getXmlAttr(attrs, 'valueFormat'),
    fieldNames: [...fields.row, ...fields.column, ...fields.value].map((field) => field.name),
  });
}

/**
 * Puts the definition into the worksheet of an .xlsx, as one entry of the extension of
 * the worksheet, the way the charts travel. An entry joins the list the part already
 * carries, and otherwise the list is created right before the end of the part.
 */
export function insertPivotsXlsx(xml: string, definition: PivotDefinition): string {
  if (!xml.includes('</worksheet>')) return xml;
  const ext = `<ext uri="${PIVOT_EXT_URI}">${pivotsXml(definition)}</ext>`;
  // The list that ends the part is the worksheet's own; one inside another element is not.
  const ownList = /<\/extLst>\s*<\/worksheet>/.exec(xml);
  if (ownList) return xml.slice(0, ownList.index) + ext + xml.slice(ownList.index);
  return xml.replace('</worksheet>', () => `<extLst>${ext}</extLst></worksheet>`);
}

/**
 * Puts the definition at the end of the table of its sheet in the content of an .ods, behind
 * the rows: a spreadsheet reads the table and steps over what lies in a namespace it does
 * not know. The tables stand in the order of the sheets of the workbook.
 */
export function insertPivotsOds(content: string, index: number, definition: PivotDefinition): string {
  const table = [...content.matchAll(TABLE)][index];
  if (!table) return content;
  return (
    content.slice(0, table.index) +
    `<table:table${table[1]}>${table[2]}${pivotsXml(definition)}</table:table>` +
    content.slice(table.index + table[0].length)
  );
}

/**
 * Puts the definition of every pivot into the .xlsx: it lives in the part of the sheet it
 * writes into. The file gives a sheet the name the workbook does, so the source is found again.
 */
export function injectXlsxPivots(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  if (!sheets.some((sheet) => sheet.pivot)) return bytes;
  return rewritePackage(bytes, (part, write) => {
    let written = 0;
    sheets.forEach((sheet, index) => {
      if (!sheet.pivot) return;
      const entry = part(`xl/worksheets/sheet${index + 1}.xml`);
      if (!entry?.content) return;
      const xml = decodeEntry(entry.content);
      const patched = insertPivotsXlsx(xml, sheet.pivot);
      if (patched === xml) return;
      write(entry, patched);
      written++;
    });
    return written > 0;
  });
}

/** Puts the definition of every pivot into the .ods: it lives in the table of the sheet it writes into. */
export function injectOdsPivots(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  if (!sheets.some((sheet) => sheet.pivot)) return bytes;
  return rewritePackage(bytes, (part, write) => {
    const entry = part('content.xml');
    if (!entry?.content) return false;
    const content = decodeEntry(entry.content);
    let patched = content;
    sheets.forEach((sheet, index) => {
      if (sheet.pivot) patched = insertPivotsOds(patched, index, sheet.pivot);
    });
    if (patched === content) return false;
    write(entry, patched);
    return true;
  });
}
