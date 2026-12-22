import * as XLSX from 'xlsx';
import type { CellStyle } from '../../types/grid';
import { colIndexToLabel } from '../address';
import type { FormulaLocale } from '../formulaLocale';
import type { WorkbookEngine } from '../workbookEngine';
import { excelNumFmt } from './formats';
import { patchSheetCells, type StyledCell } from './xlsxSheetCells';
import {
  alignmentXml,
  borderXml,
  changesFont,
  escapeXml,
  fillXml,
  fontXml,
  protectionXml,
  hexColor,
  showsSomething,
  signatureOf,
  type FontBase,
} from './xlsxStyleParts';

/**
 * The community build of the spreadsheet library writes only the number format into an .xlsx;
 * fonts, fills, borders and alignment are dropped. The look of a sheet therefore has to be
 * written into the file by hand: the styles part grows the entries the grid's styles ask for,
 * and every cell that wears one names that entry.
 *
 * The library's own entries stay where they are - the new ones are appended, so the indices
 * the file already uses keep pointing at the same styles.
 */

/** Excel's limit for the formats of a workbook; a file above it is not readable. */
const MAX_STYLES = 65_000;

/**
 * The styles of a workbook, gathered so that every distinct one is written only once.
 * The numbers of the file's own entries are the base; the new ones are counted on from there.
 */
class StyleRegistry {
  public readonly fonts: string[] = [];
  public readonly fills: string[] = [];
  public readonly borders: string[] = [];
  public readonly numFmts: string[] = [];
  public readonly xfs: string[] = [];

  private readonly fontIds = new Map<string, number>();
  private readonly fillIds = new Map<string, number>();
  private readonly borderIds = new Map<string, number>();
  private readonly numFmtIds = new Map<string, number>();
  private readonly xfIds = new Map<string, number>();

  constructor(
    private readonly fontBase: number,
    private readonly fillBase: number,
    private readonly borderBase: number,
    private readonly numFmtBase: number,
    private readonly baseFont: FontBase,
    private readonly locale: FormulaLocale
  ) {}

  /** The entry that shows the given style; its number among the new entries. */
  public add(style: CellStyle): number {
    const signature = signatureOf(style);
    const existing = this.xfIds.get(signature);
    if (existing !== undefined) return existing;

    const borders = style.borders;
    const drawn = borders && Object.values(borders).some(Boolean) ? borders : undefined;
    // A style that leaves the font alone keeps the sheet's font, size and name.
    const fontId = changesFont(style)
      ? this.addTo(this.fonts, this.fontIds, fontXml(style, this.baseFont)) + this.fontBase
      : 0;
    const fillColor = hexColor(style.fillColor);
    const fillId = fillColor
      ? this.addTo(this.fills, this.fillIds, fillXml(fillColor)) + this.fillBase
      : 0;
    const borderId = drawn ? this.addTo(this.borders, this.borderIds, borderXml(drawn)) + this.borderBase : 0;
    const numFmtCode =
      style.formatCode && style.formatCode !== 'General'
        ? style.formatCode
        : style.numFmt && style.numFmt !== 'general'
          ? excelNumFmt(style.numFmt, this.locale, style.currencyCode, style.decimals)
          : undefined;
    const numFmtId = numFmtCode ? this.addNumFmt(numFmtCode) : 0;
    const alignment = alignmentXml(style);
    const protection = protectionXml(style);

    const attrs = [
      `numFmtId="${numFmtId}"`,
      `fontId="${fontId}"`,
      `fillId="${fillId}"`,
      `borderId="${borderId}"`,
      'xfId="0"',
      numFmtId === 0 ? '' : 'applyNumberFormat="1"',
      fontId === 0 ? '' : 'applyFont="1"',
      fillId === 0 ? '' : 'applyFill="1"',
      borderId === 0 ? '' : 'applyBorder="1"',
      alignment === null ? '' : 'applyAlignment="1"',
      protection === null ? '' : 'applyProtection="1"',
    ]
      .filter(Boolean)
      .join(' ');
    const index = this.xfs.length;
    const children = `${alignment ?? ''}${protection ?? ''}`;
    this.xfs.push(children ? `<xf ${attrs}>${children}</xf>` : `<xf ${attrs}/>`);
    this.xfIds.set(signature, index);
    return index;
  }

  private addNumFmt(code: string): number {
    const existing = this.numFmtIds.get(code);
    if (existing !== undefined) return existing;
    const id = this.numFmtBase + this.numFmts.length;
    this.numFmts.push(`<numFmt numFmtId="${id}" formatCode="${escapeXml(code)}"/>`);
    this.numFmtIds.set(code, id);
    return id;
  }

  private addTo(list: string[], ids: Map<string, number>, xml: string): number {
    const existing = ids.get(xml);
    if (existing !== undefined) return existing;
    const index = list.length;
    list.push(xml);
    ids.set(xml, index);
    return index;
  }
}

/** How many elements of a kind the block holds; the count attribute has to match them. */
function countElements(body: string, tag: string): number {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>|<${tag}\\s*/>`, 'g');
  return [...body.matchAll(re)].length;
}

/** Puts the entries behind the block's tag and keeps its count in step with them. */
function appendToBlock(xml: string, tag: string, childTag: string, entries: string[]): string {
  if (entries.length === 0) return xml;
  const re = new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`);
  const match = re.exec(xml);
  if (!match) return xml;
  const existing = countElements(match[2], childTag);
  const attrs = match[1].replace(/\scount="\d+"/, '');
  const body = `${match[2]}${entries.join('')}`;
  return xml.replace(re, () => `<${tag}${attrs} count="${existing + entries.length}">${body}</${tag}>`);
}

