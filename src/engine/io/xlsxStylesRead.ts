import * as XLSX from 'xlsx';
import type { CellBorders, CellStyle } from '../../types/grid';
import { styleKey } from '../address';
import { currencyCodeFromExcelFormat, excelFormatDecimals, excelFormatToNumFmt } from './formats';
import { getXmlAttr } from './xml';

/**
 * Reads the cell styles out of an .xlsx. The spreadsheet library hands over the fill of a
 * foreign cell and nothing else, so the fonts, the borders and the alignment are read from
 * the file's own styles part: the entries the cells name by their number.
 */

/** The formats the file declares itself; the built-in numbers are spoken for by the file. */
const BUILTIN_FORMATS: Record<number, string> = {
  0: 'General',
  1: '0',
  2: '0.00',
  3: '#,##0',
  4: '#,##0.00',
  7: '$#,##0.00',
  8: '$#,##0.00',
  9: '0%',
  10: '0.00%',
  11: '0.00E+00',
  12: '# ?/?',
  13: '# ??/??',
  14: 'm/d/yy',
  15: 'd-mmm-yy',
  16: 'd-mmm',
  17: 'mmm-yy',
  18: 'h:mm AM/PM',
  19: 'h:mm:ss AM/PM',
  20: 'h:mm',
  21: 'h:mm:ss',
  22: 'm/d/yy h:mm',
  37: '#,##0 ;(#,##0)',
  38: '#,##0 ;[Red](#,##0)',
  39: '#,##0.00;(#,##0.00)',
  40: '#,##0.00;[Red](#,##0.00)',
  45: 'mm:ss',
  46: '[h]:mm:ss',
  47: 'mmss.0',
  48: '##0.0E+0',
  49: '@',
};

/** The colour an element names, as the six hex digits the grid keeps. */
function rgbOf(attrs: string): string | undefined {
  const rgb = getXmlAttr(attrs, 'rgb');
  if (!rgb) return undefined;
  // The colours carry the alpha in front; the grid keeps the rest.
  const m = rgb.match(/^(?:[0-9a-fA-F]{2})?([0-9a-fA-F]{6})$/);
  return m ? m[1].toUpperCase() : undefined;
}

/** The fonts of the file: a weight, a slant and a colour. */
function parseFonts(stylesXml: string): CellStyle[] {
  const fonts: CellStyle[] = [];
  const fontRe = /<font\b[^>]*>([\s\S]*?)<\/font>|<font\b[^>]*\/>/g;
  for (const match of stylesXml.matchAll(fontRe)) {
    const body = match[1] ?? '';
    const style: CellStyle = {};
    if (/<b\s*\/>|<b\b[^>]*>[^<]*<\/b>/.test(body)) style.bold = true;
    if (/<i\s*\/>|<i\b[^>]*>[^<]*<\/i>/.test(body)) style.italic = true;
    if (/<u\s*\/>|<u\b[^>]*>[^<]*<\/u>/.test(body)) style.underline = true;
    if (/<strike\s*\/>|<strike\b[^>]*>[^<]*<\/strike>/.test(body)) style.strike = true;
    const color = /<color\b([^>]*)\/?>/.exec(body);
    if (color) {
      const rgb = rgbOf(color[1]);
      if (rgb) style.fontColor = rgb;
    }
    fonts.push(style);
  }
  return fonts;
}

/** The fills of the file: a cell's background, when the fill paints one. */
function parseFills(stylesXml: string): CellStyle[] {
  const fills: CellStyle[] = [];
  const fillRe = /<fill\b[^>]*>([\s\S]*?)<\/fill>/g;
  for (const match of stylesXml.matchAll(fillRe)) {
    const body = match[1] ?? '';
    const style: CellStyle = {};
    const pattern = /<patternFill\b([^>]*)>/.exec(body);
    const solid = pattern && getXmlAttr(pattern[1], 'patternType') === 'solid';
    if (solid) {
      const fg = /<fgColor\b([^>]*)\/?>/.exec(body);
      const rgb = fg ? rgbOf(fg[1]) : undefined;
      if (rgb) style.fillColor = rgb;
    }
    fills.push(style);
  }
  return fills;
}

