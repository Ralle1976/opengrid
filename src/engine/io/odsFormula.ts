/**
 * Spells a formula the way OpenDocument does, and back. The format writes a reference in
 * brackets — `[.$A$1:.$A$3]`, with the sheet in them when the reference leaves its sheet,
 * `[$'Data 2'.$A$1]` —, a name the workbook defined by its letters, `Values`, and separates
 * the arguments of a function with a semicolon (OpenDocument 1.2, part 2, 5.8). A name
 * whose letters are no identifier of the format — one with a dot in it — stands quoted
 * behind two dollars, `$$'Tax.Rate'`. A name that belongs to one sheet and is read from
 * another names its sheet in front of it, `$'Data 2'.Tax`; the engine has no spelling for
 * that, so a file's expression that holds one is not one the grid can read.
 *
 * What comes in is the text of a file, so nothing here is trusted to be well-formed: a
 * reference that is not one answers `null`, and the caller decides what a name that
 * holds it is worth. A name a file wrapped in brackets, `[.Values]`, is read as well: the
 * grammar of the format has no such spelling, but a reader that knows it loses nothing.
 */

const CELL_PART = /^\$?[A-Za-z]{1,3}\$?[0-9]+$/;
const COLUMN_PART = /^\$?[A-Za-z]{1,3}$/;
// A name: a letter, an underscore or a backslash first, then what a name is made of.
const NAME_PART = /^[A-Za-z_\\][A-Za-z0-9_.\\]*$/;
const PREFIX = /^(?:of|oooc):=/i;

// What the format makes an identifier of: a letter or an underscore first, then letters,
// digits and underscores. A cell address or a boolean is none, whatever its letters say.
const IDENTIFIER = /^[A-Za-z_\u00C0-\u02AF][A-Za-z_\u00C0-\u02AF0-9_]*$/;
const NOT_AN_IDENTIFIER = /^(?:[A-Za-z]+[0-9]+|true|false)$/i;

// A cell of an A1 formula, checked where it stands so that the tail of a name is no cell.
const A1_CELL = /\$?[A-Za-z]{1,3}\$?[0-9]+(?![A-Za-z0-9_(])/y;
// A word of an A1 formula, by the letters the engine allows in a name.
const A1_WORD = /[A-Za-z_\\\u00C0-\u02AF][A-Za-z0-9_.\\\u00C0-\u02AF]*/y;
// A sheet in front of a reference: in quotes, or bare where the format allows it.
const A1_SHEET = /'(?:[^']|'')*'!|[A-Za-z_][A-Za-z0-9_]*!/y;

// The letter in front of a word makes it part of another one, such as the E of 2E3.
const GLUED = /[A-Za-z0-9._$!]/;

/** The end of a quoted text that starts at `from`, its doubled quote letters counted; -1 when it never closes. */
function quotedEnd(text: string, from: number): number {
  const mark = text[from];
  for (let index = from + 1; index < text.length; index++) {
    if (text[index] !== mark) continue;
    if (text[index + 1] === mark) {
      index++;
      continue;
    }
    return index;
  }
  return -1;
}

// The text between a pair of brackets, quotes inside them respected; -1 when it never closes.
function bracketEnd(text: string, from: number): number {
  for (let index = from + 1; index < text.length; index++) {
    if (text[index] === "'" || text[index] === '"') {
      const end = quotedEnd(text, index);
      if (end < 0) return -1;
      index = end;
    } else if (text[index] === ']') {
      return index;
    }
  }
  return -1;
}

/** A sheet the way an A1 formula spells it: in quotes where the bare spelling would not hold. */
export function sheetInAddress(sheet: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(sheet) ? sheet : `'${sheet.split("'").join("''")}'`;
}

/** A sheet the way an address of the format spells it: a dollar, and in quotes where it needs them. */
export function sheetInOdfAddress(sheet: string): string {
  const bare = /^[A-Za-z_][A-Za-z0-9_]*$/.test(sheet);
  return `$${bare ? sheet : `'${sheet.split("'").join("''")}'`}`;
}

