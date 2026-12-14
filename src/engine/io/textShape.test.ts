import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  delimitedShape,
  markupProblem,
  type TableShape,
  withSeparatorDirective,
} from './textShape';

// What the parser really stores, measured the way the import measures it.
function parsedSize(text: string, separator?: string): { rows: number; cols: number } {
  const sheet = Object.values(XLSX.read(text, { type: 'string', FS: separator }).Sheets)[0];
  let rows = 0;
  let cols = 0;
  for (const [address, cell] of Object.entries(sheet)) {
    if (address.startsWith('!') || cell?.t === 'z') continue;
    const { r, c } = XLSX.utils.decode_cell(address);
    rows = Math.max(rows, r + 1);
    cols = Math.max(cols, c + 1);
  }
  return { rows, cols };
}

const samples: Array<[string, string]> = [
  ['comma table', 'a,b,c\nd,e,f\n'],
  ['CRLF table', 'a,b,c\r\nd,e,f\r\n'],
  ['lone CR table', 'a,b\rc,d\r'],
  ['semicolon table', 'a;b;c\nd;e;f'],
  ['tab table', 'a\tb\tc\nd\te\tf'],
  ['pipe table', 'a|b|c\nd|e|f'],
  ['directive', 'sep=;\na;b;c\n'],
  ['directive with CRLF', 'sep=;\r\na;b;c\r\n'],
  ['quoted line break', 'a,"b\nc",d\ne,f,g'],
  ['escaped quote', 'a,"b""c",d'],
  ['empty fields', 'a,,b\n,,\n,c,d'],
  ['quote inside a field', 'a"b,c\nd,e'],
  ['unterminated quote', 'a,"b,c\nd,e,f'],
  ['blank lines', '\n\na,b\n\n'],
  ['trailing blank lines', 'a,b\n\n\n'],
  ['only quoted empties', '"",""\n""'],
  ['padded fields', ' a , b \n'],
  ['mixed separators', 'a,b;c,d\te,f|g'],
  ['trailing separators', 'a,,,'],
  ['no trailing newline', 'a,b\nc,d'],
  ['leading newline', '\na,b\n'],
  ['wide line', `x${','.repeat(300)}`],
  ['tall column', Array.from({ length: 257 }, () => 'x').join('\n')],
];

describe('delimitedShape', () => {
  it.each(samples)('predicts the parsed size of a %s', (_label, text) => {
    const shape: TableShape = delimitedShape(text);
    const { separator, ...size } = shape;

    expect(size).toEqual(parsedSize(text, separator));
    expect(parsedSize(text)).toEqual(size);
    // The import hands the library this form of the text.
    expect(parsedSize(withSeparatorDirective(text, separator), separator)).toEqual(size);
  });

  it('leaves a text that brings its own directive alone', () => {
    expect(withSeparatorDirective('sep=;\na;b', ',')).toBe('sep=;\na;b');
    expect(withSeparatorDirective('a,b\n', ',')).toBe('sep=,\na,b\n');
  });

  it('counts the fields of a single long line', () => {
    const line = Array.from({ length: 257 }, (_, i) => `c${i}`).join(',');

    expect(delimitedShape(line)).toEqual({ separator: ',', rows: 1, cols: 257 });
  });

  it('ignores empty trailing fields', () => {
    expect(delimitedShape(`a${','.repeat(300)}`)).toEqual({ separator: ',', rows: 1, cols: 1 });
  });

  it('picks the most frequent separator and breaks ties in the usual order', () => {
    expect(delimitedShape('a;b;c\nd;e;f').separator).toBe(';');
    expect(delimitedShape('a\tb;c\n').separator).toBe('\t');
    expect(delimitedShape('a,b\tc\n').separator).toBe(',');
  });

  it('honours a separator directive', () => {
    expect(delimitedShape('sep=;\na,b;c\n')).toEqual({ separator: ';', rows: 1, cols: 2 });
  });

  it('lets the parser use the predicted separator', () => {
    const sheet = Object.values(XLSX.read('a,b;c', { type: 'string', FS: ';' }).Sheets)[0];

    expect(XLSX.utils.sheet_to_json(sheet, { header: 1 })).toEqual([['a,b', 'c']]);
  });
});

describe('markupProblem', () => {
  const table = (rows: number, cells: number): string =>
    `<table>${Array.from({ length: rows }, () => `<tr>${'<td>x</td>'.repeat(cells)}</tr>`).join('')}</table>`;

  it('accepts markup within the limits', () => {
    expect(markupProblem(table(10, 5), 'x')).toBeNull();
  });

  it('bounds the rows by the row tags', () => {
    expect(markupProblem(table(10001, 1), 'File "big.xls"')).toMatch(/10001 rows/);
  });

  it('bounds the cells by the cell tags', () => {
    expect(markupProblem(table(500, 201), 'File "big.xls"')).toMatch(/more than the 100000 cells/);
  });

  it('counts tags regardless of case', () => {
    expect(markupProblem('<TABLE><TR><TD>x</TD></TR></TABLE>'.repeat(10001), 'x')).toMatch(/10001 rows/);
  });
});
