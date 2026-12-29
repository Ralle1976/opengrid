import type { CellBounds, PageSetup } from '../../types/grid';
import type { WorkbookEngine } from '../workbookEngine';
import { fileSheets } from './fileNames';
import { rewritePackage } from './xlsxFeatures';
import { decodeXmlEntities, getXmlAttr } from './xml';

/**
 * The page setup of a sheet in an .xlsx: Excel keeps the margins and the paper in
 * `pageMargins`/`pageSetup` of the worksheet and the print area in a defined name of
 * the workbook (`_xlnm.Print_Area`). The library writes neither, so both are put into
 * the package by hand and read back out of it.
 */

const MM_PER_INCH = 25.4;
/** The header and footer bands Excel reserves; OpenGrid sets neither, so they stay at Excel's default. */
const HEADER_FOOTER_INCH = 0.3;
const PAPER_CODE: Record<PageSetup['size'], number> = { a4: 9, letter: 1 };

const toInch = (mm: number): string => (mm / MM_PER_INCH).toFixed(4);
const toMm = (inch: string | undefined): number | undefined => {
  const value = Number(inch);
  return Number.isFinite(value) ? Math.round(value * MM_PER_INCH) : undefined;
};

/** A sheet name the way a defined name quotes it. */
function quotedSheet(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

/** The print area of a sheet as the defined name spells it, or null when it prints whole. */
export function printAreaDefinition(name: string, area: CellBounds | undefined): string | null {
  if (!area) return null;
  const from = `$${columnName(area.minCol)}$${area.minRow + 1}`;
  const to = `$${columnName(area.maxCol)}$${area.maxRow + 1}`;
  return `${quotedSheet(name)}!${from}:${to}`;
}

function columnName(col: number): string {
  let name = '';
  for (let c = col; c >= 0; c = Math.floor(c / 26) - 1) name = String.fromCharCode(65 + (c % 26)) + name;
  return name;
}

/** The margins and the paper of a sheet as the two elements the worksheet part carries. */
export function pageSetupXml(setup: PageSetup): string {
  const margins = `<pageMargins left="${toInch(setup.left)}" right="${toInch(setup.right)}" top="${toInch(setup.top)}" bottom="${toInch(setup.bottom)}" header="${HEADER_FOOTER_INCH}" footer="${HEADER_FOOTER_INCH}"/>`;
  const fit = setup.fit;
  const paper = [
    `paperSize="${PAPER_CODE[setup.size]}"`,
    `orientation="${setup.orientation}"`,
  ];
  if (fit === 'width') paper.push('fitToWidth="1"', 'fitToHeight="0"');
  else if (fit === 'page') paper.push('fitToWidth="1"', 'fitToHeight="1"');
  else paper.push(`scale="${setup.scale ?? 100}"`);
  return `${margins}<pageSetup ${paper.join(' ')}/>`;
}

/** Puts the page of every sheet that has one into the worksheet parts of the package. */
export function injectXlsxPageSetup(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine,
  sheetNames: string[]
): Uint8Array<ArrayBuffer> {
  const sheets = engine.getSheets();
  const setups = sheets.map((sheet) => sheet.pageSetup);
  if (setups.every((setup) => !setup)) return bytes;
  const { finalNames } = fileSheets(sheetNames);

  return rewritePackage(bytes, (part, write) => {
    const workbook = part('xl/workbook.xml');
    let workbookXml = workbook?.content ? decode(workbook.content) : '';
    let workbookChanged = false;

    let written = 0;
    sheets.forEach((sheet, index) => {
      const setup = sheet.pageSetup;
      if (!setup) return;
      const entry = part(`xl/worksheets/sheet${index + 1}.xml`);
      if (!entry?.content) return;
      let xml = decode(entry.content);
      // A file that already carries the two elements gets its own replaced, not doubled.
      xml = xml.replace(/<pageMargins\b[^>]*\/>/g, '').replace(/<pageSetup\b[^>]*\/>/g, '');
      if (setup.fit) xml = withFitFlag(xml);
      xml = insertPageSetup(xml, pageSetupXml(setup));
      write(entry, xml);
      written++;

      const definition = printAreaDefinition(finalNames[index] ?? sheet.name, setup.area);
      if (definition && workbookXml) {
        workbookXml = putPrintArea(workbookXml, index, definition);
        workbookChanged = true;
      }
    });
    if (workbook && workbookChanged) write(workbook, workbookXml);
    return written > 0 || workbookChanged;
  });
}

/**
 * Where the page of a sheet goes: behind the rules, the validations, the links and the print
 * options, and in front of everything the schema names after it. A worksheet part that holds
 * none of these gets the page in front of its end.
 */
function insertPageSetup(xml: string, block: string): string {
  let at = xml.length;
  for (const marker of [
    '<headerFooter',
    '<rowBreaks',
    '<colBreaks',
    '<customProperties',
    '<cellWatches',
    '<ignoredErrors',
    '<smartTags',
    '<drawing',
    '<legacyDrawing',
    '<picture',
    '<oleObjects',
    '<controls',
    '<webPublishItems',
    '<tableParts',
    '<extLst',
    '</worksheet>',
  ]) {
    const found = xml.indexOf(marker);
    if (found !== -1 && found < at) at = found;
  }
  return xml.slice(0, at) + block + xml.slice(at);
}

/**
 * Excel only honours `fitToWidth`/`fitToHeight` when the sheet's properties ask for it.
 * The element stands first in the worksheet, so it is put in front of everything else.
 */
function withFitFlag(xml: string): string {
  const flag = '<pageSetUpPr fitToPage="1"/>';
  // A file that already carries the flag has its own replaced, not doubled.
  const present = /<pageSetUpPr\b[^>]*\/>/.exec(xml);
  if (present) return xml.replace(present[0], () => flag);
  const sheetPr = /<sheetPr\b([^>]*?)(\/?)>/.exec(xml);
  if (!sheetPr) {
    const open = /<worksheet\b[^>]*>/.exec(xml);
    if (!open) return xml;
    const at = open.index + open[0].length;
    return xml.slice(0, at) + `<sheetPr>${flag}</sheetPr>` + xml.slice(at);
  }
  if (sheetPr[2] === '/') {
    const replaced = `<sheetPr${sheetPr[1]}>${flag}</sheetPr>`;
    return xml.slice(0, sheetPr.index) + replaced + xml.slice(sheetPr.index + sheetPr[0].length);
  }
  // An opening element that already holds children: the flag stands in front of them.
  const at = sheetPr.index + sheetPr[0].length;
  return xml.slice(0, at) + flag + xml.slice(at);
}

/** Writes the print area of one sheet into the workbook's block of defined names. */
function putPrintArea(workbookXml: string, sheetIndex: number, definition: string): string {
  const entry = `<definedName name="_xlnm.Print_Area" localSheetId="${sheetIndex}">${escapeText(definition)}</definedName>`;
  // A name of the same sheet that a previous run wrote is replaced, not doubled.
  const existing = new RegExp(
    `<definedName name="_xlnm\\.Print_Area" localSheetId="${sheetIndex}"[^>]*>[\\s\\S]*?</definedName>`
  );
  // The replacement runs as a function: a sheet named `Profit$` would otherwise have the `$'`
  // of its name read as the rest of the document.
  if (existing.test(workbookXml)) return workbookXml.replace(existing, () => entry);
  const close = workbookXml.indexOf('</definedNames>');
  if (close !== -1) {
    return workbookXml.slice(0, close) + entry + workbookXml.slice(close);
  }
  const behind = /<(?:calcPr|oleSize|customWorkbookViews|pivotCaches|smartTagTypes|extLst)\b/.exec(workbookXml);
  const at = behind ? behind.index : workbookXml.lastIndexOf('</workbook>');
  if (at === -1) return workbookXml;
  return `${workbookXml.slice(0, at)}<definedNames>${entry}</definedNames>${workbookXml.slice(at)}`;
}

/** The text of an element: an apostrophe of a sheet name needs no entity there. */
function escapeText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function decode(content: ArrayBuffer | Uint8Array): string {
  return new TextDecoder().decode(content instanceof Uint8Array ? content : new Uint8Array(content));
}

// ---------------------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------------------

/** The page of a worksheet part, without its print area; undefined when the part sets none. */
export function parseXlsxPageSetup(sheetXml: string): PageSetup | undefined {
  const margins = /<pageMargins\b([^>]*?)\/?>/.exec(sheetXml);
  const paper = /<pageSetup\b([^>]*?)\/?>/.exec(sheetXml);
  if (!margins && !paper) return undefined;
  const attrs = margins?.[1] ?? '';
  const paperAttrs = paper?.[1] ?? '';
  const setup: PageSetup = {
    // OOXML defaults omitted or "default" orientation to portrait; only an explicit landscape flips it.
    orientation: getXmlAttr(paperAttrs, 'orientation') === 'landscape' ? 'landscape' : 'portrait',
    size: getXmlAttr(paperAttrs, 'paperSize') === '1' ? 'letter' : 'a4',
    top: toMm(getXmlAttr(attrs, 'top')) ?? 12,
    bottom: toMm(getXmlAttr(attrs, 'bottom')) ?? 12,
    left: toMm(getXmlAttr(attrs, 'left')) ?? 10,
    right: toMm(getXmlAttr(attrs, 'right')) ?? 10,
  };
  const fitWidth = getXmlAttr(paperAttrs, 'fitToWidth');
  const fitHeight = getXmlAttr(paperAttrs, 'fitToHeight');
  if (fitWidth === '1' && fitHeight === '0') setup.fit = 'width';
  else if (fitWidth === '1' && fitHeight === '1') setup.fit = 'page';
  else {
    const scale = Number(getXmlAttr(paperAttrs, 'scale') ?? '');
    if (Number.isFinite(scale) && scale > 0) setup.scale = Math.round(scale);
  }
  return setup;
}

/**
 * The print areas of a workbook part, by the place of their sheet. Excel keeps each in a
 * defined name of the workbook; a range without one belongs to no sheet and is left out.
 */
export function parseXlsxPrintAreas(workbookXml: string): Map<number, CellBounds> {
  const areas = new Map<number, CellBounds>();
  const block = /<definedNames\b[^>]*>([\s\S]*?)<\/definedNames>/.exec(workbookXml)?.[1] ?? '';
  for (const match of block.matchAll(/<definedName\b([^>]*)>([\s\S]*?)<\/definedName>/g)) {
    if (getXmlAttr(match[1], 'name') !== '_xlnm.Print_Area') continue;
    const index = Number(getXmlAttr(match[1], 'localSheetId') ?? '-1');
    if (!Number.isInteger(index) || index < 0) continue;
    const area = parseAreaRef(decodeXmlEntities(match[2]));
    if (area) areas.set(index, area);
  }
  return areas;
}

/** The range behind a print area, "$A$1:$F$8" after the sheet's name. */
function parseAreaRef(definition: string): CellBounds | undefined {
  const afterBang = definition.slice(definition.lastIndexOf('!') + 1).replace(/\$/g, '');
  const [start, end] = afterBang.split(':');
  const from = parseCell(start ?? '');
  if (!from) return undefined;
  const to = parseCell(end ?? start ?? '') ?? from;
  return {
    minRow: Math.min(from.row, to.row),
    maxRow: Math.max(from.row, to.row),
    minCol: Math.min(from.col, to.col),
    maxCol: Math.max(from.col, to.col),
  };
}

function parseCell(address: string): { row: number; col: number } | undefined {
  const match = /^([A-Za-z]+)(\d+)$/.exec(address.trim());
  if (!match) return undefined;
  let col = 0;
  for (const letter of match[1].toUpperCase()) col = col * 26 + (letter.charCodeAt(0) - 64);
  return { row: Number(match[2]) - 1, col: col - 1 };
}