/** The sheet of a reference and what follows it; a source in another file answers `foreign`. */
function splitSheet(text: string): { sheet: string | null; rest: string; foreign: boolean } {
  // The dollar leads the sheet of an address; one that stands in quotes has them right behind it.
  if (text[0] === '$' && text[1] === "'") return splitSheet(text.slice(1));
  if (text[0] === '"') return { sheet: null, rest: '', foreign: true };
  if (text[0] === "'") {
    const end = quotedEnd(text, 0);
    if (end < 0 || text[end + 1] !== '.') {
      return { sheet: null, rest: '', foreign: text[end + 1] === '#' };
    }
    return { sheet: text.slice(1, end).split("''").join("'"), rest: text.slice(end + 2), foreign: false };
  }
  const dot = text.indexOf('.');
  // A sheet stands in front of the first dot; a span without one, `$A$1:.$A$3`, has its colon there.
  if (dot < 0 || text.slice(0, dot).includes(':')) return { sheet: null, rest: text, foreign: false };
  const sheet = text.slice(0, dot).replace(/^\$/, '');
  return { sheet: sheet || null, rest: text.slice(dot + 1), foreign: false };
}

/** The sheet an address of the format names, `$Sheet1.$B$2`; undefined for one that names none. */
export function odfSheetOf(address: string): string | undefined {
  return splitSheet(address.trim()).sheet ?? undefined;
}

/**
 * One reference of the format — the inside of a bracket, or the address a named range
 * carries — as an A1 formula spells it. A reference without a sheet of its own takes
 * `contextSheet`; a reference into another file answers `null`.
 */
export function odfReferenceToA1(text: string, contextSheet = ''): string | null {
  const { sheet, rest, foreign } = splitSheet(text.trim());
  if (foreign) return null;
  const [near, rawFar, more] = rest.split(':');
  if (more !== undefined) return null;
  let far: string | undefined;
  if (rawFar !== undefined) {
    // The far end of a span repeats the dot, and names a sheet only when it is not the one the near end stands on.
    const end = splitSheet(rawFar.startsWith('.') ? rawFar.slice(1) : rawFar);
    if (end.foreign || (end.sheet !== null && end.sheet !== sheet)) return null;
    far = end.rest;
  }

  if (CELL_PART.test(near)) {
    const prefix = sheet || contextSheet ? `${sheetInAddress(sheet ?? contextSheet)}!` : '';
    if (far === undefined) return `${prefix}${near}`;
    return CELL_PART.test(far) ? `${prefix}${near}:${far}` : null;
  }
  // Whole columns: the grid refuses them under a name, and tells the user so.
  if (COLUMN_PART.test(near) && far !== undefined && COLUMN_PART.test(far)) {
    const prefix = sheet || contextSheet ? `${sheetInAddress(sheet ?? contextSheet)}!` : '';
    return `${prefix}${near}:${far}`;
  }
  // A name a file wrapped in brackets, as the engine spells it. One with a sheet in front of it would be read from another sheet, which the engine has no spelling for.
  return sheet === null && NAME_PART.test(near) && far === undefined ? near : null;
}

/**
 * An expression of the format as the engine spells it, without the leading sign. Answers
 * `null` for an expression that holds something the grid has no spelling for.
 */
