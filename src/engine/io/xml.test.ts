import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, buildXlsxBytes, parseWorkbookFile } from './index';
import { readZipEntry, toBuffer } from './testFixtures';
import { decodeXmlEntities, escapeXmlText, getXmlAttr } from './xml';

describe('XML entity decoding (M1)', () => {
  it('decodes every entity exactly once, ampersand last', () => {
    expect(decodeXmlEntities('&amp;lt; &amp;#38; &lt; &gt; &quot; &apos; &#65; &#x42; &bogus;')).toBe(
      `&lt; &#38; < > " ' A B &bogus;`
    );
  });

  it('keeps invalid numeric references as they are', () => {
    expect(decodeXmlEntities('&#x110000; &#; &#xyz; &#xD800;')).toBe('&#x110000; &#; &#xyz; �');
  });

  it('resolves entities inside attribute values', () => {
    expect(getXmlAttr('table:name="A&amp;lt;B" table:style-name="co1"', 'table:name')).toBe('A&lt;B');
  });
});
describe('XML 1.0 well-formedness (sec-key:io-xml)', () => {
  it.each<[string, string, string]>([
    ['a NUL control character', 'A' + String.fromCharCode(0) + 'B', 'AB'],
    ['a backspace control character', 'A' + String.fromCharCode(8) + 'B', 'AB'],
    ['a vertical tab', 'A' + String.fromCharCode(11) + 'B', 'AB'],
    ['a form feed', 'A' + String.fromCharCode(12) + 'B', 'AB'],
    ['a DEL control character', 'A' + String.fromCharCode(127) + 'B', 'AB'],
    ['a surrogate half', 'A' + String.fromCharCode(0xd800) + 'B', 'AB'],
  ])('strips %s before escaping', (_label: string, input: string, expected: string) => {
    expect(escapeXmlText(input)).toBe(expected);
  });

  it('keeps XML 1.0-legal whitespace (tab, newline, carriage return)', () => {
    expect(escapeXmlText('a\tb\rc\nd')).toBe('a\tb\rc\nd');
  });

  it('still escapes markup after stripping controls', () => {
    expect(escapeXmlText('A' + String.fromCharCode(0) + '<b&c\'d\'e')).toBe('A&lt;b&amp;c&apos;d&apos;e');
  });
});

describe('XML 1.0 well-formedness on the way in (sec-key:io-xml)', () => {
  it.each<[string, string, string]>([
    ['a NUL as a numeric reference', 'A&#0;B', 'AB'],
    ['a control character as a numeric reference', 'A&#1;B', 'AB'],
    ['a vertical tab as a hexadecimal reference', 'A&#xB;B', 'AB'],
    ['a C1 control as a numeric reference', 'A&#159;B', 'AB'],
    ['a non-character as a hexadecimal reference', 'A&#xFFFE;B', 'AB'],
    ['a control character that stands in the text itself', 'A' + String.fromCharCode(11) + 'B', 'AB'],
  ])('strips %s', (_label: string, input: string, expected: string) => {
    expect(decodeXmlEntities(input)).toBe(expected);
  });

  it('keeps a character beyond the basic plane whole', () => {
    const text = 'A' + String.fromCodePoint(0x1f600) + 'B';
    expect(decodeXmlEntities(text)).toBe(text);
    expect(escapeXmlText(text)).toBe(text);
  });
});

describe('a defined-name comment and a validation message on their way through a file (sec-key:io-xml)', () => {
  it.each(['xlsx', 'ods'] as const)(
    'leave behind what XML 1.0 may not hold, and keep the rest of an .%s',
    (kind) => {
      const nul = String.fromCharCode(0);
      // The library reads the comment of a name in an .xlsx byte by byte, so the text stays
      // inside Latin-1 here; what this is about is the characters XML 1.0 may not hold.
      const engine = new WorkbookEngine('en');
      engine.loadSheets([{ name: 'Data', data: [['ok']] }]);
      const [sheet] = engine.getSheets();
      engine.names.define({
        name: 'Note',
        expression: '42',
        comment: `VAT${nul} <19%> & "more"`,
        contextSheetId: sheet.id,
      });
      engine.setValidations(0, [
        {
          minRow: 0,
          maxRow: 0,
          minCol: 0,
          maxCol: 0,
          type: 'list',
          formula1: 'Yes,No',
          errorStyle: 'stop',
          errorTitle: `Pick${nul}one`,
          error: `Only Yes or No${nul}`,
        },
      ]);
      const bytes = kind === 'xlsx' ? buildXlsxBytes(engine, ['Data']) : buildOdsBytes(engine, ['Data']);
      engine.destroy();

      const parts = kind === 'xlsx' ? ['xl/workbook.xml', 'xl/worksheets/sheet1.xml'] : ['content.xml'];
      for (const part of parts) {
        const doc = new DOMParser().parseFromString(readZipEntry(bytes, part), 'text/xml');
        expect(doc.querySelector('parsererror')?.textContent ?? null).toBeNull();
      }

      const parsed = parseWorkbookFile(toBuffer(bytes), `book.${kind}`);
      expect(parsed.definedNames).toEqual([{ name: 'Note', expression: '=42', comment: 'VAT <19%> & "more"' }]);
      expect(parsed.sheets[0].validations?.[0]).toMatchObject({
        errorTitle: 'Pickone',
        error: 'Only Yes or No',
      });
    }
  );
});

