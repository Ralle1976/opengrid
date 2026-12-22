import * as XLSX from 'xlsx';
import { clampFreeze } from '../freezePanes';
import type { WorkbookEngine } from '../workbookEngine';
import { escapeXmlText } from './xml';

/**
 * OpenDocument stores a sheet's view — the frozen band among it — in `settings.xml`, not in
 * `content.xml`. LibreOffice pins the band by position in twips (1/20 pt), not by row count,
 * so both directions convert over the default row height of a uniform grid.
 */
export const ODS_ROW_TWIPS = 256;
const SPLIT_FROZEN = 2;

export interface OdsFreezeBand {
  rows: number;
  cols: number;
}

/** The settings.xml of a workbook whose frozen bands are the ones given, one entry per sheet. */
export function buildOdsSettingsXml(tables: Array<{ name: string; rows: number; cols: number }>): string {
  const entries = tables.map((table) => tableEntryXml(table.name, table.rows, table.cols)).join('');
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<office:document-settings' +
    ' xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"' +
    ' xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"' +
    ' office:version="1.2">' +
    '<office:settings>' +
    '<config:config-item-set config:name="ooo:view-settings">' +
    '<config:config-item-map-indexed config:name="Views">' +
    '<config:config-item-map-entry>' +
    '<config:config-item config:name="ViewId" config:type="string">view1</config:config-item>' +
    `<config:config-item config:name="ActiveTable" config:type="string">${escapeXmlText(tables[0]?.name ?? 'Sheet1')}</config:config-item>` +
    `<config:config-item-map-named config:name="Tables">${entries}</config:config-item-map-named>` +
    '</config:config-item-map-entry>' +
    '</config:config-item-map-indexed>' +
    '</config:config-item-set>' +
    '</office:settings>' +
    '</office:document-settings>'
  );
}

function configItem(name: string, type: string, value: number): string {
  return `<config:config-item config:name="${name}" config:type="${type}">${value}</config:config-item>`;
}

/** One `Tables` entry of the view settings, with its split items and positions. */
export function tableEntryXml(name: string, rows: number, cols: number): string {
  const items = [
    configItem('CursorPositionX', 'int', 0),
    configItem('CursorPositionY', 'int', 0),
    configItem('HorizontalSplitMode', 'short', cols > 0 ? SPLIT_FROZEN : 0),
    configItem('HorizontalSplitTwips', 'int', cols * ODS_ROW_TWIPS),
    configItem('VerticalSplitMode', 'short', rows > 0 ? SPLIT_FROZEN : 0),
    configItem('VerticalSplitTwips', 'int', rows * ODS_ROW_TWIPS),
    configItem('PositionRight', 'int', 0),
    configItem('PositionBottom', 'int', 0),
    configItem('PositionLeft', 'int', 0),
    configItem('PositionTop', 'int', 0),
  ].join('');
  return `<config:config-item-map-entry config:name="${escapeXmlText(name)}">${items}</config:config-item-map-entry>`;
}

const ENTRY_RE = /<config:config-item-map-entry\s+config:name="([^"]*)">([\s\S]*?)<\/config:config-item-map-entry>/g;
const MODE_ITEM = (split: 'HorizontalSplitMode' | 'VerticalSplitMode') =>
  new RegExp(`<config:config-item[^>]*config:name="${split}"[^>]*>(\\d+)</config:config-item>`);
const TWIPS_ITEM = (split: 'HorizontalSplitTwips' | 'VerticalSplitTwips') =>
  new RegExp(`<config:config-item[^>]*config:name="${split}"[^>]*>(\\d+)</config:config-item>`);

/** The frozen band of every sheet the settings.xml names, keyed by sheet name. */
export function parseOdsSettingsFreeze(settingsXml: string): Map<string, OdsFreezeBand> {
  const bands = new Map<string, OdsFreezeBand>();
  let match: RegExpExecArray | null;
  ENTRY_RE.lastIndex = 0;
  while ((match = ENTRY_RE.exec(settingsXml)) !== null) {
    const name = match[1];
    const body = match[2];
    // Only a table entry carries split items; a view entry has no name of its own.
    if (!/SplitMode/.test(body)) continue;
    const vMode = Number(MODE_ITEM('VerticalSplitMode').exec(body)?.[1] ?? 0);
    const hMode = Number(MODE_ITEM('HorizontalSplitMode').exec(body)?.[1] ?? 0);
    const vTwips = Number(TWIPS_ITEM('VerticalSplitTwips').exec(body)?.[1] ?? 0);
    const hTwips = Number(TWIPS_ITEM('HorizontalSplitTwips').exec(body)?.[1] ?? 0);
    bands.set(name, {
      rows: vMode === SPLIT_FROZEN ? Math.max(1, Math.round(vTwips / ODS_ROW_TWIPS)) : 0,
      cols: hMode === SPLIT_FROZEN ? Math.max(1, Math.round(hTwips / ODS_ROW_TWIPS)) : 0,
    });
  }
  return bands;
}

/** The frozen band of a sheet, read back as grid counts, cut to what the sheet can hold. */
export function freezeOfOdsBand(band: OdsFreezeBand | undefined, sheet: { rows: number; cols: number }) {
  return clampFreeze(band?.rows ?? 0, band?.cols ?? 0, sheet);
}

