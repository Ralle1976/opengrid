import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { buildCsvString, parseWorkbookBuffer, parseWorkbookFile } from './index';
import { buildXlsx, patchZipEntry, textBytes, toBuffer } from './testFixtures';

function csvOf(inputs: string[]): string {
  const engine = new WorkbookEngine();
  engine.initEmpty('Sheet1');
  inputs.forEach((value, col) => engine.setCellInput(0, 0, col, value));
  const csv = buildCsvString(engine, 0);
  engine.destroy();
  return csv;
}

describe('CSV export formula injection guard (K6)', () => {
  it('prefixes text that a spreadsheet would evaluate as a formula', () => {
    expect(csvOf(['+1+1', '-2+3', '@SUM(A1)', '  =cmd', '\t=cmd', '+', '-'])).toBe(
      "'+1+1,'-2+3,'@SUM(A1),'  =cmd,\"'\t=cmd\",'+,'-\n"
    );
  });

  it('leaves numbers, formulas, booleans and harmless text untouched', () => {
    expect(csvOf(['-5', '0.5', '1e5', '=1+1', '=A1>0', '5-3', 'a-b', 'a@b.example', 'e=mc2'])).toBe(
      '-5,0.5,100000,2,FALSE,5-3,a-b,a@b.example,e=mc2\n'
    );
  });

  it('prefixes formula results that happen to be dangerous text', () => {
    expect(csvOf(['="=cmd"'])).toBe("'=cmd\n");
  });

  it('quotes fields so that line breaks cannot split a neutralised value into a new record', () => {
    expect(csvOf(['\r=cmd'])).toBe("\"'\r=cmd\"\n");
    expect(csvOf(['="=cmd,bad"', 'a,b', 'line1\nline2', 'say "hi"'])).toBe(
      "\"'=cmd,bad\",\"a,b\",\"line1\nline2\",\"say \"\"hi\"\"\"\n"
    );
  });

  it('writes formatted display text for dates, times, percents, and currencies (#34)', () => {
    const engine = new WorkbookEngine('en');
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, '45000');
    engine.setCellInput(0, 0, 1, '0.625');
    engine.setCellInput(0, 0, 2, '0.1567');
    engine.setCellInput(0, 0, 3, '1234.5');
    engine.setCellInput(0, 0, 4, '-1234.5');
    engine.updateRangeStyle(0, { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } }, { numFmt: 'date' });
    engine.updateRangeStyle(0, { start: { row: 0, col: 1 }, end: { row: 0, col: 1 } }, { numFmt: 'time' });
    engine.updateRangeStyle(0, { start: { row: 0, col: 2 }, end: { row: 0, col: 2 } }, { numFmt: 'percent' });
    engine.updateRangeStyle(0, { start: { row: 0, col: 3 }, end: { row: 0, col: 4 } }, { numFmt: 'currency' });

    const csv = buildCsvString(engine, 0);
    engine.destroy();
    expect(csv).toBe('3/15/2023,3:00 PM,15.7%,"$1,234.50","-$1,234.50"\n');
  });

  it('strips the export apostrophe on CSV re-import so formula-like text round-trips unchanged (#58)', () => {
    const csv = "Name,Note\nEve,+1+1\nAdam,@SUM(A1)\nDash,-2+3\nEq,'=cmd\nSum,'=1+1\nLead,  =cmd\nTab,\t=cmd\nQuote,'hello\nPlus,+\nMinus,-\nPlain,hello\n";
    const first = parseWorkbookBuffer(toBuffer(textBytes(csv)), 'qa-io-injection.csv');
    const engine1 = new WorkbookEngine('en');
    engine1.loadSheets(first);
    const exported = buildCsvString(engine1, 0);
    engine1.destroy();

    expect(exported).toBe(
      "Name,Note\nEve,'+1+1\nAdam,'@SUM(A1)\nDash,'-2+3\nEq,'=cmd\nSum,'=1+1\nLead,'  =cmd\nTab,\"'\t=cmd\"\nQuote,'hello\nPlus,'+\nMinus,'-\nPlain,hello\n"
    );

    const second = parseWorkbookBuffer(toBuffer(textBytes(exported)), 'qa-io-injection.csv');
    const engine2 = new WorkbookEngine('en');
    engine2.loadSheets(second);
    expect(engine2.cellDisplay(0, 1, 1)).toBe('+1+1');
    expect(engine2.cellDisplay(0, 2, 1)).toBe('@SUM(A1)');
    expect(engine2.cellDisplay(0, 3, 1)).toBe('-2+3');
    expect(engine2.cellDisplay(0, 4, 1)).toBe('=cmd');
    expect(engine2.cellDisplay(0, 5, 1)).toBe('=1+1');
    expect(engine2.cellDisplay(0, 6, 1)).toBe('  =cmd');
    expect(engine2.cellDisplay(0, 7, 1)).toBe('\t=cmd');
    expect(engine2.cellDisplay(0, 8, 1)).toBe("'hello");
    expect(engine2.cellDisplay(0, 9, 1)).toBe('+');
    expect(engine2.cellDisplay(0, 10, 1)).toBe('-');
    expect(engine2.cellDisplay(0, 11, 1)).toBe('hello');
    expect(buildCsvString(engine2, 0)).toBe(exported);
    engine2.destroy();
  });

  it('quotes every separator candidate, so a file of one column stays one column on re-import (#63)', () => {
    // Unquoted, a lone tab or semicolon outweighs the comma that separates no field here: the
    // reader takes it for the separator, splits the cell, and runs the rest as a formula.
    const engine1 = new WorkbookEngine('en');
    engine1.initEmpty('Sheet1');
    engine1.setCellInput(0, 0, 0, 'Note');
    engine1.setCellInput(0, 1, 0, '\t=cmd');
    engine1.setCellInput(0, 2, 0, 'a;b');
    engine1.setCellInput(0, 3, 0, 'x|y');
    const exported = buildCsvString(engine1, 0);
    engine1.destroy();
    expect(exported).toBe('Note\n"\'\t=cmd"\n"a;b"\n"x|y"\n');

    const engine2 = new WorkbookEngine('en');
    engine2.loadSheets(parseWorkbookBuffer(toBuffer(textBytes(exported)), 'one-column.csv'));
    expect([1, 2, 3].map((row) => engine2.cellDisplay(0, row, 0))).toEqual(['\t=cmd', 'a;b', 'x|y']);
    expect(buildCsvString(engine2, 0)).toBe(exported);
    engine2.destroy();
  });

  it('round-trips quoted carriage-return formula-like text and numeric negatives without drift (#58)', () => {
    const engine1 = new WorkbookEngine('en');
    engine1.initEmpty('Sheet1');
    engine1.setCellInput(0, 0, 0, 'text');
    engine1.setCellInput(0, 0, 1, 'num');
    engine1.setCellInput(0, 1, 0, "'\r=cmd");
    engine1.setCellInput(0, 1, 1, '-5');
    const exported = buildCsvString(engine1, 0);
    engine1.destroy();

    expect(exported).toBe("text,num\n\"'\r=cmd\",-5\n");

    const parsed = parseWorkbookBuffer(toBuffer(textBytes(exported)), 'cr.csv');
    const engine2 = new WorkbookEngine('en');
    engine2.loadSheets(parsed);
    expect(engine2.cellDisplay(0, 1, 0)).toBe('\r=cmd');
    expect(engine2.getEvaluatedValue(0, 1, 1)).toBe(-5);
    expect(buildCsvString(engine2, 0)).toBe(exported);
    engine2.destroy();
  });

  it('keeps unquoted unsafe CSV formulas neutralized as text instead of stripping the apostrophe (#82)', () => {
    const csv = 'A,B\n=WEBSERVICE("https://example.invalid/x"),=DDE("cmd","/C calc","A0")\n=[1]Sheet1!A1,=EXEC("calc")\n';
    const parsed = parseWorkbookFile(toBuffer(textBytes(csv)), 'unsafe.csv');
    expect(parsed.sheets[0].unsafeCells).toHaveLength(4);
    expect(parsed.sheets[0].data[1][0]).toBe('\'=WEBSERVICE("https://example.invalid/x")');
    expect(parsed.sheets[0].data[2][1]).toBe('\'=EXEC("calc")');

    const engine = new WorkbookEngine('en');
    engine.loadWorkbook(parsed.sheets);
    expect(engine.isFormulaCell(0, 1, 0)).toBe(false);
    expect(engine.isFormulaCell(0, 1, 1)).toBe(false);
    expect(engine.isFormulaCell(0, 2, 0)).toBe(false);
    expect(engine.isFormulaCell(0, 2, 1)).toBe(false);
    expect(engine.cellDisplay(0, 1, 0)).toBe('=WEBSERVICE("https://example.invalid/x")');
    expect(engine.cellDisplay(0, 2, 1)).toBe('=EXEC("calc")');
    engine.destroy();
  });

  it('keeps unsafe formulas in HTML text-table cells neutralized without stripping the apostrophe (#82)', () => {
    // SheetJS parses HTML table cells as string cells without `cell.f`, exercising the text-table apostrophe guard.
    const html =
      '<table><tr><td>=WEBSERVICE("https://example.invalid/x")</td><td>=EXEC("calc")</td></tr></table>';
    const parsed = parseWorkbookFile(toBuffer(textBytes(html)), 'unsafe-table.xls');
    expect(parsed.sheets[0].unsafeCells).toHaveLength(2);
    expect(parsed.sheets[0].data[0][0]).toBe('\'=WEBSERVICE("https://example.invalid/x")');
    expect(parsed.sheets[0].data[0][1]).toBe('\'=EXEC("calc")');

    const engine = new WorkbookEngine('en');
    engine.loadWorkbook(parsed.sheets);
    expect(engine.isFormulaCell(0, 0, 0)).toBe(false);
    expect(engine.isFormulaCell(0, 0, 1)).toBe(false);
    expect(engine.cellDisplay(0, 0, 0)).toBe('=WEBSERVICE("https://example.invalid/x")');
    expect(engine.cellDisplay(0, 0, 1)).toBe('=EXEC("calc")');
    engine.destroy();
  });

  it('neutralizes numeric cells whose custom Excel formatCode produces formula-prefixed text (#83)', () => {
    const engine = new WorkbookEngine('en');
    engine.loadWorkbook([
      {
        name: 'Sheet1',
        data: [[1, 2, 3, 4, 5, 6, 7, -5, -1234.5, -0.157]],
        styles: {
          '0:0': { formatCode: '"=cmd|\' /C calc\'!A0"0' },
          '0:1': { formatCode: '"+1+1"0' },
          '0:2': { formatCode: '"  =cmd"0' },
          '0:3': { formatCode: '"\t=cmd"0' },
          '0:4': { formatCode: '"\r=cmd"0' },
          '0:5': { formatCode: '"-SUM(A1)"0' },
          '0:6': { formatCode: '"-A"0' },
          '0:8': { numFmt: 'currency' },
          '0:9': { numFmt: 'percent' },
        },
      },
    ]);

    const csv = buildCsvString(engine, 0);
    engine.destroy();
    const fields = csv.trimEnd().split(',');
    expect(fields[0]).toBe("\"'=cmd|' /C calc'!A01\"");
    expect(fields[1]).toBe("'+1+12");
    expect(fields[2]).toBe("'  =cmd3");
    expect(fields[3]).toBe("\"'\t=cmd4\"");
    expect(fields[4]).toBe("\"'\r=cmd5\"");
    expect(fields[5]).toBe("'-SUM(A1)6");
    expect(fields[6]).toBe("'-A7");
    expect(fields[7]).toBe('-5');
    // Standard negative currency and percent stay untouched.
    expect(csv).toContain(',"-$1,234.50",-15.7%\n');

    // Also verify leading `@` and `\n` are neutralized regardless of numeric raw type.
    const stub = {
      extractSheetMatrix: () => [[1, 2]],
      cellDisplay: (_s: number, _r: number, c: number) => (c === 0 ? '@SUM(A1)' : '\n=cmd'),
    } as unknown as WorkbookEngine;
    expect(buildCsvString(stub, 0)).toBe("'@SUM(A1),\"'\n=cmd\"\n");
  });

  it('allows safe signed positive numeric formats while still neutralizing unsafe + payloads (#83)', () => {
    const engine = new WorkbookEngine('en');
    engine.loadWorkbook([
      {
        name: 'Sheet1',
        data: [[5, 0.157, 1234.5, 2, 3, "'+5"]],
        styles: {
          '0:0': { formatCode: '+0;-0;0' },
          '0:1': { formatCode: '+0.0%;-0.0%;0.0%' },
          '0:2': { formatCode: '+$#,##0.00;-$#,##0.00;$0.00' },
          '0:3': { formatCode: '"+1+1"0' },
          '0:4': { formatCode: '"+SUM(A1)"0' },
        },
      },
    ]);

    const csv = buildCsvString(engine, 0);
    engine.destroy();
    expect(csv).toBe('+5,+15.7%,"+$1,234.50",\'+1+12,\'+SUM(A1)3,\'+5\n');
  });

  it('neutralizes crafted XLSX numeric formatCode end-to-end on import -> CSV export (#83)', () => {
    const crafted = patchZipEntry(buildXlsx([[1]]), 'xl/styles.xml', (xml) =>
      xml
        .replace(
          /<fonts\b/,
          '<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;=WEBSERVICE(1)&quot;0"/></numFmts><fonts'
        )
        .replace(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/, (_m, body: string) =>
          `<cellXfs count="2">${body}<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>`
        )
    );
    const withStyledCell = patchZipEntry(crafted, 'xl/worksheets/sheet1.xml', (xml) =>
      xml.replace('<c r="A1"', '<c r="A1" s="1"')
    );
    const parsed = parseWorkbookBuffer(toBuffer(withStyledCell), 'crafted-fmt.xlsx');
    const engine = new WorkbookEngine('en');
    engine.loadWorkbook(parsed);
    const csv = buildCsvString(engine, 0);
    engine.destroy();
    expect(csv).toBe("'=WEBSERVICE(1)1\n");
  });
});