/** The formats part; a file without one gets it in front of the fonts, where the schema wants it. */
function putNumFmts(xml: string, entries: string[]): string {
  if (entries.length === 0) return xml;
  if (/<numFmts\b/.test(xml)) return appendToBlock(xml, 'numFmts', 'numFmt', entries);
  return xml.replace(
    /<styleSheet\b[^>]*>/,
    (head) => `${head}<numFmts count="${entries.length}">${entries.join('')}</numFmts>`
  );
}

/** The number the next format gets; the file's own formats keep the numbers they have. */
function nextNumFmtId(xml: string): number {
  // Only the formats the file declares itself count; the built-in numbers are spoken for.
  const ids = [...xml.matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"/g)].map((match) => Number(match[1]));
  const highest = ids.reduce((max, id) => Math.max(max, id), 163);
  return highest + 1;
}

/** The font the sheet's cells wear by default; a new font follows it in size and name. */
function fontBaseOf(stylesXml: string): FontBase {
  const block = /<fonts\b[^>]*>([\s\S]*?)<\/fonts>/.exec(stylesXml)?.[1] ?? '';
  const first = /<font\b[^>]*>([\s\S]*?)<\/font>/.exec(block)?.[1] ?? '';
  const size = /<sz\b[^>]*val="([^"]*)"/.exec(first)?.[1] ?? '11';
  const name = /<name\b[^>]*val="([^"]*)"/.exec(first)?.[1] ?? 'Calibri';
  return { size, name };
}

/** The number of the entries the file's styles part already holds. */
function baseCounts(stylesXml: string): { fonts: number; fills: number; borders: number; xfs: number } {
  const blockOf = (tag: string) =>
    new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`).exec(stylesXml)?.[1] ?? '';
  return {
    fonts: countElements(blockOf('fonts'), 'font'),
    fills: countElements(blockOf('fills'), 'fill'),
    borders: countElements(blockOf('borders'), 'border'),
    xfs: countElements(blockOf('cellXfs'), 'xf'),
  };
}

const decodeEntry = (content: ArrayBuffer | Uint8Array): string =>
  new TextDecoder().decode(content instanceof Uint8Array ? content : new Uint8Array(content));

/**
 * Puts the grid's cell styles into the .xlsx the library wrote: the styles part grows the
 * fonts, fills, borders and formats the styles ask for, and every styled cell names the
 * entry that shows it. A file that resists the rewrite keeps its bytes.
 */
export function injectXlsxCellStyles(
  bytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  try {
    const cfb = XLSX.CFB.read(bytes, { type: 'array' });
    const findEntry = (path: string) => {
      const index = cfb.FullPaths.findIndex(
        (fullPath: string) => fullPath.replace(/^Root Entry\//, '') === path
      );
      if (index === -1) return null;
      const entry = cfb.FileIndex[index];
      return entry?.content ? entry : null;
    };

    const stylesEntry = findEntry('xl/styles.xml');
    if (!stylesEntry) return bytes;

    const sheets = engine.getSheets();
    // The styles of the whole workbook, gathered per sheet.
    const stylesPerSheet = sheets.map((sheet) =>
      Object.entries(sheet.styles).filter(([, style]) => showsSomething(style))
    );
    const distinct = new Set<string>();
    for (const styles of stylesPerSheet) {
      for (const [, style] of styles) distinct.add(signatureOf(style));
    }
    if (distinct.size === 0) return bytes;
    // A workbook with more styles than Excel can hold would be a file nobody could open.
    if (distinct.size > MAX_STYLES) return bytes;

    const stylesXml = decodeEntry(stylesEntry.content as Uint8Array);
    const base = baseCounts(stylesXml);
    const registry = new StyleRegistry(
      base.fonts,
      base.fills,
      base.borders,
      nextNumFmtId(stylesXml),
      fontBaseOf(stylesXml),
      engine.getLocale()
    );

    const cellsPerSheet: StyledCell[][] = [];
    for (const styles of stylesPerSheet) {
      const cells: StyledCell[] = [];
      for (const [key, style] of styles) {
        const [row, col] = key.split(':').map(Number);
        if (!Number.isInteger(row) || !Number.isInteger(col)) continue;
        const index = registry.add(style);
        cells.push({
          ref: `${colIndexToLabel(col)}${row + 1}`,
          index: base.xfs + index,
        });
      }
      cellsPerSheet.push(cells);
    }

    // The styles part grows; the entries the library wrote keep their numbers.
    const blocks: Array<[string, string, string[]]> = [
      ['fonts', 'font', registry.fonts],
      ['fills', 'fill', registry.fills],
      ['borders', 'border', registry.borders],
      ['cellXfs', 'xf', registry.xfs],
    ];
    const withStyles = putNumFmts(
      blocks.reduce(
        (xml, [tag, child, entries]) => appendToBlock(xml, tag, child, entries),
        stylesXml
      ),
      registry.numFmts
    );
    const encoded = new TextEncoder().encode(withStyles);
    stylesEntry.content = encoded;
    stylesEntry.size = encoded.length;

    // Every sheet names the styles of its cells.
    cellsPerSheet.forEach((cells, index) => {
      if (cells.length === 0) return;
      const entry = findEntry(`xl/worksheets/sheet${index + 1}.xml`);
      if (!entry) return;
      const before = decodeEntry(entry.content as Uint8Array);
      const patched = patchSheetCells(before, cells);
      if (patched === before) return;
      const sheetBytes = new TextEncoder().encode(patched);
      entry.content = sheetBytes;
      entry.size = sheetBytes.length;
    });

    const written = XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip' });
    return new Uint8Array(written);
  } catch {
    return bytes;
  }
}
