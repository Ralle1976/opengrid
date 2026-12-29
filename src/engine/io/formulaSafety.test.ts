import { describe, expect, it } from 'vitest';
import { inspectFormula, type FormulaRisk } from './formulaSafety';

const unsafe = (risk: FormulaRisk, at: number) => ({ safe: false, risk, at });

describe('what a formula would make another program do (G2-12)', () => {
  it.each<[string, string]>([
    ['a pipe inside a string', '="a|b"'],
    ['a function name inside a string', '="EXEC(1)|cmd"'],
    ['a bracket and a sheet reference inside a string', '="x]y"&"a!b"'],
    ['a name that begins like a macro function', '=EXECUTIVE_SUMMARY(A1)'],
    ['a function that begins like a network function', '=CALLER(A1)'],
    ['the column of a table', '=SUM(Table1[Column])'],
    ['the column of a table, spelled in letters XML keeps only as a run', '=SUM(Table1[_x00DC_msatz])'],
    ['a table by its row, its header and two of its columns', '=SUM(Table1[[#Headers],[Sales]:[Profit]])'],
    ['a range with a name in brackets', '=[Revenue]'],
    ['a column of a table in front of a sheet reference', '=SUM(Table1[Column])+Sheet1!A1'],
    ['a named range in front of a sheet reference', '=SUM([Revenue],Sheet1!A1)'],
    ['a sheet whose name holds a pipe', "='A|B'!A1"],
    ['a sheet whose name holds a doubled quote', "='It''s'!A1"],
    ['a function name that is no call', '=WEBSERVICE'],
    ['a blank in front of the equals sign', '  =A1'],
    ['a blank that is no plain blank inside a string', '="a\u00a0b"'],
    ['an empty formula', ''],
    ['an ordinary formula', '=SUM(Sheet1!A1:B2)/COUNT(A:A)&"x[y]!"'],
  ])('leaves %s alone', (_label, formula) => {
    expect(inspectFormula(formula)).toEqual({ safe: true });
  });

  it.each<[string, string, FormulaRisk, number]>([
    ['a command behind a pipe', "=cmd|' /c calc'!A0", 'dde', 4],
    ['a command behind a pipe, wherever it stands', "=SUM(1+1)*cmd|' /C calc'!A0", 'dde', 13],
    ['a pipe behind a blank and the equals sign', " =cmd|' /c calc'!A0", 'dde', 5],
    ['a link by its number', '=[1]Data!A1', 'external', 1],
    ['a link over the sheets of a row of tabs', '=SUM([1]Jan:Dec!B2)', 'external', 5],
    ['a link by its number to a quoted sheet', "=[1]'My Sheet'!A1", 'external', 1],
    ['a link by the name of its file', "='[book.xlsx]Sheet1'!A1", 'external', 1],
    ['a link by the name of its file, typed without quotes', '=[Data.xlsx]Sheet1!A1', 'external', 1],
    ['a link by the folder in front of its file', "='Books\\[book.xlsx]Sheet1'!A1", 'external', 1],
    ['a link the way LibreOffice spells it', "=['file:///tmp/x.ods'#Sheet1.A1]", 'external', 2],
    ['a macro function', '=EXEC("calc")', 'macro4', 1],
    ['a macro function in lower case', '=evaluate(A1)', 'macro4', 1],
    ['a macro function behind a blank', '=EXEC \t("calc")', 'macro4', 1],
    ['a macro function behind a file of its own', "='Tools.xla'!EXEC(\"calc\")", 'macro4', 13],
    ['a network function', '=WEBSERVICE("http://x")', 'network', 1],
    ['a network function behind the prefix of a newer file', '=_xlfn.WEBSERVICE("http://x")', 'network', 1],
    // The program of the text document has the call as a function; its arguments carry no pipe.
    ['a command behind a DDE function', '=DDE("cmd","/C calc","A0")', 'dde', 1],
    ['a DDE function, wherever it stands', '=1+DDE("cmd","/C calc","A0")', 'dde', 3],
    ['a DDE function with the separators of its own file', '=DDE("cmd";"/C calc";"A0")', 'dde', 1],
    // A file writes a character XML does not hold as such a run, and reads every run back as the character.
    ['a line break that cuts a macro function in two', '=EXEC_x000a_("calc")', 'macro4', 1],
    ['a pipe behind such a run', "=cmd_x007c_' /C calc'!A0", 'dde', 4],
    ['an opening bracket behind such a run', '_x005B_1]Sheet1!A1', 'external', 0],
    // No honest formula sets a blank that is no plain blank between a function's name and its
    // bracket. A file can, and a reader that knows only the plain blanks would not see the function.
    ['a network function behind a blank that is no plain blank', '=WEBSERVICE\u00a0("http://x")', 'network', 1],
    ['a DDE function behind a thin blank', '=DDE\u2009("cmd","/C calc","A0")', 'dde', 1],
    ['a macro function behind a blank of no width', '=EXEC\u200b("calc")', 'macro4', 1],
    ['a network function behind a byte-order mark and the prefix of a newer file', '=_xlfn.WEBSERVICE\ufeff("http://x")', 'network', 1],
  ])('names %s', (_label, formula, risk, at) => {
    expect(inspectFormula(formula)).toEqual(unsafe(risk, at));
  });

  // The sheet of a link is spelled in any alphabet; a reference into another file is one whatever its letters.
  it.each(['Übersicht', 'Ärger', 'Données', 'Лист1', '表1'])('names a link to the sheet %s', (sheet) => {
    expect(inspectFormula(`=[1]${sheet}!A1`)).toEqual(unsafe('external', 1));
  });

  it('leaves a run alone that reads as nothing of the kind', () => {
    expect(inspectFormula('=_x0041_+_x005F_x007c_')).toEqual({ safe: true });
    expect(inspectFormula('=A1&_x007c')).toEqual({ safe: true });
    expect(inspectFormula('="a_x007c_b"')).toEqual({ safe: true });
  });

  it.each([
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
  ])('reads the macro function %s', (name) => {
    expect(inspectFormula(`=1+${name.toLowerCase()}(A1)`)).toEqual(unsafe('macro4', 3));
  });

  it.each([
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
  ])('reads the network function %s', (name) => {
    expect(inspectFormula(`=${name}("x")`)).toEqual(unsafe('network', 1));
  });

  // A file of a newer version, or of another program, writes a function with a prefix and reads
  // what stands behind it: `_xlfn.FILE.DELETE` is `FILE.DELETE`. No prefix hides a name.
  it.each([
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
  ])('reads the macro function %s behind the prefix of a newer file', (name) => {
    const verdict = inspectFormula(`=_xlfn.${name}(A1)`);
    expect(verdict.safe).toBe(false);
    expect(verdict).toEqual(unsafe('macro4', 1));
  });

  it.each([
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
  ])('reads the network function %s behind the prefix of a newer file', (name) => {
    const verdict = inspectFormula(`=_xlfn.${name}("x")`);
    expect(verdict.safe).toBe(false);
    expect(verdict).toEqual(unsafe('network', 1));
  });

  it.each(['_xlws.', '_xludf.', 'org.openoffice.', 'com.microsoft.', '_xlfn._xlws.'])(
    'reads a dotted macro function behind the prefix %s',
    (prefix) => {
      expect(inspectFormula(`=${prefix}FILE.DELETE("x")`)).toEqual(unsafe('macro4', 1));
    }
  );

  it('reads a DDE function behind the prefix of a newer file', () => {
    expect(inspectFormula('=_xlfn.DDE("cmd","/C calc","A0")')).toEqual(unsafe('dde', 1));
  });

  it('names the construct that comes first', () => {
    expect(inspectFormula('=WEBSERVICE("a")|cmd')).toEqual(unsafe('network', 1));
    expect(inspectFormula("=cmd|' /c calc'!A0+EXEC(\"x\")")).toEqual(unsafe('dde', 4));
  });

  it('reads the expression of a name, which carries no equals sign, the same way', () => {
    expect(inspectFormula("cmd|' /c calc'!A0")).toEqual(unsafe('dde', 3));
    expect(inspectFormula('[1]Data!A1')).toEqual(unsafe('external', 0));
    expect(inspectFormula('EXEC("calc")')).toEqual(unsafe('macro4', 0));
  });

  it('does not trust a literal that never closes', () => {
    // Where an open quote really ends is any reader's guess, so it is read as if it were none.
    expect(inspectFormula('="a|b')).toEqual(unsafe('dde', 3));
    expect(inspectFormula("='It's'!A0|cmd")).toEqual(unsafe('dde', 10));
    expect(inspectFormula('="a')).toEqual({ safe: true });
  });

  it('walks a long formula once, whatever it holds', () => {
    const long = `=${'A1+'.repeat(60_000)}A1`;
    const started = performance.now();
    expect(inspectFormula(long)).toEqual({ safe: true });
    expect(inspectFormula(`${long}|cmd`)).toEqual(unsafe('dde', long.length));
    // A walk that began again behind each character would need seconds for this length; the bound
    // leaves room for a machine that is busy with other work.
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

// The library reads every semicolon of that format as a comma and every bar as a semicolon,
// and writes a semicolon back as the bar: on the way through such a file a semicolon is the pipe.
describe('what a formula would make another program do on its way through a file of the text document (G2-12)', () => {
  const inOds = { inOds: true };

  it.each<[string, string, number]>([
    ['a command behind what the library read as a semicolon', "=cmd;' /c calc'!A0", 4],
    ['the same, wherever it stands', "=SUM(1+1)*cmd;' /C calc'!A0", 13],
    ['a semicolon in an array that never closes', '={1;2', 3],
  ])('names %s', (_label, formula, at) => {
    expect(inspectFormula(formula, inOds)).toEqual(unsafe('dde', at));
  });

  it.each<[string, string]>([
    ['the rows of an inline array', '=SUM({1,2;3,4})'],
    ['the rows of an inline array, and a formula behind it', '=SUM({1,2;3,4})+A1'],
    ['a semicolon inside a string', '="a;b"'],
    ['a brace inside a string, in front of an array', '=IF("a{b"="",SUM({1,2;3,4}),0)'],
  ])('leaves %s alone', (_label, formula) => {
    expect(inspectFormula(formula, inOds)).toEqual({ safe: true });
  });

  it('reads a semicolon as nothing of the kind wherever the formula does not travel through such a file', () => {
    expect(inspectFormula("=cmd;' /c calc'!A0")).toEqual({ safe: true });
  });

  it('names a DDE function there too, where its separators are no pipe', () => {
    expect(inspectFormula('=DDE("cmd","/C calc","A0")', inOds)).toEqual(unsafe('dde', 1));
  });
});
