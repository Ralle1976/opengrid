import { MAX_CELLS, MAX_ROWS, sheetSizeProblem } from '../limits';

// In the parser's order of preference: the most frequent one wins, ties go to the earlier.
const SEPARATORS = [',', '\t', ';', '|'];
const ROW_TAGS = ['<tr', '<row'];
const CELL_TAGS = ['<td', '<th', '<cell'];

const QUOTE = 0x22;
const LINE_FEED = 0x0a;
const CARRIAGE_RETURN = 0x0d;

export type TableShape = { separator: string; rows: number; cols: number };

function countOutsideQuotes(text: string, separator: string): number {
  let count = 0;
  let quoted = false;
  const code = separator.charCodeAt(0);
  for (let i = 0; i < text.length; i++) {
    const current = text.charCodeAt(i);
    if (current === QUOTE) quoted = !quoted;
    else if (!quoted && current === code) count++;
  }
  return count;
}

/** A "sep=;" first line names the separator; otherwise the most frequent of the usual ones is used. */
function separatorOf(text: string): { separator: string; offset: number } {
  if (text.startsWith('sep=') && (text[5] === '\r' || text[5] === '\n')) {
    return { separator: text[4], offset: text[5] === '\r' && text[6] === '\n' ? 7 : 6 };
  }
  const head = text.slice(0, 1024);
  let separator = SEPARATORS[0];
  let best = countOutsideQuotes(head, separator);
  for (const candidate of SEPARATORS.slice(1)) {
    const count = countOutsideQuotes(head, candidate);
    if (count > best) {
      separator = candidate;
      best = count;
    }
  }
  return { separator, offset: 0 };
}

function isStub(text: string, start: number, end: number): boolean {
  const length = end - start;
  // An empty field, a lone quote and a pair of quotes all produce no cell.
  return length === 0 || (length <= 2 && text.charCodeAt(start) === QUOTE && text.charCodeAt(end - 1) === QUOTE);
}

/**
 * Walks the text like the delimiter parser does: a record ends at CR or LF, and quotes only
 * matter in a field that starts with one. Empty fields take no room.
 */
export function delimitedShape(text: string): TableShape {
  const { separator, offset } = separatorOf(text);
  const separatorCode = separator.charCodeAt(0);
  let row = 0;
  let column = 0;
  let rows = 0;
  let cols = 0;
  let inString = false;
  let start = offset;
  let startCode = text.charCodeAt(start);

  const finish = (end: number): void => {
    if (!isStub(text, start, end)) {
      rows = Math.max(rows, row + 1);
      cols = Math.max(cols, column + 1);
    }
    start = end + 1;
    startCode = text.charCodeAt(start);
  };

  for (let end = offset; end < text.length; end++) {
    const code = text.charCodeAt(end);
    if (code === QUOTE) {
      if (startCode === QUOTE) inString = !inString;
    } else if (!inString && (code === separatorCode || code === LINE_FEED || code === CARRIAGE_RETURN)) {
      finish(end);
      if (code === separatorCode) {
        column++;
      } else {
        column = 0;
        row++;
        // The parser folds CRLF into one line break.
        if (code === CARRIAGE_RETURN && text.charCodeAt(end + 1) === LINE_FEED) end++;
        start = end + 1;
        startCode = text.charCodeAt(start);
      }
    }
  }
  if (text.length - start > 0) finish(text.length);

  return { separator, rows, cols };
}

/** A directive as first line keeps the library from choosing a reader from the first characters. */
export function withSeparatorDirective(text: string, separator: string): string {
  return text.startsWith('sep=') ? text : `sep=${separator}\n${text}`;
}

function countOccurrences(text: string, tag: string): number {
  let count = 0;
  for (let at = text.indexOf(tag); at !== -1; at = text.indexOf(tag, at + 1)) count++;
  return count;
}

/** Every row and every cell of a table needs a tag, so the tags are an upper bound for its size. */
export function markupProblem(text: string, label: string): string | null {
  const lower = text.toLowerCase();
  const rows = ROW_TAGS.reduce((sum, tag) => sum + countOccurrences(lower, tag), 0);
  if (rows > MAX_ROWS) return sheetSizeProblem(label, rows, 1);
  const cells = CELL_TAGS.reduce((sum, tag) => sum + countOccurrences(lower, tag), 0);
  return cells > MAX_CELLS ? `${label} has more than the ${MAX_CELLS} cells supported per sheet.` : null;
}
