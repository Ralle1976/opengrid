import { describe, expect, it } from 'vitest';
import type { SheetMeta } from '../types/grid';
import {
  formatJump,
  hyperlinkAt,
  jumpFromOds,
  parseHyperlink,
  renameJumps,
  sanitizeHyperlinks,
  setHyperlink,
} from './hyperlinks';

const blankSheet = (): SheetMeta => ({
  id: 's1',
  name: 'Sheet1',
  rows: 20,
  cols: 10,
  colWidths: {},
  styles: {},
  frozenRows: 0,
  frozenCols: 0,
  merges: [],
});

describe('the links on the cells', () => {
  it('keeps a link in the spelling the workbook reads, with its hint', () => {
    const sheet = blankSheet();
    setHyperlink(sheet, 1, 2, { target: ' https://example.com ', tooltip: ' The docs ' });
    setHyperlink(sheet, 0, 0, { target: "'My Sheet'!A2" });
    expect(hyperlinkAt(sheet, 1, 2)).toEqual({ target: 'https://example.com', tooltip: 'The docs' });
    expect(hyperlinkAt(sheet, 0, 0)).toEqual({ target: "#'My Sheet'!A2" });
    expect(hyperlinkAt(sheet, 5, 5)).toBeUndefined();
    expect(hyperlinkAt(undefined, 0, 0)).toBeUndefined();
  });

  it('takes the old link off when the new one leads nowhere the grid allows, or nothing is given', () => {
    const sheet = blankSheet();
    setHyperlink(sheet, 0, 0, { target: 'https://example.com' });
    setHyperlink(sheet, 1, 1, { target: 'https://example.org' });
    setHyperlink(sheet, 0, 0, { target: 'javascript:alert(1)' });
    expect(hyperlinkAt(sheet, 0, 0)).toBeUndefined();
    setHyperlink(sheet, 1, 1, undefined);
    expect(sheet.hyperlinks).toBeUndefined();
  });

  it('reads links from a file or a session, and names a jump the way the workbook spells its sheet', () => {
    const renames = new Map([['Sales', 'Sales (2)']]);
    const raw = {
      '0:0': { target: 'https://example.com', tooltip: 'kept' },
      '1:1': { target: '#Sales!B4' },
      '2:2': { target: 'javascript:alert(1)' },
      '3:3': { target: '#No Cell' },
      '4:4': 'no object',
      '5:9': { target: 'https://outside.example' },
      '6:0': { target: 7 },
    };
    expect(sanitizeHyperlinks(raw, { rows: 10, cols: 5 }, renames)).toEqual({
      '0:0': { target: 'https://example.com', tooltip: 'kept' },
      '1:1': { target: "#'Sales (2)'!B4" },
    });
    expect(sanitizeHyperlinks({ '0:0': { target: 'ftp://example.com' } }, { rows: 10, cols: 5 }, new Map())).toBeUndefined();
    expect(sanitizeHyperlinks(undefined, { rows: 10, cols: 5 }, renames)).toBeUndefined();
  });

  it('lets a jump follow its sheet when the sheet is renamed, and keeps the record when none does', () => {
    const links = {
      '0:0': { target: '#Sheet1!B4' },
      '1:1': { target: '#Other!A1', tooltip: 'stay' },
      '2:2': { target: 'https://example.com' },
    };
    const renamed = renameJumps(links, new Map([['Sheet1', 'Ledger']]));
    expect(renamed).toEqual({
      '0:0': { target: '#Ledger!B4' },
      '1:1': { target: '#Other!A1', tooltip: 'stay' },
      '2:2': { target: 'https://example.com' },
    });
    expect(renameJumps(links, new Map([['Nobody', 'Else']]))).toBe(links);
    expect(renameJumps(undefined, new Map([['Sheet1', 'Ledger']]))).toBeUndefined();
  });
});

