// What a cell's link may lead to. The grid keeps two kinds of address and refuses
// everything else: a page or a mail, and a cell of this workbook. A script, a data
// blob or a file on the user's disk never becomes a link, whichever way a file spells it.

import { colIndexToLabel, parseRangeText, styleKey } from './address';
import { FORBIDDEN_SHEET_CHARACTERS } from './sheetNames';
import { sanitizeKeyed, setKeyed } from './cellMeta';
import type { CellBounds, CellHyperlink, SheetMeta } from '../types/grid';

/** The longest hint a link shows when the pointer rests on it; a file asks for no more. */
export const MAX_LINK_TIP_LENGTH = 250;

export type HyperlinkTarget =
  | { kind: 'url'; href: string }
  | { kind: 'cell'; sheet: string; row: number; col: number };

export type HyperlinkRefusal = 'empty' | 'scheme' | 'target';

export type HyperlinkParse =
  | { ok: true; target: HyperlinkTarget; stored: string }
  | { ok: false; reason: HyperlinkRefusal };

// A blank that is no plain blank, a line break, or an invisible character of Unicode: no address holds one.
const UNSEEN = /[\p{C}\s]/u;
// The name of a sheet may hold a blank; a control character or an invisible one it may not hold.
const UNSEEN_CONTROL = /\p{C}/u;
const WEB_ADDRESS = /^https?:\/\/[^/?#]/i;
const MAIL_ADDRESS = /^mailto:.+/i;
// A jump: a sheet, or the quoted name of one, then a cell or a range.
const JUMP = /^(?:'((?:[^']|'')+)'|([^'!]+))!(.+)$/;
const ODS_JUMP = /^(.+)\.([A-Za-z]{1,3}[0-9]+)$/;
const PLAIN_NAME = /^[A-Za-z0-9_]+$/;

function unquote(name: string): string {
  return name.replace(/''/g, "'");
}

/** A jump as the grid and the files of the spreadsheet spell it: `Sheet1!B4`, `'My Sheet'!A1`. */
export function formatJump(target: Extract<HyperlinkTarget, { kind: 'cell' }>): string {
  const name = PLAIN_NAME.test(target.sheet) ? target.sheet : `'${target.sheet.replace(/'/g, "''")}'`;
  return `${name}!${colIndexToLabel(target.col)}${target.row + 1}`;
}

/** `Sheet1!B4` or `'My Sheet'!B4:E9`, read down to the cell at the start of the range. */
function readJump(text: string): Extract<HyperlinkTarget, { kind: 'cell' }> | null {
  const match = JUMP.exec(text);
  if (!match) return null;
  const sheet = match[1] !== undefined ? unquote(match[1]) : match[2];
  const range = parseRangeText(match[3]);
  if (!sheet || UNSEEN_CONTROL.test(sheet) || !range) return null;
  return { kind: 'cell', sheet, row: range.start.row, col: range.start.col };
}

const stored = (target: HyperlinkTarget): HyperlinkParse =>
  target.kind === 'cell' ? { ok: true, target, stored: `#${formatJump(target)}` } : { ok: true, target, stored: target.href };

/**
 * Reads a link the way the user typed it or a file carries it. `stored` is the spelling
 * the workbook keeps: the address as it was written, or a jump as `#Sheet1!B4`.
 */
export function parseHyperlink(raw: string): HyperlinkParse {
  const text = raw.trim();
  if (text === '' || text === '#') return { ok: false, reason: 'empty' };
  if (text.startsWith('#')) {
    const jump = readJump(text.slice(1));
    return jump ? stored(jump) : { ok: false, reason: 'target' };
  }
  // A jump may be written without the hash a file puts before it, and the name of its
  // sheet may hold a blank, so it is read before the address is held to its letters.
  const bare = readJump(text);
  // No sheet holds a character a sheet name forbids, so a jump that seems to name one -
  // `javascript:alert(1)!A1`, `file:///etc/passwd!A1` - is an address the grid refuses.
  if (bare) {
    return FORBIDDEN_SHEET_CHARACTERS.test(bare.sheet) ? { ok: false, reason: 'scheme' } : stored(bare);
  }
  if (UNSEEN.test(text)) return { ok: false, reason: 'scheme' };
  if (WEB_ADDRESS.test(text) || MAIL_ADDRESS.test(text)) return stored({ kind: 'url', href: text });
  return { ok: false, reason: 'scheme' };
}