/** The frozen band of every sheet in the package's settings.xml, keyed by sheet name. */
export function parseOdsSettingsFromBuffer(buffer: ArrayBuffer): Map<string, OdsFreezeBand> {
  try {
    const cfb = XLSX.CFB.read(new Uint8Array(buffer), { type: 'array' });
    const entry = XLSX.CFB.find(cfb, 'settings.xml');
    if (!entry?.content) return new Map();
    const xml = new TextDecoder().decode(
      entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content)
    );
    return parseOdsSettingsFreeze(unescapeXml(xml));
  } catch {
    return new Map();
  }
}

/** A settings.xml may name a sheet `A&lt;B`; the parser reads the file's characters, not its entities. */
function unescapeXml(xml: string): string {
  return xml
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

const decodeEntry = (content: ArrayBuffer | Uint8Array | Buffer): string =>
  new TextDecoder().decode(content instanceof Uint8Array ? content : new Uint8Array(content));

const TABLES_RE = /(<config:config-item-map-named\s+config:name="Tables">)([\s\S]*?)(<\/config:config-item-map-named>)/;
const NAMED_ENTRY_RE = /<config:config-item-map-entry\s+config:name="([^"]*)">[\s\S]*?<\/config:config-item-map-entry>/g;

/**
 * Writes the frozen band of every sheet into `settings.xml` — the part of the OpenDocument
 * package that keeps view settings, and which the library does not create. A settings.xml a
 * LibreOffice file brought along gets its table entries refreshed; a missing one is added
 * together with its manifest entry, so the package stays one LibreOffice can open.
 */
export function injectOdsSettings(
  odsBytes: Uint8Array<ArrayBuffer>,
  engine: WorkbookEngine
): Uint8Array<ArrayBuffer> {
  try {
    const cfb = XLSX.CFB.read(odsBytes, { type: 'array' });
    const tables = engine
      .getSheets()
      .map((sheet) => ({ name: sheet.name, rows: sheet.frozenRows ?? 0, cols: sheet.frozenCols ?? 0 }));

    const settingsEntry = XLSX.CFB.find(cfb, 'settings.xml');
    if (settingsEntry?.content) {
      const updated = updateSettingsTables(decodeEntry(settingsEntry.content), tables);
      if (updated === null) return odsBytes;
      const encoded = new TextEncoder().encode(updated);
      settingsEntry.content = encoded;
      settingsEntry.size = encoded.length;
    } else {
      const encoded = new TextEncoder().encode(buildOdsSettingsXml(tables));
      XLSX.CFB.utils.cfb_add(cfb, 'settings.xml', encoded);
    }

    // The container view names the manifest by its full path or by its leaf, depending on who wrote the zip.
    const manifestEntry = XLSX.CFB.find(cfb, '/META-INF/manifest.xml') ?? XLSX.CFB.find(cfb, 'manifest.xml');
    if (manifestEntry?.content) {
      const xml = decodeEntry(manifestEntry.content);
      if (!xml.includes('full-path="settings.xml"')) {
        const fileEntry = '<manifest:file-entry manifest:full-path="settings.xml" manifest:media-type="text/xml"/>';
        const patched = xml.includes('</manifest:manifest>')
          ? xml.replace('</manifest:manifest>', `${fileEntry}</manifest:manifest>`)
          : xml.replace(/<manifest:manifest\b([^>]*)\/>/, `<manifest:manifest$1>${fileEntry}</manifest:manifest>`);
        const encoded = new TextEncoder().encode(patched);
        manifestEntry.content = encoded;
        manifestEntry.size = encoded.length;
      }
    }

    const written = XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip' });
    return new Uint8Array(written);
  } catch {
    return odsBytes;
  }
}

/**
 * Refreshes the frozen band inside an existing settings.xml. A file whose settings keep no
 * `Tables` map (a producer that hides its view settings from the package) stays as it is:
 * rewriting foreign settings blind could lose more than the band it adds.
 */
function updateSettingsTables(
  xml: string,
  tables: Array<{ name: string; rows: number; cols: number }>
): string | null {
  const match = TABLES_RE.exec(xml);
  if (!match) return null;
  const byName = new Map(tables.map((table) => [table.name, table]));
  let rewritten = '';
  let seen = new Set<string>();
  let entryMatch: RegExpExecArray | null;
  NAMED_ENTRY_RE.lastIndex = 0;
  while ((entryMatch = NAMED_ENTRY_RE.exec(match[2])) !== null) {
    const name = entryMatch[1];
    seen.add(name);
    const table = byName.get(name);
    rewritten += table ? tableEntryXml(table.name, table.rows, table.cols) : entryMatch[0];
  }
  for (const table of tables) {
    if (!seen.has(table.name)) rewritten += tableEntryXml(table.name, table.rows, table.cols);
  }
  // A sheet name may hold `$`; the replacement runs as a function so none of it is read as a pattern.
  return xml.replace(TABLES_RE, (_whole, before, _body, after) => `${before}${rewritten}${after}`);
}