describe('a hyperlink target', () => {
  it('takes a web address and a mail address, trimmed', () => {
    expect(parseHyperlink(' https://example.com/page?q=1 ')).toEqual({
      ok: true,
      target: { kind: 'url', href: 'https://example.com/page?q=1' },
      stored: 'https://example.com/page?q=1',
    });
    expect(parseHyperlink('http://example.com').ok).toBe(true);
    expect(parseHyperlink('mailto:info@example.com?subject=Hi').ok).toBe(true);
    expect(parseHyperlink('HTTPS://EXAMPLE.COM').ok).toBe(true);
    expect(parseHyperlink('')).toEqual({ ok: false, reason: 'empty' });
    expect(parseHyperlink('   ')).toEqual({ ok: false, reason: 'empty' });
  });

  it('refuses every other scheme, scripts and data first of all', () => {
    const refused = [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      ' javascript:alert(1)',
      'data:text/html,<b>x</b>',
      'vbscript:msgbox',
      'file:///C:/secret',
      'ftp://example.com',
      'C:\\secret',
      '//example.com',
      '/local/path',
      'example.com',
      'https://exa mple.com',
      'https://',
      'http:///no-host',
      'mailto:',
      'https://exam\u200bple.com',
    ];
    for (const target of refused) {
      expect(parseHyperlink(target), target).toEqual({ ok: false, reason: 'scheme' });
    }
  });

  it('reads a jump inside the workbook, with the hash a file writes or without it', () => {
    expect(parseHyperlink('#Sheet1!B4')).toEqual({
      ok: true,
      target: { kind: 'cell', sheet: 'Sheet1', row: 3, col: 1 },
      stored: '#Sheet1!B4',
    });
    expect(parseHyperlink("'My Sheet'!A2")).toEqual({
      ok: true,
      target: { kind: 'cell', sheet: 'My Sheet', row: 1, col: 0 },
      stored: "#'My Sheet'!A2",
    });
    expect(parseHyperlink("#'It''s'!$C$3")).toMatchObject({ target: { kind: 'cell', sheet: "It's", row: 2, col: 2 } });
    expect(parseHyperlink('#Sheet1!B4:E9')).toMatchObject({ target: { kind: 'cell', sheet: 'Sheet1', row: 3, col: 1 } });
  });

  it('refuses a jump that names no cell', () => {
    expect(parseHyperlink('#Sheet1')).toEqual({ ok: false, reason: 'target' });
    expect(parseHyperlink('#!B4')).toEqual({ ok: false, reason: 'target' });
    expect(parseHyperlink('#Sheet1!B4 extra')).toEqual({ ok: false, reason: 'target' });
    expect(parseHyperlink('#')).toEqual({ ok: false, reason: 'empty' });
  });

  it('reads the spelling of the text document, which names the cell after a dot', () => {
    expect(jumpFromOds('#Sheet1.A2')).toEqual({ ok: true, target: { kind: 'cell', sheet: 'Sheet1', row: 1, col: 0 }, stored: '#Sheet1!A2' });
    expect(jumpFromOds("#'My Sheet'.B4")).toMatchObject({ stored: "#'My Sheet'!B4" });
    expect(jumpFromOds('https://example.com')).toBeNull();
    expect(jumpFromOds('#Sheet1')).toBeNull();
  });

  it('spells a jump back for the grid and for a file of the text document', () => {
    expect(formatJump({ kind: 'cell', sheet: 'Sheet1', row: 3, col: 1 })).toBe('Sheet1!B4');
    expect(formatJump({ kind: 'cell', sheet: 'My Sheet', row: 0, col: 0 })).toBe("'My Sheet'!A1");
  });
});

describe('a link that spells a refused address the way a jump is spelled', () => {
  it('is refused, whichever scheme it carries', () => {
    for (const target of [
      'javascript:alert(1)!A1',
      'data:text/html,<svg>!A1',
      'vbscript:msgbox(1)!A1',
      'file:///etc/passwd!A1',
      'https://example.com!A1',
    ]) {
      expect(parseHyperlink(target), target).toEqual({ ok: false, reason: 'scheme' });
    }
    // A jump to a sheet the workbook may hold is read as one.
    expect(parseHyperlink('Sheet1!A1')).toEqual({
      ok: true,
      target: { kind: 'cell', sheet: 'Sheet1', row: 0, col: 0 },
      stored: '#Sheet1!A1',
    });
  });

  it('is left out by a load, and a jump that is kept carries its hash', () => {
    const bounds = { rows: 10, cols: 10 };
    const none = new Map<string, string>();
    expect(sanitizeHyperlinks({ '0:0': { target: 'javascript:alert(1)!A1' } }, bounds, none)).toBeUndefined();
    expect(sanitizeHyperlinks({ '1:1': { target: 'Sheet1!B2' } }, bounds, none)).toEqual({
      '1:1': { target: '#Sheet1!B2' },
    });
    expect(sanitizeHyperlinks({ '2:2': { target: 'https://example.com' } }, bounds, none)).toEqual({
      '2:2': { target: 'https://example.com' },
    });
  });
});