/**
 * Reads a jump in the spelling of the text document, which names the cell behind a dot:
 * `#Sheet1.A2`. `null` when the link is no jump of that spelling; a web address there
 * reads the same as anywhere else.
 */
export function jumpFromOds(href: string): HyperlinkParse | null {
  const text = href.trim();
  if (!text.startsWith('#')) return null;
  const match = ODS_JUMP.exec(text.slice(1));
  if (!match) return null;
  const range = parseRangeText(match[2]);
  const quoted = match[1].startsWith("'") && match[1].endsWith("'");
  const sheet = quoted ? unquote(match[1].slice(1, -1)) : match[1];
  if (!range || !sheet || UNSEEN_CONTROL.test(sheet)) return null;
  return stored({ kind: 'cell', sheet, row: range.start.row, col: range.start.col });
}

/**
 * Puts a link on a cell, or takes it off. The link is kept in the spelling the workbook
 * reads; a link that names nowhere the grid allows takes the old one off and puts nothing
 * in its place.
 */
export function setHyperlink(
  sheet: SheetMeta,
  row: number,
  col: number,
  link: CellHyperlink | undefined
): void {
  const parsed = link ? parseHyperlink(link.target) : null;
  const tip = link?.tooltip?.trim().slice(0, MAX_LINK_TIP_LENGTH);
  sheet.hyperlinks = setKeyed(
    sheet.hyperlinks,
    styleKey(row, col),
    parsed?.ok ? { target: parsed.stored, ...(tip ? { tooltip: tip } : {}) } : undefined
  );
}

export function hyperlinkAt(sheet: SheetMeta | undefined, row: number, col: number): CellHyperlink | undefined {
  return sheet?.hyperlinks?.[styleKey(row, col)];
}

/** The jump of a link under the names the workbook gave its sheets; a page or a mail is kept as it is. */
function underSheetNames(link: CellHyperlink, renames: ReadonlyMap<string, string>): CellHyperlink {
  const parsed = parseHyperlink(link.target);
  if (!parsed.ok || parsed.target.kind !== 'cell') return link;
  const sheet = renames.get(parsed.target.sheet);
  if (sheet === undefined || sheet === parsed.target.sheet) return link;
  return { ...link, target: `#${formatJump({ ...parsed.target, sheet })}` };
}

/**
 * The links after the sheets got other names: a jump that named a sheet that was
 * renamed names the new one. The record itself comes back when no jump moved.
 */
export function renameJumps(
  links: Record<string, CellHyperlink> | undefined,
  renames: ReadonlyMap<string, string>
): Record<string, CellHyperlink> | undefined {
  if (!links || renames.size === 0) return links;
  const next: Record<string, CellHyperlink> = {};
  let moved = false;
  for (const [key, link] of Object.entries(links)) {
    next[key] = underSheetNames(link, renames);
    moved ||= next[key] !== link;
  }
  return moved ? next : links;
}

/**
 * The links a file or a saved session carries: one that leads nowhere the grid allows
 * is left out, and a jump names its sheet the way the workbook spells it.
 */
export function sanitizeHyperlinks(
  raw: unknown,
  sheet: { rows: number; cols: number },
  renames: ReadonlyMap<string, string>
): Record<string, CellHyperlink> | undefined {
  return sanitizeKeyed(raw, sheet, (value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const { target, tooltip } = value as CellHyperlink;
    if (typeof target !== 'string') return null;
    const parsed = parseHyperlink(target);
    if (!parsed.ok) return null;
    const tip = typeof tooltip === 'string' ? tooltip.trim().slice(0, MAX_LINK_TIP_LENGTH) : '';
    // The spelling the workbook keeps, never the text as it came: a jump carries its hash.
    return underSheetNames({ target: parsed.stored, ...(tip ? { tooltip: tip } : {}) }, renames);
  });
}

/** Whether a range holds a link or a note; a paste that lays cells down over it tells the user. */
export function rangeHasLink(sheet: SheetMeta | undefined, bounds: CellBounds): boolean {
  return Object.keys(sheet?.hyperlinks ?? {}).some((key) => {
    const [row, col] = key.split(':').map(Number);
    return row >= bounds.minRow && row <= bounds.maxRow && col >= bounds.minCol && col <= bounds.maxCol;
  });
}
