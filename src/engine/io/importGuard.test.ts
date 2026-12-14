import { describe, expect, it } from 'vitest';
import { parseWorkbookBuffer } from './index';
import {
  buildXlsx,
  cfbWith,
  importError,
  textBytes,
  toBuffer,
  utf16Bytes,
  workbookBytes,
  zipWith,
} from './testFixtures';
import { zipArchive, zipEndRecordOf, zipPartsOf } from './zipFixtures';

describe('import structure validation (K2)', () => {
  it.each(['xlsx', 'ods', 'xls', 'csv', 'txt'])('rejects 8-byte garbage named .%s', (ext) => {
    const error = importError(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]), `broken.${ext}`);
    expect(error).toMatchObject({ name: 'ImportError', code: 'structure' });
    expect(error.message).toContain(`broken.${ext}`);
    // Whoever drops a damaged workbook must not be told something about a "text table".
    expect(error.message).toContain(`"broken.${ext}" is not a readable spreadsheet`);
  });

  it('rejects text that carries binary control characters', () => {
    const error = importError(textBytes('a,b\n\x01c,d\n'), 'binary.csv');
    expect(error).toMatchObject({ name: 'ImportError', code: 'structure' });
    expect(error.message).toContain('binary data');
  });

  it('rejects empty files', () => {
    const error = importError(new Uint8Array(0), 'empty.csv');
    expect(error).toMatchObject({ name: 'ImportError', code: 'structure' });
    expect(error.message).toMatch(/empty/i);
  });

  it.each<[string, Array<[string, string]>]>([
    ['a zip without spreadsheet parts', [['random/notes.txt', 'just some notes\n']]],
    ['a docx archive', [['word/document.xml', '<w:document/>']]],
    ['a zip with only an ODS mimetype', [['mimetype', 'application/vnd.oasis.opendocument.spreadsheet']]],
    ['a text document in ODF layout', [
      ['mimetype', 'application/vnd.oasis.opendocument.text'],
      ['content.xml', '<office:document-content/>'],
    ]],
  ])('rejects %s', (_label, entries) => {
    const error = importError(zipWith(entries), 'archive.xlsx');
    expect(error).toMatchObject({ name: 'ImportError', code: 'structure' });
  });

  it('rejects OLE containers that hold no workbook stream', () => {
    const error = importError(cfbWith(['/WordDocument', '/1Table']), 'word.xls');
    expect(error).toMatchObject({ name: 'ImportError', code: 'structure' });
  });

  it('reports password-protected workbooks instead of a parser error', () => {
    const error = importError(cfbWith(['/EncryptionInfo', '/EncryptedPackage']), 'secret.xlsx');
    expect(error).toMatchObject({ name: 'ImportError', code: 'structure' });
    expect(error.message).toMatch(/password/i);
  });

  it('explains how to import plain text that only carries a spreadsheet extension', () => {
    const error = importError(textBytes('hello world,foo\nbar,baz'), 'misleading.xlsx');
    expect(error).toMatchObject({ name: 'ImportError', code: 'structure' });
    expect(error.message).toMatch(/\.csv/);
  });

  it('still imports the HTML table of a legacy web export that is named .xls', () => {
    const html = textBytes('<html><body><table><tr><td>a</td><td>b</td></tr></table></body></html>');
    expect(parseWorkbookBuffer(toBuffer(html), 'legacy.xls')[0].data).toEqual([['a', 'b']]);
  });

  it('rejects markup that holds no table', () => {
    const error = importError(textBytes('<html><body>just text</body></html>'), 'page.csv');
    expect(error).toMatchObject({ name: 'ImportError', code: 'structure' });
    expect(error.message).toMatch(/not a readable text table/);
  });

  it('imports a real workbook no matter which extension it carries', () => {
    const xlsx = buildXlsx([['only']]);
    expect(parseWorkbookBuffer(toBuffer(xlsx), 'renamed.csv')[0].data).toEqual([['only']]);

    const xls = workbookBytes('xls', [['Data', [['legacy']]]]);
    expect(parseWorkbookBuffer(toBuffer(xls), 'renamed.xlsx')[0].data).toEqual([['legacy']]);

    const ods = workbookBytes('ods', [['Data', [['odf']]]]);
    expect(parseWorkbookBuffer(toBuffer(ods), 'renamed.xls')[0].data).toEqual([['odf']]);
  });

  it('reports a broken spreadsheet container as an import error', () => {
    const error = importError(zipWith([['xl/workbook.xml', '<workbook/>']]), 'hollow.xlsx');
    expect(error).toMatchObject({ name: 'ImportError', code: 'parse' });
  });
});

