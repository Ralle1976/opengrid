// The fixtures the formula-guard tests share: the two calls another program would
// answer, the parsing of a workbook of bytes, and the part of a package a sheet
// stands in.

import { parseWorkbookFile } from './index';
import { readZipEntry, toBuffer } from './testFixtures';

// What would make another program act: a call into the network, and a call down a pipe to a program.
export const NET = 'WEBSERVICE("https://example.invalid/feed")';
export const DDE = "CMD|' /C calc'!A0";

export const parsedOf = (bytes: Uint8Array, filename: string) => parseWorkbookFile(toBuffer(bytes), filename);

/** The sheet of the file that holds the cells of a workbook. */
export const sheetPart = (bytes: Uint8Array, kind: 'xlsx' | 'ods'): string =>
  readZipEntry(bytes, kind === 'xlsx' ? 'xl/worksheets/sheet1.xml' : 'content.xml');

