import { describe, expect, it } from 'vitest';
import type { CellRange } from '../types/grid';
import { SortRefusal } from './sort';
import { footerLineCount, headerLineCount } from './sortStructure';
import { WorkbookEngine } from './workbookEngine';

const ASC = { by: 0, direction: 'asc' } as const;
const DESC = { by: 0, direction: 'desc' } as const;

const range = (lastRow: number, lastCol: number): CellRange => ({
  start: { row: 0, col: 0 },
  end: { row: lastRow, col: lastCol },
});

/** A fresh sheet that holds the given cells, starting at A1. */
const engineWith = (rows: string[][]): WorkbookEngine => {
  const engine = new WorkbookEngine();
  engine.initEmpty('Sort');
  rows.forEach((cells, row) => cells.forEach((text, col) => engine.setCellInput(0, row, col, text)));
  return engine;
};

const column = (engine: WorkbookEngine, col: number, fromRow: number, toRow: number): unknown[] =>
  Array.from({ length: toRow - fromRow + 1 }, (_, index) =>
    engine.getEvaluatedValue(0, fromRow + index, col)
  );

/** The error a call throws, to look at it; `undefined` when it goes through. */
const thrownBy = (call: () => void): unknown => {
  try {
    call();
  } catch (error) {
    return error;
  }
  return undefined;
};

describe('the rows of a block that stay where they are', () => {
  it('counts the rows at the top that read like a title and a row of headers', () => {
    expect(headerLineCount([['Item', 'Name'], [30, 'c'], [10, 'a']])).toBe(1);
    expect(headerLineCount([['Q4 Ledger', ''], ['Item', 'Name'], [30, 'c'], [10, 'a']])).toBe(2);
    expect(headerLineCount([[30, 'c'], [10, 'a']])).toBe(0);
    expect(headerLineCount([['only'], ['row']])).toBe(0);
    // A column of nothing but text has no header of its own, unless its first row is bold.
    expect(headerLineCount([['Item'], ['b'], ['a']])).toBe(0);
    expect(headerLineCount([['Item'], ['b'], ['a']], true)).toBe(1);
    // At most three rows stay, so a block of titles never loses its data.
    expect(
      headerLineCount([['t1'], ['t2'], ['t3'], ['t4'], [1], [2]])
    ).toBe(3);
  });

  it('counts the rows at the bottom that read like a total', () => {
    const block = [
      ['Item', 'Planned'],
      ['Rent', 4200],
      ['Food', 1850],
      ['Total', '=SUM(B3:B4)'],
    ];
    expect(footerLineCount(block, 1, 0)).toBe(1);
    // A row that reads no span of its own column ends the run, and so does an empty row.
    expect(footerLineCount([...block, ['', '']], 1, 0)).toBe(0);
    // A running total in every row is data, not a footer.
    const running = [
      ['d', '=SUM(B2:B2)'],
      ['c', '=SUM(B2:B3)'],
      ['b', '=SUM(B2:B4)'],
      ['a', '=SUM(B2:B5)'],
    ];
    expect(footerLineCount(running, 0, 0)).toBe(0);
  });

  it('keeps a title, a row of headers and the total of the sample ledger where they are', () => {
    const engine = new WorkbookEngine();
    engine.loadSampleLedger();
    const summary = engine.sortRange(0, range(7, 5), [{ by: 1, direction: 'asc' }]);
    expect(summary).toEqual({
      sortedLines: 5,
      movedLines: 4,
      headerLines: 2,
      movedFormulas: 15,
      changedReads: 0,
      footerLines: 1,
    });
    expect(engine.cellDisplay(0, 0, 0)).toBe('Q4 Operating Ledger');
    expect(engine.cellDisplay(0, 1, 0)).toBe('Category');
    expect(column(engine, 0, 2, 6)).toEqual([
      'Documentation & QA',
      'Software Licenses',
      'Security Audits',
      'Infrastructure & Hosting',
      'Hardware & Lab Gear',
    ]);
    // The formula of a row still reads its own row.
    expect(engine.getRawInput(0, 2, 3)).toBe('=B3-C3');
    expect(engine.cellDisplay(0, 2, 3)).toBe('$120.00');
    // The total sums the same five rows, wherever they stand now.
    expect(engine.getRawInput(0, 7, 1)).toBe('=SUM(B3:B7)');
    expect(engine.cellDisplay(0, 7, 1)).toBe('$17,150.00');
    engine.destroy();
  });
});