describe('archives whose size cannot be checked (K1)', () => {
  const workbookParts = zipPartsOf(buildXlsx([['only']]));

  it('refuses an archive written the ZIP64 way', () => {
    const error = importError(zipArchive(workbookParts, { zip64: true }), 'large.xlsx');
    expect(error).toMatchObject({ name: 'ImportError', code: 'structure' });
    expect(error.message).toContain('"large.xlsx" is an archive that could not be checked for its expanded size');
  });

  it('opens the same parts when the directory is spelled the ZIP32 way', () => {
    expect(parseWorkbookBuffer(toBuffer(zipArchive(workbookParts)), 'small.xlsx')[0].data).toEqual([['only']]);
  });

  it('refuses an archive that says it holds only part of its entries', () => {
    const split = new Uint8Array(zipArchive(workbookParts));
    new DataView(split.buffer).setUint16(zipEndRecordOf(split) + 8, 0, true);
    const error = importError(split, 'part2.xlsx');
    expect(error).toMatchObject({ name: 'ImportError', code: 'structure' });
    expect(error.message).toContain('could not be checked for its expanded size');
  });

  it('refuses an archive whose end record is cut off', () => {
    const whole = zipArchive(workbookParts);
    const error = importError(whole.slice(0, whole.length - 10), 'cut.xlsx');
    expect(error).toMatchObject({ name: 'ImportError', code: 'structure' });
    expect(error.message).toContain('could not be checked for its expanded size');
  });

  it('keeps opening the files that are no archive', () => {
    // Only an archive is asked for its directory: a legacy workbook and a web export have none.
    const xls = workbookBytes('xls', [['Data', [['legacy']]]]);
    expect(parseWorkbookBuffer(toBuffer(xls), 'legacy.xls')[0].data).toEqual([['legacy']]);

    const html = textBytes('<html><body><table><tr><td>a</td></tr></table></body></html>');
    expect(parseWorkbookBuffer(toBuffer(html), 'legacy.xls')[0].data).toEqual([['a']]);
  });
});

describe('delimited text sources', () => {
  it('splits tab-separated files by tab', () => {
    expect(parseWorkbookBuffer(toBuffer(textBytes('a\tb\nc\td')), 'data.tsv')[0].data).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('honours a separator directive line', () => {
    expect(parseWorkbookBuffer(toBuffer(textBytes('sep=;\na,b;c\n')), 'data.csv')[0].data).toEqual([['a,b', 'c']]);
  });

  it('names the sheet after the file, as a name every exporter accepts', () => {
    const text = toBuffer(textBytes('a,b\n'));
    expect(parseWorkbookBuffer(text, 'notes.csv')[0].name).toBe('notes');
    expect(parseWorkbookBuffer(text, 'q4?.tsv')[0].name).toBe('q4_');
    expect(parseWorkbookBuffer(text, '.csv')[0].name).toBe('Sheet');
  });
});

describe('text decoding for delimited files', () => {
  it.each<[string, Uint8Array]>([
    ['Windows-1252', new Uint8Array([0x42, 0xfc, 0x72, 0x6f, 0x20, 0x26, 0x20, 0x43, 0x61, 0x66, 0xe9, 0x2c, 0x4d, 0xfc, 0x6e, 0x63, 0x68, 0x65, 0x6e])],
    ['UTF-8 without BOM', textBytes('Büro & Café,München')],
    ['UTF-8 with BOM', new Uint8Array([0xef, 0xbb, 0xbf, ...textBytes('Büro & Café,München')])],
    ['UTF-16 LE with BOM', utf16Bytes('Büro & Café,München', 'le')],
    ['UTF-16 BE with BOM', utf16Bytes('Büro & Café,München', 'be')],
  ])('decodes %s correctly', (_label, bytes) => {
    expect(parseWorkbookBuffer(toBuffer(bytes), 'umlaute.csv')[0].data).toEqual([
      ['Büro & Café', 'München'],
    ]);
  });
});
