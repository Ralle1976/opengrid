import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { buildCsvString } from './index';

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
      "'+1+1,'-2+3,'@SUM(A1),'  =cmd,'\t=cmd,'+,'-\n"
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
});
