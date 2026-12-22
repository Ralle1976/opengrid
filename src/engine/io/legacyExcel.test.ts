import { describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { parseWorkbookBuffer } from './index';
import { patchZipEntry, toBuffer, workbookBytes } from './testFixtures';

const u16 = (value: number) => [value & 255, (value >> 8) & 255];
const u32 = (value: number) => [...u16(value & 0xffff), ...u16(value >>> 16)];
const record = (id: number, data: number[]) => [...u16(id), ...u16(data.length), ...data];
const bof = (kind: number) =>
  record(0x0809, [
    ...u16(0x0600),
    ...u16(kind),
    ...u16(0x0dbb),
    ...u16(0x07cc),
    ...u16(0x0001),
    ...u16(0x0006),
    ...u32(0x00000006),
  ]);
const eof = () => record(0x000a, []);

// One LABEL record, as Excel 97-2003 writes a string that is shared by no other cell: a string
// that fits into Latin-1 is stored as single bytes, any other as UTF-16.
function label(row: number, text: string): number[] {
  const latin = [...text].every((character) => character.charCodeAt(0) < 0x100);
  const bytes = latin
    ? [0, ...[...text].map((character) => character.charCodeAt(0))]
    : [1, ...[...text].flatMap((character) => u16(character.charCodeAt(0)))];
  return record(0x0204, [...u16(row), ...u16(0), ...u16(0), ...u16(text.length), ...bytes]);
}

/** An Excel 97-2003 workbook with one sheet and one column of text, built the way Excel lays it out. */
function excel97Bytes(texts: string[]): Uint8Array {
  const name = [...'Sheet1'].map((character) => character.charCodeAt(0));
  // Position of the sheet's first record, visibility, kind, length and flags of the name, the name.
  const boundsheet = (position: number) =>
    record(0x0085, [...u32(position), ...u16(0), 0, name.length, 0, ...name]);
  const head = [...bof(0x0005), ...record(0x0042, u16(1252))];
  const position = head.length + boundsheet(0).length + eof().length;
  const stream = [
    ...head,
    ...boundsheet(position),
    ...eof(),
    ...bof(0x0010),
    ...texts.flatMap((text, row) => label(row, text)),
    ...eof(),
  ];
  const cfb = XLSX.CFB.utils.cfb_new();
  XLSX.CFB.utils.cfb_add(cfb, '/Workbook', new Uint8Array(stream));
  return new Uint8Array(XLSX.CFB.write(cfb, { type: 'array' }) as ArrayBuffer);
}

// The library is used without its code page tables, and an Excel 97-2003 file needs none. Loading
// them is not the fix it looks like: with 0.20.3 they make the library read the UTF-16 string of a
// LABEL record byte by byte. What is lost without them is recorded in SECURITY.md.
describe('an Excel 97-2003 file', () => {
  it('keeps the text of a Latin-1 string and of a UTF-16 string', () => {
    const texts = ['M\u00fcller', '\u20ac 100', '\u201eTest\u201c \u2013 ok', '\u041c\u043e\u0441\u043a\u0432\u0430'];
    const [sheet] = parseWorkbookBuffer(toBuffer(excel97Bytes(texts)), 'list.xls');
    expect(sheet.data.map((row) => row[0])).toEqual(texts);
  });

  it('imports an .xls with an unknown record and an .ods with conditional number formats without console.error', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      // Unknown BIFF record 0xffff between BOF and LABEL triggers SheetJS "Missing Info for XLS Record 0xffff".
      const name = [...'Sheet1'].map((character) => character.charCodeAt(0));
      const boundsheet = (position: number) =>
        record(0x0085, [...u32(position), ...u16(0), 0, name.length, 0, ...name]);
      const head = [...bof(0x0005), ...record(0x0042, u16(1252))];
      const position = head.length + boundsheet(0).length + eof().length;
      const stream = [
        ...head,
        ...boundsheet(position),
        ...eof(),
        ...bof(0x0010),
        ...record(0xffff, [0, 0]),
        ...label(0, 'ok'),
        ...eof(),
      ];
      const cfb = XLSX.CFB.utils.cfb_new();
      XLSX.CFB.utils.cfb_add(cfb, '/Workbook', new Uint8Array(stream));
      const xlsBytes = new Uint8Array(XLSX.CFB.write(cfb, { type: 'array' }) as ArrayBuffer);
      expect(parseWorkbookBuffer(toBuffer(xlsBytes), 'legacy_excel97.xls')[0].data).toEqual([['ok']]);

      const odsBytes = patchZipEntry(workbookBytes('ods', [['Sheet1', [[42]]]]), 'content.xml', (xml) =>
        xml.replace(
          '</office:automatic-styles>',
          '<number:number-style style:name="Npos"><number:number number:decimal-places="0"/></number:number-style>' +
            '<number:number-style style:name="Ncond"><number:number number:decimal-places="0"/>' +
            '<style:map style:condition="value()&gt;0" style:apply-style-name="Npos"/></number:number-style>' +
            '</office:automatic-styles>'
        )
      );
      expect(parseWorkbookBuffer(toBuffer(odsBytes), 'real_lo.ods')[0].data).toEqual([[42]]);
      expect(errSpy).not.toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });
});
