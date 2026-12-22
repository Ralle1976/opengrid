import * as XLSX from 'xlsx';
import type { RawCellValue } from '../../types/grid';
import { parseWorkbookBuffer } from './index';
import type { ImportError } from './errors';
import { escapeXmlText } from './xml';

export type WorkbookSheet = [name: string, rows: RawCellValue[][]];

export const textBytes = (text: string): Uint8Array => new TextEncoder().encode(text);

export function toBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export function importError(bytes: Uint8Array, filename: string): ImportError {
  try {
    parseWorkbookBuffer(toBuffer(bytes), filename);
  } catch (error) {
    return error as ImportError;
  }
  throw new Error(`expected the import of ${filename} to fail`);
}

function bookOf(sheets: WorkbookSheet[], formulas = false): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    if (formulas) {
      rows.forEach((row, r) => {
        row.forEach((val, c) => {
          if (typeof val === 'string' && val.startsWith('=')) {
            const addr = XLSX.utils.encode_cell({ r, c });
            ws[addr] = { t: 'n', v: 0, f: val.slice(1) };
          }
        });
      });
    }
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  return wb;
}

export function workbookBytes(
  bookType: 'xlsx' | 'ods' | 'xls',
  sheets: WorkbookSheet[],
  options?: { formulas?: boolean }
): Uint8Array {
  return new Uint8Array(XLSX.write(bookOf(sheets, options?.formulas), { type: 'array', bookType }) as ArrayBuffer);
}

/** A name the way the workbook part of an Excel file keeps it. */
export interface FileDefinedName {
  name: string;
  /** The reference the way Excel spells it, without a leading sign: `Sheet1!$A$1:$A$3`. */
  ref: string;
  comment?: string;
  /** The place of the sheet a local name belongs to; absent for a name of the whole workbook. */
  sheet?: number;
}

/**
 * An Excel workbook that defines names, spelled the way Excel keeps them in its workbook
 * part. The block is written by hand: the library writes a comment without escaping it,
 * which is not what a file of Excel holds.
 */
export function xlsxWithNames(sheets: WorkbookSheet[], names: FileDefinedName[]): Uint8Array {
  const block = names
    .map((entry) => {
      const scope = entry.sheet === undefined ? '' : ` localSheetId="${entry.sheet}"`;
      const comment = entry.comment === undefined ? '' : ` comment="${escapeXmlText(entry.comment)}"`;
      return `<definedName name="${escapeXmlText(entry.name)}"${scope}${comment}>${escapeXmlText(entry.ref)}</definedName>`;
    })
    .join('');
  return patchZipEntry(workbookBytes('xlsx', sheets, { formulas: true }), 'xl/workbook.xml', (xml) =>
    xml.replace('</sheets>', `</sheets><definedNames>${block}</definedNames>`)
  );
}

export const buildXlsx = (rows: RawCellValue[][], name = 'Data'): Uint8Array =>
  workbookBytes('xlsx', [[name, rows]]);

export function zipWith(entries: Array<[name: string, content: string]>): Uint8Array {
  const zip = XLSX.CFB.utils.cfb_new();
  for (const [name, content] of entries) {
    XLSX.CFB.utils.cfb_add(zip, name, new TextEncoder().encode(content));
  }
  return new Uint8Array(XLSX.CFB.write(zip, { type: 'array', fileType: 'zip' }) as ArrayBuffer);
}

export function cfbWith(names: string[]): Uint8Array {
  const cfb = XLSX.CFB.utils.cfb_new();
  for (const name of names) {
    XLSX.CFB.utils.cfb_add(cfb, name, new TextEncoder().encode(`dummy content for ${name}`));
  }
  return new Uint8Array(XLSX.CFB.write(cfb, { type: 'array' }) as ArrayBuffer);
}

// XLSX.CFB is untyped in the bundled definitions; only what the fixtures use is described.
type ZipEntry = { content?: Uint8Array | ArrayBuffer; size?: number };

const decodeEntry = (content: ArrayBuffer | Uint8Array): string =>
  new TextDecoder().decode(content instanceof Uint8Array ? content : new Uint8Array(content));

// CFB.find only matches an entry at the root, so a nested path such as
// xl/workbook.xml is looked up by its full path instead. A caller may spell the
// name with a leading slash, the way the library's own lookup accepts it.
function zipEntryOf(bytes: Uint8Array, name: string): { cfb: any; entry: ZipEntry } {
  const cfb = XLSX.CFB.read(bytes, { type: 'array' });
  const path = name.replace(/^\//, '');
  const index = (cfb.FullPaths as string[]).findIndex(
    (fullPath) => fullPath.replace(/^Root Entry\//, '') === path
  );
  const entry = index === -1 ? null : (cfb.FileIndex[index] as ZipEntry | null);
  if (!entry?.content) throw new Error(`zip entry not found: ${name}`);
  return { cfb, entry };
}

export function readZipEntry(bytes: Uint8Array, name: string): string {
  return decodeEntry(zipEntryOf(bytes, name).entry.content as Uint8Array);
}

export function patchZipEntry(
  bytes: Uint8Array,
  name: string,
  transform: (xml: string) => string
): Uint8Array {
  const { cfb, entry } = zipEntryOf(bytes, name);
  const next = new TextEncoder().encode(transform(decodeEntry(entry.content as Uint8Array)));
  entry.content = next;
  entry.size = next.length;
  return new Uint8Array(XLSX.CFB.write(cfb, { type: 'array', fileType: 'zip' }) as ArrayBuffer);
}

/** Rewrites the uncompressed size that the central directory claims for an entry. */
export function withClaimedSize(bytes: Uint8Array, name: string, size: number): Uint8Array {
  const next = new Uint8Array(bytes);
  const view = new DataView(next.buffer);
  const entryName = new TextEncoder().encode(name);
  for (let offset = 0; offset + 46 + entryName.length <= next.length; offset++) {
    if (view.getUint32(offset, true) !== 0x02014b50) continue;
    if (!entryName.every((byte, index) => next[offset + 46 + index] === byte)) continue;
    view.setUint32(offset + 24, size, true);
    return next;
  }
  throw new Error(`central directory entry not found: ${name}`);
}

export const utf16Bytes = (text: string, endian: 'le' | 'be'): Uint8Array => {
  const out = endian === 'le' ? [0xff, 0xfe] : [0xfe, 0xff];
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    const low = code & 0xff;
    const high = code >> 8;
    out.push(...(endian === 'le' ? [low, high] : [high, low]));
  }
  return new Uint8Array(out);
};