export function odfFormulaToA1(expression: string, contextSheet = ''): string | null {
  const text = expression.trim().replace(PREFIX, '').replace(/^=/, '');
  let out = '';
  for (let index = 0; index < text.length; index++) {
    const ch = text[index];
    if (text.startsWith("$$'", index)) {
      // A name whose letters are no identifier of the format; the engine spells a name by its letters alone.
      const end = quotedEnd(text, index + 2);
      if (end < 0) return null;
      out += text.slice(index + 3, end).split("''").join("'");
      index = end;
    } else if (ch === '"' || ch === "'") {
      const end = quotedEnd(text, index);
      if (end < 0) return null;
      // The sheet in front of a name that belongs to it, `$'Data 2'.Tax`.
      if (ch === "'" && text[end + 1] === '.') return null;
      out += text.slice(index, end + 1);
      index = end;
    } else if (ch === '[') {
      const end = bracketEnd(text, index);
      const reference = end < 0 ? null : odfReferenceToA1(text.slice(index + 1, end), contextSheet);
      if (reference === null) return null;
      out += reference;
      index = end;
    } else if (ch === '{') {
      // An inline array: the format keeps its columns apart with a semicolon and its rows with a bar.
      const end = text.indexOf('}', index);
      if (end < 0) return null;
      out += text.slice(index, end + 1).replace(/;/g, ',').replace(/\|/g, ';');
      index = end;
    } else if (ch === ';') {
      out += ',';
    } else if (ch === '~') {
      // The union of two references, which an A1 formula spells with a comma.
      out += ',';
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * A name the workbook defined, the way the format writes it: by its letters where they are
 * an identifier of the format, quoted behind two dollars where they are not.
 */
function nameInOdf(name: string): string {
  return IDENTIFIER.test(name) && !NOT_AN_IDENTIFIER.test(name) ? name : `$$'${name.split("'").join("''")}'`;
}

/**
 * An expression the engine spells, without the leading sign, the way the format writes
 * it. `isName` tells the words that are names the workbook defined; a name of one sheet
 * is read bare, on its own sheet, and from another sheet the engine refuses to define an
 * expression that reads it at all. An expression that holds something the format has no
 * spelling for comes back as it went in: the file then keeps the text, where a reader
 * that knows both can still tell.
 */
export function a1ToOdfFormula(expression: string, isName: (word: string) => boolean = () => false): string {
  const text = expression.trim().replace(/^=/, '');
  let out = '';
  let index = 0;
  while (index < text.length) {
    const ch = text[index];
    if (ch === '"') {
      const end = quotedEnd(text, index);
      if (end < 0) return text;
      out += text.slice(index, end + 1);
      index = end + 1;
    } else if (ch === '{') {
      const end = text.indexOf('}', index);
      if (end < 0) return text;
      out += text.slice(index, end + 1).replace(/;/g, '|').replace(/,/g, ';');
      index = end + 1;
    } else if (ch === ',') {
      out += ';';
      index++;
    } else {
      const glued = index > 0 && GLUED.test(text[index - 1]);
      A1_SHEET.lastIndex = index;
      const sheet = glued ? null : A1_SHEET.exec(text);
      if (sheet) {
        A1_CELL.lastIndex = A1_SHEET.lastIndex;
        const near = A1_CELL.exec(text);
        // A sheet in front of something that is no cell: the grid has no spelling for it in this format.
        if (!near) return text;
        out += `[${sheetInOdfAddress(unquote(sheet[0].slice(0, -1)))}.${near[0]}`;
        out += spanInBrackets(text, A1_CELL.lastIndex);
        index = A1_CELL.lastIndex;
        continue;
      }
      A1_CELL.lastIndex = index;
      const cell = glued ? null : A1_CELL.exec(text);
      if (cell) {
        out += `[.${cell[0]}${spanInBrackets(text, A1_CELL.lastIndex)}`;
        index = A1_CELL.lastIndex;
        continue;
      }
      A1_WORD.lastIndex = index;
      const word = A1_WORD.exec(text);
      if (word && !glued) {
        // What follows a name of a function is never a name the workbook defined.
        const called = text[A1_WORD.lastIndex] === '(';
        // The format knows a boolean only as a function.
        if (!called && /^(true|false)$/i.test(word[0])) out += `${word[0].toUpperCase()}()`;
        else if (!called && isName(word[0])) out += nameInOdf(word[0]);
        else out += word[0];
        index = A1_WORD.lastIndex;
        continue;
      }
      out += ch;
      index++;
    }
  }
  return out;
}

// The far end of a span that follows a cell, closed with the bracket; empty when none follows.
function spanInBrackets(text: string, from: number): string {
  if (text[from] !== ':') return ']';
  A1_CELL.lastIndex = from + 1;
  const far = A1_CELL.exec(text);
  return far ? `:.${far[0]}]` : ']';
}

function unquote(sheet: string): string {
  return sheet.startsWith("'") ? sheet.slice(1, -1).split("''").join("'") : sheet;
}

/**
 * The address a named range carries, `$Sheet1.$A$1:.$A$3`, for an expression that is a
 * reference and nothing more; `null` for any other expression, and for a span across sheets.
 */
export function a1ToOdfRange(expression: string): string | null {
  const match = /^=(?:(?:'((?:[^']|'')*)'|([A-Za-z_][A-Za-z0-9_]*))!)?(\$?[A-Za-z]{1,3}\$?[0-9]+)(?::(?:(?:'((?:[^']|'')*)'|([A-Za-z_][A-Za-z0-9_]*))!)?(\$?[A-Za-z]{1,3}\$?[0-9]+))?$/.exec(
    expression.trim()
  );
  if (!match) return null;
  const sheet = match[1]?.split("''").join("'") ?? match[2];
  // Without a sheet the grid would not know where to read; the engine spells one in front.
  if (sheet === undefined) return null;
  const farSheet = match[4]?.split("''").join("'") ?? match[5];
  if (farSheet !== undefined && farSheet !== sheet) return null;
  return `${sheetInOdfAddress(sheet)}.${match[3]}${match[6] ? `:.${match[6]}` : ''}`;
}