describe('CSV date and time import formatting (#33)', () => {
  it('formats German DMY dates as dates instead of bare serials or raw strings', () => {
    const csv = 'Datum;Betrag\n01.03.2024;1.234,50\n15.12.2023;12,00\n';
    const parsed = parseWorkbookBuffer(toBuffer(textBytes(csv)), 'german_dates.csv');

    const enEngine = new WorkbookEngine('en');
    enEngine.loadSheets(parsed);
    expect(enEngine.getEvaluatedValue(0, 1, 0)).toBe(45352);
    expect(enEngine.getEvaluatedValue(0, 2, 0)).toBe(45275);
    expect(enEngine.getEvaluatedValue(0, 1, 1)).toBe(1234.5);
    expect(enEngine.getEvaluatedValue(0, 2, 1)).toBe(12);
    expect(enEngine.getSheets()[0].styles['1:0']?.numFmt).toBe('date');
    expect(enEngine.cellDisplay(0, 1, 0)).toBe('3/1/2024');
    expect(enEngine.cellDisplay(0, 2, 0)).toBe('12/15/2023');
    enEngine.destroy();

    const deEngine = new WorkbookEngine('de');
    deEngine.loadSheets(parsed);
    expect(deEngine.getEvaluatedValue(0, 1, 1)).toBe(1234.5);
    expect(deEngine.getEvaluatedValue(0, 2, 1)).toBe(12);
    expect(deEngine.cellDisplay(0, 1, 0)).toBe('01.03.2024');
    expect(deEngine.cellDisplay(0, 2, 0)).toBe('15.12.2023');
    deEngine.destroy();
  });

  it('imports German decimal amounts and percentages accurately in both EN and DE locales (#19)', () => {
    const csv =
      'Artikel;Preis;Menge\n' +
      'Käse;2,50;3\n' +
      'Brot;1,20;2\n' +
      'Joghurt "Nature";0,95;10\n' +
      'Groß;1.234,50;12,00\n' +
      'Million;1.234.567,89;-1.234,50\n' +
      'Quote;15,7%;1,5e2\n' +
      'Gramm;1,234;1\n' +
      'Kasse;10.000;1\n' +
      'Konto;12.345;1\n';
    const parsed = parseWorkbookBuffer(toBuffer(textBytes(csv)), 'semi_de.csv');

    for (const locale of ['en', 'de'] as const) {
      const engine = new WorkbookEngine(locale);
      engine.loadSheets(parsed);
      expect(engine.getEvaluatedValue(0, 1, 1)).toBe(2.5);
      expect(engine.getEvaluatedValue(0, 2, 1)).toBe(1.2);
      expect(engine.getEvaluatedValue(0, 3, 1)).toBe(0.95);
      expect(engine.getEvaluatedValue(0, 4, 1)).toBe(1234.5);
      expect(engine.getEvaluatedValue(0, 4, 2)).toBe(12);
      expect(engine.getEvaluatedValue(0, 5, 1)).toBe(1234567.89);
      expect(engine.getEvaluatedValue(0, 5, 2)).toBe(-1234.5);
      expect(engine.getEvaluatedValue(0, 6, 1)).toBeCloseTo(0.157, 6);
      expect(engine.getSheets()[0].styles['6:1']?.numFmt).toBe('percent');
      expect(engine.getEvaluatedValue(0, 6, 2)).toBe(150);
      expect(engine.getEvaluatedValue(0, 7, 1)).toBe(1.234);
      // One group of thousands: in a file that is German throughout it is a group, not three decimals (#64).
      expect(engine.getEvaluatedValue(0, 8, 1)).toBe(10000);
      expect(engine.getEvaluatedValue(0, 9, 1)).toBe(12345);

      engine.setCellInput(0, 10, 1, '=SUM(B2:B4)');
      expect(engine.getEvaluatedValue(0, 10, 1)).toBeCloseTo(4.65, 6);
      engine.destroy();
    }
  });

  it('keeps a single group of three digits after a dot as decimals where the file gives English signals (#64)', () => {
    const csv = 'Item,Price,Rate\nCheese,"1,234.50",1.234\nBread,10.000,2.5\nSolo,12.345,0.95\n';
    const parsed = parseWorkbookBuffer(toBuffer(textBytes(csv)), 'one_group_en.csv');

    for (const locale of ['en', 'de'] as const) {
      const engine = new WorkbookEngine(locale);
      engine.loadSheets(parsed);
      expect(engine.getEvaluatedValue(0, 1, 2)).toBe(1.234);
      expect(engine.getEvaluatedValue(0, 2, 1)).toBe(10);
      expect(engine.getEvaluatedValue(0, 3, 1)).toBe(12.345);
      engine.destroy();
    }
  });

  it('keeps English thousands commas and dot decimals intact in both EN and DE locales (#19)', () => {
    const csv = 'Item,Price,Count,Rate\nCheese,"1,234.50","1,234",15.7%\nBread,2.50,"1,234,567",0.95\n';
    const parsed = parseWorkbookBuffer(toBuffer(textBytes(csv)), 'english_en.csv');

    for (const locale of ['en', 'de'] as const) {
      const engine = new WorkbookEngine(locale);
      engine.loadSheets(parsed);
      expect(engine.getEvaluatedValue(0, 1, 1)).toBe(1234.5);
      expect(engine.getEvaluatedValue(0, 1, 2)).toBe(1234);
      expect(engine.getEvaluatedValue(0, 1, 3)).toBeCloseTo(0.157, 6);
      expect(engine.getEvaluatedValue(0, 2, 1)).toBe(2.5);
      expect(engine.getEvaluatedValue(0, 2, 2)).toBe(1234567);
      expect(engine.getEvaluatedValue(0, 2, 3)).toBe(0.95);
      engine.destroy();
    }
  });

  it('formats ISO dates, datetimes, and times while leaving plain numbers untouched', () => {
    const csv = 'id,date,time,serial\n1,2024-03-15,14:30,45352\n2,2024-03-15T10:30:00,08:15:00,100\n';
    const parsed = parseWorkbookBuffer(toBuffer(textBytes(csv)), 'dates_iso.csv');

    const enEngine = new WorkbookEngine('en');
    enEngine.loadSheets(parsed);
    expect(enEngine.getEvaluatedValue(0, 1, 1)).toBe(45366);
    expect(enEngine.getEvaluatedValue(0, 2, 1)).toBe(45366.4375);
    expect(enEngine.cellDisplay(0, 1, 1)).toBe('3/15/2024');
    expect(enEngine.cellDisplay(0, 2, 1)).toBe('3/15/2024 10:30 AM');
    expect(enEngine.cellDisplay(0, 1, 2)).toBe('2:30 PM');
    expect(enEngine.cellDisplay(0, 1, 3)).toBe('45352');
    expect(enEngine.getSheets()[0].styles['1:3']?.numFmt).toBeUndefined();
    enEngine.destroy();

    const deEngine = new WorkbookEngine('de');
    deEngine.loadSheets(parsed);
    expect(deEngine.cellDisplay(0, 1, 1)).toBe('15.03.2024');
    expect(deEngine.cellDisplay(0, 2, 1)).toBe('15.03.2024 10:30');
    expect(deEngine.cellDisplay(0, 1, 2)).toBe('14:30');
    deEngine.destroy();
  });
});