/** The borders of the file: the edges a cell draws, with the colour of each. */
function parseBorders(stylesXml: string): CellStyle[] {
  const borders: CellStyle[] = [];
  const borderRe = /<border\b[^>]*>([\s\S]*?)<\/border>/g;
  for (const match of stylesXml.matchAll(borderRe)) {
    const body = match[1] ?? '';
    const style: CellStyle = {};
    const edges: CellBorders = {};
    for (const name of ['top', 'right', 'bottom', 'left'] as const) {
      const edge = new RegExp(`<${name}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${name}>)`).exec(body);
      if (!edge) continue;
      // An edge without a style draws nothing, however it is coloured.
      if (!getXmlAttr(edge[1], 'style')) continue;
      const color = /<color\b([^>]*)\/?>/.exec(edge[2] ?? '');
      const rgb = color ? rgbOf(color[1]) : undefined;
      edges[name] = rgb ?? '000000';
    }
    if (Object.values(edges).some(Boolean)) style.borders = edges;
    borders.push(style);
  }
  return borders;
}

/** The formats the file declares, by the number the cells name them with. */
function parseNumFmts(stylesXml: string): Map<number, string> {
  const formats = new Map<number, string>();
  for (const match of stylesXml.matchAll(/<numFmt\b([^>]*)\/?>/g)) {
    const id = Number(getXmlAttr(match[1], 'numFmtId'));
    const code = getXmlAttr(match[1], 'formatCode');
    if (Number.isFinite(id) && code) formats.set(id, code);
  }
  return formats;
}

/** The styles the cells name, in the order the file's list holds them. */
function parseCellXfs(
  stylesXml: string,
  fonts: CellStyle[],
  fills: CellStyle[],
  borders: CellStyle[],
  numFmts: Map<number, string>
): CellStyle[] {
  const block = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(stylesXml)?.[1] ?? '';
  const xfs: CellStyle[] = [];
  const xfRe = /<xf\b([^>]*?)(?:\/>|>([\s\S]*?)<\/xf>)/g;
  for (const match of block.matchAll(xfRe)) {
    const attrs = match[1];
    const body = match[2] ?? '';
    const font = fonts[Number(getXmlAttr(attrs, 'fontId') ?? '0')] ?? {};
    const fill = fills[Number(getXmlAttr(attrs, 'fillId') ?? '0')] ?? {};
    const border = borders[Number(getXmlAttr(attrs, 'borderId') ?? '0')] ?? {};
    const style: CellStyle = { ...font, ...fill, ...border };

    const numFmtId = Number(getXmlAttr(attrs, 'numFmtId') ?? '0');
    const code = numFmts.get(numFmtId) ?? BUILTIN_FORMATS[numFmtId];
    if (code && code !== 'General') {
      style.formatCode = code;
      const inferred = excelFormatToNumFmt(code);
      if (inferred) style.numFmt = inferred;
      if (style.numFmt === 'number') {
        const decimals = excelFormatDecimals(code);
        if (decimals !== undefined) style.decimals = decimals;
      }
      const currencyCode = currencyCodeFromExcelFormat(code);
      if (currencyCode) style.currencyCode = currencyCode;
    }

    const alignment = /<alignment\b([^>]*)\/?>/.exec(body);
    if (alignment) {
      const horizontal = getXmlAttr(alignment[1], 'horizontal');
      if (horizontal === 'left' || horizontal === 'center' || horizontal === 'right') {
        style.align = horizontal;
      }
      if (getXmlAttr(alignment[1], 'wrapText') === '1') style.wrap = true;
      const vertical = getXmlAttr(alignment[1], 'vertical');
      // The grid spells the middle of the cell the way a table does; the file the way a page does.
      if (vertical === 'top' || vertical === 'bottom') style.valign = vertical;
      else if (vertical === 'center') style.valign = 'middle';
    }
    // Every cell of the file is locked until its entry opens it.
    if (/<protection\b[^>]*\blocked="0"/.test(body)) style.locked = false;
    xfs.push(style);
  }
  return xfs;
}

