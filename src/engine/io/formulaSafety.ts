// The grid runs none of what a foreign formula names, so the formula would leave the grid the
// way it came in — and run on the machine of whoever opens the file next. This reads a formula
// as a spreadsheet reads it and says what another program would do with it.

/** What a formula would make another program do: run a command, reach into another file, run a macro, or reach the network. */
export type FormulaRisk = 'dde' | 'external' | 'macro4' | 'network';

/** `at` is where the construct begins in the formula as the reader of a file sees it, a leading `=` included. */
export type FormulaVerdict = { safe: true } | { safe: false; risk: FormulaRisk; at: number };

/**
 * How a formula travels. `inOds` says it comes from, or goes to, a file of the text document,
 * where the library spells the pipe of `service|topic!item` as a semicolon.
 */
export interface FormulaTravel {
  inOds?: boolean;
}

// The functions of Excel's macro sheets. A file can still carry them, and Excel still runs them.
const MACRO_FUNCTIONS = new Set([
  'EXEC',
  'CALL',
  'REGISTER',
  'REGISTER.ID',
  'HALT',
  'EVALUATE',
  'FILE.DELETE',
  'SEND.MAIL',
  'OPEN.LINKS',
  'RUN',
  'ON.TIME',
  'FORMULA',
  'SET.VALUE',
  'POKE',
  'WAIT',
]);
// The functions that fetch, or run, from the network the moment a spreadsheet opens the file.
const NETWORK_FUNCTIONS = new Set([
  'HYPERLINK',
  'WEBSERVICE',
  'RTD',
  'IMPORTDATA',
  'IMPORTXML',
  'IMPORTHTML',
  'IMPORTFEED',
  'IMPORTRANGE',
  'FILTERXML',
  'IMAGE',
  'STOCKHISTORY',
]);
// The program of the text document spells a DDE call as a function: `DDE("cmd";"/C calc";"A0")`.
const DDE_FUNCTIONS = new Set(['DDE']);

// The prefixes a spreadsheet program writes in front of a function name — `_xlfn.` for one too new
// for the file's version, `org.openoffice.` and `com.microsoft.` for one of its own — once or several times over.
const FUNCTION_PREFIX = /^(?:_XLFN\.|_XLWS\.|_XLUDF\.|ORG\.OPENOFFICE\.|COM\.MICROSOFT\.)+/;

// A character XML does not hold is written as `_xHHHH_`, and read back as that character whatever stands
// around it — so a pipe, a bracket or a line break can hide in such a run. Excel reads the formulas of its files so.
const ESCAPED_CHARACTER = /_[xX][0-9a-fA-F]{4}_/g;

const COLON = 0x3a;
const EQUALS = 0x3d;
const SPACE = 0x20;
const BANG = 0x21;
const DOUBLE_QUOTE = 0x22;
const HASH = 0x23;
const SINGLE_QUOTE = 0x27;
const OPEN_PAREN = 0x28;
const PERIOD = 0x2e;
const OPEN_BRACKET = 0x5b;
const CLOSE_BRACKET = 0x5d;
const UNDERSCORE = 0x5f;
const PIPE = 0x7c;
const SEMICOLON = 0x3b;
const OPEN_BRACE = 0x7b;
const CLOSE_BRACE = 0x7d;

/** A letter, a digit, a period or an underscore: what a function's name is made of, `_xlfn.` included. */
function isNameChar(code: number): boolean {
  return (
    code === PERIOD ||
    code === UNDERSCORE ||
    (code >= 0x30 && code <= 0x39) ||
    (code >= 0x41 && code <= 0x5a) ||
    (code >= 0x61 && code <= 0x7a)
  );
}

function isSpace(code: number): boolean {
  return code === SPACE || (code >= 0x09 && code <= 0x0d);
}

// A blank that is no plain blank: a separator or an invisible character of Unicode. No honest
// formula sets one between a function's name and its bracket; a file can, and whether a
// spreadsheet reads it as a blank is not for this grid to bet on.
const INVISIBLE = /[\p{C}\p{Z}]/u;

function isBlank(code: number): boolean {
  return isSpace(code) || INVISIBLE.test(String.fromCharCode(code));
}

function riskOf(name: string): FormulaRisk | undefined {
  // A function too new for a file's version, or one another program adds, is written with a
  // prefix: `_xlfn.WEBSERVICE` is `WEBSERVICE`, and `_xlfn.FILE.DELETE` is `FILE.DELETE`.
  const bare = name.slice(name.lastIndexOf('.') + 1);
  const names = [name, bare, name.replace(FUNCTION_PREFIX, '')];
  if (names.some((spelled) => DDE_FUNCTIONS.has(spelled))) return 'dde';
  if (names.some((spelled) => MACRO_FUNCTIONS.has(spelled))) return 'macro4';
  if (names.some((spelled) => NETWORK_FUNCTIONS.has(spelled))) return 'network';
  return undefined;
}

/**
 * Whether a sheet and the `!` of a reference stand behind a closed bracket: a link into another
 * workbook names the workbook in the brackets, and its sheet behind them — spelled in any alphabet.
 */
