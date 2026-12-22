import * as XLSX from 'xlsx';
import type { ParsedSheetData, ParsedWorkbook } from '../../types/grid';
import {
  IMPORT_MAX_EXPANDED_BYTES,
  IMPORT_MAX_EXPANDED_MIB,
  IMPORT_MAX_FILE_BYTES,
  IMPORT_MAX_FILE_MIB,
  MAX_SHEETS,
  sheetSizeProblem,
} from '../limits';
import { sanitizeSheetName } from '../sheetNames';
import { ImportError, type ImportErrorCode } from './errors';
import { parseOdsContentXml, type OdsSheetExtras } from './odsStyles';
import { parseOdsFeatures } from './odsFeaturesRead';
import { parseOdsSettingsFromBuffer } from './odsSettings';
import { readOdsNames, readXlsxNames } from './namesRead';
import { readSheet } from './sheetRead';
import { isZip, sniffSpreadsheet } from './sniff';
import { parseXlsxCellStyles } from './xlsxStylesRead';
import { parseXlsxFeatures } from './xlsxFeaturesRead';
import { foreignFormatProblem, textKind } from './legacyFormats';
import { delimitedShape, markupProblem, withSeparatorDirective } from './textShape';
import { uncompressedZipSize } from './zipExpandedSize';

// A workbook extension promises a real workbook. HTML tables are the exception: web exports often name them .xls.
const WORKBOOK_EXTENSIONS = /\.(xlsx|xlsm|xlsb|xls|ods)$/i;
const BINARY_CONTROL_CHARACTERS = /[\u0000-\u0008\u000E-\u001F\u007F-\u009F]/;

function fail(code: ImportErrorCode, reason: string): never {
  throw new ImportError(code, `${reason} The open workbook was not changed.`);
}

/** The sheets of a workbook file. A file that defines names loses them here; `parseWorkbookFile` keeps them. */
export function parseWorkbookBuffer(buffer: ArrayBuffer, filename: string): ParsedSheetData[] {
  return parseWorkbookFile(buffer, filename).sheets;
}

/**
 * Reads a workbook file: its sheets, and the names it defines. A file that cannot be
 * read as a workbook throws, and the open workbook stays as it was. A name the reader
 * cannot take over is handed over apart from the rest, not dropped here: the names'
 * seam is asked for it where the extensions are known, which is not the parser's thread.
 */
export function parseWorkbookFile(buffer: ArrayBuffer, filename: string): ParsedWorkbook {
  if (buffer.byteLength > IMPORT_MAX_FILE_BYTES) {
    fail('limit', `"${filename}" is larger than the ${IMPORT_MAX_FILE_MIB} MiB supported for imports.`);
  }
  const bytes = new Uint8Array(buffer);
  // Checked before anything inflates the archive: a small file may expand to gigabytes.
  // A check that stays silent when in doubt is no check: an archive whose directory cannot be
  // read (ZIP64, several disks, a directory that is not where it says) is not opened. Only an
  // archive is asked, because a legacy workbook, a table of text and a web export have no directory.
  if (isZip(bytes)) {
    const expandedSize = uncompressedZipSize(bytes);
    if (expandedSize === null) {
      fail(
        'structure',
        `"${filename}" is an archive that could not be checked for its expanded size, so it was not opened.`
      );
    }
    if (expandedSize > IMPORT_MAX_EXPANDED_BYTES) {
      fail('limit', `"${filename}" expands to more than the ${IMPORT_MAX_EXPANDED_MIB} MiB supported for imports.`);
    }
  }

  const sniffed = sniffSpreadsheet(bytes);
  if ('problem' in sniffed) fail('structure', `"${filename}" ${sniffed.problem}.`);

  const workbook = sniffed.format === 'text' ? readTextTable(bytes, filename) : readContainer(buffer, filename);
  if (workbook.SheetNames.length > MAX_SHEETS) {
    fail(
      'limit',
      `"${filename}" has ${workbook.SheetNames.length} sheets, which is more than the ${MAX_SHEETS} sheets supported per workbook.`
    );
  }
  const parsedTables = sniffed.format === 'ods' ? [...parseOdsContentXml(buffer)] : [];
  const odsTables = parsedTables.length === workbook.SheetNames.length ? parsedTables : [];
  // Excel's sheets keep their fonts, borders and alignment in the file's own styles part;
  // the library hands over the fill alone.
  const xlsxStyles = sniffed.format === 'xlsx' ? parseXlsxCellStyles(bytes) : new Map();
  // The frozen band travels in settings.xml, beside the content this file keeps.
  const freezeBands = sniffed.format === 'ods' ? parseOdsSettingsFromBuffer(buffer) : undefined;
  // The filter, the rules of the cells, their validations and the protection of the sheets travel in the parts of the package.
  const xlsxFeatures = sniffed.format === 'xlsx' ? parseXlsxFeatures(bytes) : undefined;
  const odsFeatures = sniffed.format === 'ods' ? parseOdsFeatures(buffer) : undefined;
  // A text file holds one table; as in a spreadsheet app, its sheet is named after the file.
  const textSheetName = sniffed.format === 'text' ? sanitizeSheetName(filename.replace(/\.[^.]*$/, '')) : '';
  const date1904 =
    sniffed.format !== 'ods' &&
    sniffed.format !== 'text' &&
    Boolean(workbook.Workbook?.WBProps?.date1904);
  const wbSheets = workbook.Workbook?.Sheets;
  const sheets = workbook.SheetNames.map((rawName, index) => {
    // The library leaves the entities of an ODS table name as written, so the names come from our read.
    const [name, extra]: [string, OdsSheetExtras | undefined] =
      odsTables[index] ?? [textSheetName || rawName, undefined];
    if (extra) {
      if (freezeBands?.has(name)) extra.freeze = freezeBands.get(name);
      const filter = odsFeatures?.filter.get(name);
      if (filter) extra.filter = filter;
      const rules = odsFeatures?.rules.get(name);
      if (rules) extra.conditionalFormats = rules;
      const charts = odsFeatures?.charts.get(name);
      if (charts) extra.charts = charts;
      extra.hiddenRows = odsFeatures?.hiddenRows.get(name);
      extra.hiddenCols = odsFeatures?.hiddenCols.get(name);
      // The validations of a sheet stand in front of its tables, its protection on its own table.
      const validations = odsFeatures?.validations.get(name);
      if (validations) extra.validations = validations;
      if (odsFeatures?.protected.has(name)) extra.protection = { enabled: true };
    }
    const wbSheet = wbSheets?.[index]?.name === rawName ? wbSheets[index] : wbSheets?.find((s) => s?.name === rawName);
    const xlsxHidden = wbSheet?.Hidden === 2 ? 'veryHidden' : wbSheet?.Hidden === 1 ? 'hidden' : undefined;
    const sheet = readSheet(
      workbook,
      rawName,
      name,
      filename,
      extra,
      {
        styles: xlsxStyles.get(name),
        filter: xlsxFeatures?.filter.get(name),
        rules: xlsxFeatures?.rules.get(name),
        charts: xlsxFeatures?.charts.get(name),
        freeze: xlsxFeatures?.freeze.get(name),
        hiddenRows: xlsxFeatures?.hiddenRows.get(name),
        hiddenCols: xlsxFeatures?.hiddenCols.get(name),
        pageSetup: xlsxFeatures?.pageSetup.get(name),
        validations: xlsxFeatures?.validations.get(name),
        protected: xlsxFeatures?.protected.has(name),
        hidden: xlsxHidden,
      },
      { inOds: sniffed.format === 'ods', inText: sniffed.format === 'text', date1904 }
    );
    // The definition of a pivot stands on the sheet it writes into; its values are ordinary cells.
    const pivot = xlsxFeatures?.pivots.get(name) ?? odsFeatures?.pivots.get(name);
    return pivot ? { ...sheet, pivot } : sheet;
  });
  // A block of names that cannot be read takes nothing from the sheets beside it.
  const names = sniffed.format === 'ods' ? readOdsNames(odsContentXml(buffer)) : readXlsxNames(workbook);
  return {
    sheets,
    ...(names.definedNames.length > 0 ? { definedNames: names.definedNames } : {}),
    ...(names.foreignNames.length > 0 ? { foreignNames: names.foreignNames } : {}),
    ...(names.unsafeNames.length > 0 ? { unsafeNames: names.unsafeNames } : {}),
  };
}

