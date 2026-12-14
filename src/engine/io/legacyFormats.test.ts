import { describe, expect, it } from 'vitest';
import { foreignFormatProblem, textKind, type TextKind } from './legacyFormats';
import { parseWorkbookBuffer } from './index';
import { importError, textBytes, toBuffer } from './testFixtures';

describe('textKind', () => {
  it.each<[string, TextKind]>([
    ['<table><tr><td>a</td></tr></table>', 'markup'],
    ['\n  <Workbook/>', 'markup'],
    ['\u{f000}<td>a</td>', 'markup'],
    ['ID;PWXL;N;E\n', 'sylk'],
    // Chosen by its first characters, but the reader steps back to the delimited parser.
    ['IDX,Price\n', 'sylk'],
    ['Id;Name\n', 'delimited'],
    ['TABLE\n0,1\n', 'dif'],
    ['TABLE,Price\n', 'dif'],
    ['{\\rtf1\\ansi', 'rtf'],
    ['{nope}', 'delimited'],
    ['  socialcalc:version:1.5\n', 'socialcalc'],
    ['\tsocialcalc:version:1.5\n', 'delimited'],
    ['\n\na,b\n', 'delimited'],
    ['\u{d800}<td>a</td>', 'delimited'],
  ])('sorts %j as %s', (text, kind) => {
    expect(textKind(text)).toBe(kind);
  });
});

describe('foreignFormatProblem', () => {
  const label = 'File "legacy.txt"';

  it.each<[string, string, RegExp]>([
    ['SYLK', 'ID;PWXL;N;E\nC;X1;Y1;K42\nE\n', /SYLK/],
    ['SYLK', 'ID;PSCALC3\nP;P0\nF;X0;Y0\nC;Y1;X1;KName\nE\n', /SYLK/],
    ['SYLK', 'ID;P\n\n  C;Y1;X1;K1  \nE', /SYLK/],
    ['SYLK', 'ID;P\r\nC;Y1;X1;K1\r\nE', /SYLK/],
    ['DIF', 'TABLE\n0,1\n"Sheet"\n-1,0\nBOT\n1,0\n"V"\n-1,0\nEOD\n', /DIF/],
    ['RTF', '{\\rtf1\\ansi\\trowd a\\cell\\row}', /RTF/],
    ['SocialCalc', 'socialcalc:version:1.5\ncell:A1:t:x\n', /SocialCalc/],
  ])('refuses %s', (_format, text, pattern) => {
    const kind = textKind(text);
    expect(kind).not.toBe('delimited');
    expect(foreignFormatProblem(kind, text, label)).toMatch(pattern);
  });

  it.each<[string, string]>([
    ['a table whose ID header has no program name', 'ID;Name\nC;X1;K42\n'],
    ['cell records without coordinates', 'ID;P\nC;Kunde\n1;x\n'],
    ['coordinates in the old notation', 'ID;PWXL;N;E\nC;X=1;Y=1;K42\nE\n'],
    ['an unknown record before the cells', 'ID;PWXL;N;E\nGARBAGE\nC;X1;Y1;K1\n'],
    ['an unknown record after the cells', 'ID;PWXL;N;E\nC;X1;Y1;K1\nGARBAGE\n'],
    ['a first line that only starts with TABLE', 'TABLE 0,1\n'],
  ])('lets %s pass to the delimited import', (_label, text) => {
    const kind = textKind(text);
    expect(kind).not.toBe('delimited');
    expect(foreignFormatProblem(kind, text, label)).toBeNull();
  });
});

describe('line based legacy formats', () => {
  it.each<[string, string, RegExp]>([
    ['SYLK', 'ID;PWXL;N;E\nP;PGeneral\nC;X1;Y1;K42\nE\n', /SYLK/],
    ['DIF', 'TABLE\n0,1\n"Sheet"\nVECTORS\n0,1\n""\n-1,0\nBOT\n1,0\n"V"\n-1,0\nEOD\n', /DIF/],
    ['RTF', '{\\rtf1\\ansi\\trowd a\\cell b\\cell\\row}', /RTF/],
    ['SocialCalc', 'socialcalc:version:1.5\ncell:A1:t:x\n', /SocialCalc/],
  ])('refuses %s files with a hint instead of parsing them', (_format, text, pattern) => {
    const error = importError(textBytes(text), 'legacy.txt');
    expect(error).toMatchObject({ name: 'ImportError', code: 'structure' });
    expect(error.message).toContain('legacy.txt');
    expect(error.message).toMatch(pattern);
    expect(error.message).toMatch(/CSV/);
  });

  it('never hands SYLK coordinates to the library', () => {
    // Without a program name in the header this is not recognised as SYLK and read as text.
    const hostile = textBytes('ID\nC;Y99999999999;X1;K42\nE\n');
    const started = Date.now();

    const [sheet] = parseWorkbookBuffer(toBuffer(hostile), 'legacy.slk');

    // The coordinate asks the library for a hundred billion rows, which crashes the tab.
    expect(Date.now() - started).toBeLessThan(2000);
    expect(sheet.data).toEqual([
      ['ID', null, null, null],
      ['C', 'Y99999999999', 'X1', 'K42'],
      ['E', null, null, null],
    ]);
  });

  it('refuses RTF before its slow row search starts', () => {
    const rtf = textBytes(`{\\rtf1 ${'\\trowd '.repeat(60_000)}`);
    const started = Date.now();

    expect(importError(rtf, 'legacy.rtf').message).toMatch(/RTF/);

    // The library needs half a minute for this many unfinished rows.
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('still imports semicolon tables whose lines share SYLK record names', () => {
    const csv = textBytes('ID;Name;Price\none;Alice;nine\nC;X-ray;twelve\nP;Bus;two\n');
    expect(parseWorkbookBuffer(toBuffer(csv), 'id-list.csv')[0].data).toEqual([
      ['ID', 'Name', 'Price'],
      ['one', 'Alice', 'nine'],
      ['C', 'X-ray', 'twelve'],
      ['P', 'Bus', 'two'],
    ]);
  });

  it('imports a comma table whose first cell is called TABLE', () => {
    const csv = textBytes('TABLE,Price\nChair,9.99\n');
    expect(parseWorkbookBuffer(toBuffer(csv), 'furniture.csv')[0].data).toEqual([
      ['TABLE', 'Price'],
      ['Chair', 9.99],
    ]);
  });

  it('imports a lone number followed by blank lines', () => {
    expect(parseWorkbookBuffer(toBuffer(textBytes('0\n\n\n')), 'zero.csv')[0].data).toEqual([[0]]);
  });

  it('bounds markup that hides behind a private use character', () => {
    const rows = Array.from({ length: 10001 }, () => '<tr><td>x</td></tr>').join('');
    expect(importError(textBytes(`\u{f000}<table>${rows}</table>`), 'hidden.xls').message).toMatch(/10001 rows/);
  });
});