function sheetFollows(text: string, at: number): boolean {
  for (; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    if (code === BANG) return true;
    if (code === SINGLE_QUOTE) {
      // The name of a sheet is quoted where a blank or a sign is in it, a quote in it written twice.
      at += 1;
      while (at < text.length && text.charCodeAt(at) !== SINGLE_QUOTE) at += 1;
      if (text.charCodeAt(at + 1) === SINGLE_QUOTE) at += 1;
    } else if (!isNameChar(code) && code !== COLON && code < 0x80) {
      return false;
    }
  }
  return false;
}

/**
 * Walks the formula once. Returns null where it ends inside a literal: where that literal
 * really ends is then anyone's reading, so the caller reads the rest as if none had opened.
 */
function scan(text: string, inOds: boolean): FormulaVerdict | null {
  let at = 0;
  // The `=` in front of an expression — a cell's, or the one put in front of a file's name — is none of it.
  while (at < text.length && isSpace(text.charCodeAt(at))) at += 1;
  if (text.charCodeAt(at) === EQUALS) at += 1;

  let quote = 0;
  let literalAt = 0;
  let bracketInLiteral = false;
  const brackets: number[] = [];
  // The first semicolon inside an inline array, and how many arrays deep it stands. It keeps its
  // rows apart once the array closes; an array that never closes is no array, and leaves it a pipe.
  let arrays = 0;
  let semicolonAt = -1;
  let semicolonDepth = 0;
  for (; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    if (quote !== 0) {
      if (code === CLOSE_BRACKET) bracketInLiteral = true;
      if (code !== quote) continue;
      // A quote written twice stands for one of them inside the literal.
      if (text.charCodeAt(at + 1) === quote) {
        at += 1;
        continue;
      }
      quote = 0;
      // The prefix of a link names the workbook in brackets, and the sheet behind it; a spreadsheet of
      // another make names the file in a literal and follows it with `#`. Nothing legitimate does either.
      const next = text.charCodeAt(at + 1);
      if (next === HASH || (bracketInLiteral && next === BANG)) {
        return { safe: false, risk: 'external', at: literalAt };
      }
      continue;
    }
    if (code === SINGLE_QUOTE || code === DOUBLE_QUOTE) {
      quote = code;
      literalAt = at;
      bracketInLiteral = false;
    } else if (code === PIPE || (inOds && code === SEMICOLON && arrays === 0)) {
      // `|` is no operator of the formula language; it is the pipe of `service|topic!item`.
      // The library reads a file of the text document separator by separator: every semicolon
      // of the file becomes a comma, and every bar a semicolon — and on the way out every
      // semicolon becomes the bar again. Outside an inline array a semicolon is nothing else there.
      return { safe: false, risk: 'dde', at };
    } else if (code === OPEN_BRACE) {
      arrays += 1;
    } else if (code === CLOSE_BRACE && arrays > 0) {
      arrays -= 1;
      if (arrays < semicolonDepth) semicolonAt = -1;
    } else if (inOds && code === SEMICOLON && semicolonAt === -1) {
      semicolonAt = at;
      semicolonDepth = arrays;
    } else if (code === OPEN_BRACKET) {
      brackets.push(at);
    } else if (code === CLOSE_BRACKET && brackets.length > 0) {
      // `[1]Data!A1` is how a file spells a link and `[Data.xlsx]Sheet1!A1` how a user types it.
      // A column of a table and a range with a name are followed by anything but a sheet and its `!`.
      const open = brackets.pop() ?? at;
      if (sheetFollows(text, at + 1)) return { safe: false, risk: 'external', at: open };
    } else if (isNameChar(code)) {
      let end = at + 1;
      while (end < text.length && isNameChar(text.charCodeAt(end))) end += 1;
      let next = end;
      while (next < text.length && isBlank(text.charCodeAt(next))) next += 1;
      if (text.charCodeAt(next) === OPEN_PAREN) {
        const risk = riskOf(text.slice(at, end).toUpperCase());
        if (risk) return { safe: false, risk, at };
      }
      at = end - 1;
    }
  }
  if (quote !== 0) return null;
  return semicolonAt === -1 ? { safe: true } : { safe: false, risk: 'dde', at: semicolonAt };
}

/**
 * Reads a formula the way a spreadsheet reads it — outside its string literals — and
 * names the first construct that would make another program act.
 *
 * A literal that is never closed leaves what follows it to the reader: a spreadsheet that
 * refuses such a formula loses nothing by it, and one that reads it another way is not
 * handed a construct nobody looked at. So the formula is read once more with its quotes
 * out of the way.
 */
export function inspectFormula(formula: string, travel: FormulaTravel = {}): FormulaVerdict {
  const read = (text: string) => scan(text, travel.inOds === true);
  // A character class cannot backtrack, and a blank keeps every position of the formula.
  const text = formula.replace(ESCAPED_CHARACTER, (run) => String.fromCharCode(Number.parseInt(run.slice(2, 6), 16)));
  return (read(text) ?? read(text.replace(/["']/g, ' '))) as FormulaVerdict;
}