/** The content of an OpenDocument package; empty for a package that cannot be opened. */
function odsContentXml(buffer: ArrayBuffer): string {
  try {
    const cfb = XLSX.CFB.read(new Uint8Array(buffer), { type: 'array' });
    const entry = XLSX.CFB.find(cfb, 'content.xml');
    if (!entry?.content) return '';
    return new TextDecoder().decode(entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content));
  } catch {
    return '';
  }
}

// SheetJS prints non-fatal parser diagnostics (unknown XLS records, ODS conditional number formats)
// straight to console.error even on valid workbooks; silence them while reading so clean imports stay quiet.
function readWithSheetJs(data: ArrayBuffer | string, options: XLSX.ParsingOptions): XLSX.WorkBook {
  const prevError = console.error;
  console.error = () => {};
  try {
    return XLSX.read(data, options);
  } finally {
    console.error = prevError;
  }
}

function readContainer(buffer: ArrayBuffer, filename: string): XLSX.WorkBook {
  try {
    return readWithSheetJs(buffer, { type: 'array', cellFormula: true, cellNF: true, cellStyles: true });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    fail('parse', `"${filename}" could not be read as a spreadsheet: ${detail}`);
  }
}

function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Legacy exports from Windows tools are usually Windows-1252.
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function readTextTable(bytes: Uint8Array, filename: string): XLSX.WorkBook {
  const text = decodeText(bytes);
  if (!text.trim()) fail('structure', `"${filename}" is empty.`);
  if (BINARY_CONTROL_CHARACTERS.test(text)) {
    fail('structure', `"${filename}" is not a readable spreadsheet: it holds binary data that belongs to no supported format.`);
  }
  const label = `File "${filename}"`;
  const kind = textKind(text);
  let options: XLSX.ParsingOptions = { type: 'string', cellNF: true };
  let source = text;

  if (kind === 'markup') {
    const problem = markupProblem(text, label);
    if (problem) fail('limit', problem);
  } else {
    const problem = foreignFormatProblem(kind, text, label);
    if (problem) fail('structure', problem);
    if (WORKBOOK_EXTENSIONS.test(filename)) {
      fail(
        'structure',
        `"${filename}" is not a spreadsheet workbook but plain text. Rename it to .csv to import it as a text table.`
      );
    }
    // Walking the text is cheap; parsing an oversized file is not.
    const { separator, rows, cols } = delimitedShape(text);
    const sizeProblem = sheetSizeProblem(label, rows, cols);
    if (sizeProblem) fail('limit', sizeProblem);
    options = { type: 'string', FS: separator, cellNF: true };
    source = withSeparatorDirective(text, separator);
  }
  try {
    return readWithSheetJs(source, options);
  } catch {
    fail('structure', `"${filename}" is not a readable text table.`);
  }
}