describe('the references of the formulas a sort carries', () => {
  it('leave the rows around the block, and other sheets, where they are', () => {
    const engine = engineWith([
      ['10', '5'],
      ['Item', 'Price', 'Fee', 'Ref'],
      ['b', '30', '=B3+A1', ''],
      ['a', '20', '=B4+A1', ''],
    ]);
    const second = engine.addSheet()[1].name;
    engine.setCellInput(1, 0, 0, '7');
    engine.setCellInput(0, 2, 3, `=${second}!A1`);
    engine.setCellInput(0, 3, 3, `=${second}!A1`);

    // The block starts below the rate in row 1; its first row reads as the row of headers.
    const block = { start: { row: 1, col: 0 }, end: { row: 3, col: 3 } };
    const summary = engine.sortRange(0, block, [{ by: 1, direction: 'asc' }]);
    expect(summary).toEqual({
      sortedLines: 2,
      movedLines: 2,
      headerLines: 1,
      movedFormulas: 4,
      changedReads: 0,
      footerLines: 0,
    });

    // A1 is outside the block and keeps its address; the rows of the block follow the formula.
    expect(engine.getRawInput(0, 2, 2)).toBe('=B3+A1');
    expect(engine.getEvaluatedValue(0, 2, 2)).toBe(30);
    expect(engine.getRawInput(0, 3, 2)).toBe('=B4+A1');
    expect(engine.getEvaluatedValue(0, 3, 2)).toBe(40);
    // A reference to another sheet never moves.
    expect(engine.getRawInput(0, 2, 3)).toBe(`=${second}!A1`);
    expect(engine.getEvaluatedValue(0, 2, 3)).toBe(7);
    engine.destroy();
  });

  it('refuse a sort that would make a formula read its own cell, and write nothing', () => {
    // `=B$3` reads the fixed cell B3; on the row of B3 it would read itself.
    const engine = engineWith([
      ['30', '=B$3'],
      ['20', 'x'],
      ['10', '5'],
    ]);
    engine.setCellInput(0, 9, 9, 'marker');
    const thrown = thrownBy(() => engine.sortRange(0, range(2, 1), [ASC]));
    expect(thrown).toBeInstanceOf(SortRefusal);
    expect((thrown as SortRefusal).cell).toBe('B3');
    expect((thrown as SortRefusal).formula).toBe('=B$3');
    // The rows are as they were, and the sort left no step: the undo takes back the marker.
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(30);
    expect(engine.getEvaluatedValue(0, 0, 1)).toBe(5);
    engine.undo();
    expect(engine.getEvaluatedValue(0, 9, 9)).toBe(null);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(30);
    // Sorted the other way round the row keeps its place, and nothing is written.
    expect(engine.sortRange(0, range(2, 1), [DESC])).toEqual({
      sortedLines: 3,
      movedLines: 0,
      headerLines: 0,
      movedFormulas: 0,
      changedReads: 0,
      footerLines: 0,
    });
    engine.destroy();
  });

  it('read a row outside the range by its address after the sort', () => {
    const engine = engineWith([
      ['20', '=A1+A2'],
      ['30', '=A2+A3'],
      ['5', ''],
    ]);
    engine.sortRange(0, range(1, 1), [DESC]);
    // A3 lies below the range and keeps its address; the rows of the range follow the formula.
    expect(engine.getRawInput(0, 0, 1)).toBe('=A1+A3');
    expect(engine.getEvaluatedValue(0, 0, 1)).toBe(35);
    expect(engine.getRawInput(0, 1, 1)).toBe('=A2+A3');
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe(25);
    expect(engine.getEvaluatedValue(0, 2, 0)).toBe(5);
    engine.destroy();
  });

  it('refuses a kept distance that would leave the top of the sheet, and writes nothing', () => {
    // Each formula reads the row under or over it; no row of headers stands above the block.
    const engine = engineWith([
      ['30', '=A2'],
      ['10', '=A3'],
      ['20', '=A1'],
    ]);
    const thrown = thrownBy(() => engine.sortRange(0, range(2, 1), [ASC]));
    expect(thrown).toBeInstanceOf(SortRefusal);
    expect((thrown as SortRefusal).cell).toBe('B2');
    expect((thrown as SortRefusal).formula).toBe('=#REF!');
    expect([0, 1, 2].map((row) => engine.cellDisplay(0, row, 1))).toEqual(['10', '20', '30']);
    engine.destroy();
  });
});

describe('what a sort refuses before it writes', () => {
  it('refuses a key column outside the range, and a sort without a key', () => {
    const engine = engineWith([
      ['30', 'c'],
      ['10', 'a'],
    ]);
    expect(() => engine.sortRange(0, range(1, 1), [{ by: 2, direction: 'asc' }])).toThrow(
      /Column C is outside the range/
    );
    expect(() => engine.sortRange(0, range(1, 1), [{ by: Number.NaN, direction: 'asc' }])).toThrow(
      /Column NaN is outside the range/
    );
    expect(() => engine.sortRange(0, range(1, 1), [{ by: 0.5, direction: 'asc' }])).toThrow(
      /outside the range/
    );
    expect(() => engine.sortRange(0, range(1, 1), [])).toThrow(/Choose a column to sort by/);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(30);
    engine.destroy();
  });

  it('takes a column once, whatever a caller repeats', () => {
    const engine = engineWith([
      ['b', '1'],
      ['a', '2'],
      ['c', '3'],
    ]);
    engine.sortRange(0, range(2, 1), [
      { by: 0, direction: 'asc' },
      { by: 0, direction: 'desc' },
    ]);
    expect(column(engine, 0, 0, 2)).toEqual(['a', 'b', 'c']);
    engine.destroy();
  });

  it('refuses a range that holds merged cells', () => {
    const engine = engineWith([
      ['30', 'c'],
      ['10', 'a'],
    ]);
    engine.mergeRange(0, range(0, 1));
    expect(() => engine.sortRange(0, range(1, 1), [ASC])).toThrow(/without merged cells/);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(30);
    engine.destroy();
  });
});