/** The cell a reference names; the letters are the column, the digits the row. */
function parseRef(ref: string): { row: number; col: number } | null {
  const match = /^([A-Z]+)(\d+)$/.exec(ref.replace(/\$/g, ''));
  if (!match) return null;
  let col = 0;
  for (const ch of match[1]) col = col * 26 + (ch.charCodeAt(0) - 64);
  return { row: Number(match[2]) - 1, col: col - 1 };
}

const decodeEntry = (content: ArrayBuffer | Uint8Array): string =>
  new TextDecoder().decode(content instanceof Uint8Array ? content : new Uint8Array(content));

/**
 * The styles of every sheet of a workbook, keyed by the sheet's name. A file whose styles
 * part cannot be read yields no styles; the rest of the file is still worth reading.
 */
export function parseXlsxCellStyles(
  bytes: Uint8Array<ArrayBuffer>
): Map<string, Record<string, CellStyle>> {
  const result = new Map<string, Record<string, CellStyle>>();
  try {
    const cfb = XLSX.CFB.read(bytes, { type: 'array' });
    const read = (path: string): string | null => {
      const index = cfb.FullPaths.findIndex(
        (fullPath: string) => fullPath.replace(/^Root Entry\//, '') === path
      );
      if (index === -1) return null;
      const entry = cfb.FileIndex[index];
      return entry?.content ? decodeEntry(entry.content as Uint8Array) : null;
    };

    const stylesXml = read('xl/styles.xml');
    if (!stylesXml) return result;
    const numFmts = parseNumFmts(stylesXml);
    const xfs = parseCellXfs(
      stylesXml,
      parseFonts(stylesXml),
      parseFills(stylesXml),
      parseBorders(stylesXml),
      numFmts
    );
    if (xfs.length === 0) return result;

    for (const [name, path] of sheetPaths(read)) {
      const sheetXml = read(path);
      if (!sheetXml) continue;
      const styles: Record<string, CellStyle> = {};
      for (const match of sheetXml.matchAll(/<c\b([^>]*?)\/?>/g)) {
        const index = Number(getXmlAttr(match[1], 's'));
        if (!Number.isFinite(index)) continue;
        const style = xfs[index];
        if (!style || Object.keys(style).length === 0) continue;
        const ref = getXmlAttr(match[1], 'r');
        const addr = ref ? parseRef(ref) : null;
        if (!addr) continue;
        styles[styleKey(addr.row, addr.col)] = style;
      }
      if (Object.keys(styles).length > 0) result.set(name, styles);
    }
  } catch {
    // A file whose styles cannot be read still carries its values.
  }
  return result;
}

/**
 * The path of every sheet's part: the workbook names the sheets, the relations name their
 * files. A file that does not say so keeps the order the parts are numbered in.
 */
export function sheetPaths(read: (path: string) => string | null): Array<[string, string]> {
  const workbookXml = read('xl/workbook.xml');
  const relsXml = read('xl/_rels/workbook.xml.rels');
  const relations = new Map<string, string>();
  for (const match of (relsXml ?? '').matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = getXmlAttr(match[1], 'Id');
    const target = getXmlAttr(match[1], 'Target');
    if (!id || !target) continue;
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    relations.set(id, path);
  }

  const paths: Array<[string, string]> = [];
  if (workbookXml) {
    for (const match of workbookXml.matchAll(/<sheet\b([^>]*)\/?>/g)) {
      const name = getXmlAttr(match[1], 'name');
      const id = getXmlAttr(match[1], 'r:id');
      if (!name) continue;
      const path = id ? relations.get(id) : undefined;
      // The attribute was decoded once already; a second time would turn a sheet literally named `A&lt;B` into `A<B`.
      paths.push([name, path ?? `xl/worksheets/sheet${paths.length + 1}.xml`]);
    }
  }
  if (paths.length > 0) return paths;

  // A workbook that names no sheet: the parts are numbered in the order they stand.
  const parts = read('xl/worksheets/sheet1.xml');
  return parts ? [['Sheet1', 'xl/worksheets/sheet1.xml']] : [];
}
