import * as XLSX from 'xlsx';

export type SniffedFormat = 'xlsx' | 'ods' | 'xls' | 'text';
export type SniffResult = { format: SniffedFormat } | { problem: string };

const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04];
const OLE_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

function hasMagic(bytes: Uint8Array, magic: number[]): boolean {
  return magic.every((byte, index) => bytes[index] === byte);
}

export const isZip = (bytes: Uint8Array): boolean => hasMagic(bytes, ZIP_MAGIC);
export const isOleContainer = (bytes: Uint8Array): boolean => hasMagic(bytes, OLE_MAGIC);

function isSpreadsheetOds(archive: unknown): boolean {
  // XLSX.CFB is untyped; only the two members used here are described.
  const container = archive as { FullPaths?: string[] };
  const content = (XLSX.CFB.find(container, 'content.xml') ?? {}).content as Uint8Array | undefined;
  if (!content) return false;
  return new TextDecoder().decode(content).includes('<office:spreadsheet');
}

/** Decides from the bytes, not the file name, how a file has to be read. */
export function sniffSpreadsheet(bytes: Uint8Array): SniffResult {
  if (!isZip(bytes) && !isOleContainer(bytes)) return { format: 'text' };

  let archive: { FullPaths?: string[] };
  try {
    archive = XLSX.CFB.read(bytes, { type: 'array' });
  } catch {
    return { problem: 'is not a readable archive' };
  }
  const hasPart = (pattern: RegExp) => (archive.FullPaths ?? []).some((path) => pattern.test(path));

  if (hasPart(/(^|\/)EncryptionInfo$/)) {
    return { problem: 'is password-protected; remove the password before importing it' };
  }
  if (hasPart(/(^|\/)xl\/workbook\.(xml|bin)$/)) return { format: 'xlsx' };
  if (isSpreadsheetOds(archive)) return { format: 'ods' };
  if (hasPart(/(^|\/)(Workbook|Book)$/)) return { format: 'xls' };
  return { problem: 'is not a spreadsheet workbook' };
}
