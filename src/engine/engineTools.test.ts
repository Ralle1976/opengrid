import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';
import { ProtectedSheetError } from './protection';
import type { CellRange, RawCellValue } from '../types/grid';

const at = (row: number, col: number): CellRange => ({ start: { row, col }, end: { row, col } });
const cell = (row: number, col: number) => ({ row, col });
const rect = (minRow: number, minCol: number, maxRow: number, maxCol: number): CellRange => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});

function opened(data: RawCellValue[][]): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.loadSheets([{ name: 'Data', data }]);
  return engine;
}

const TABLE: RawCellValue[][] = [
  ['Region', 'Amount', 'Note'],
  ['North', 120, 'a'],
  ['South', 80, 'b'],
  ['North', 120, 'c'],
  ['East', 200, 'd'],
];

describe('removing the rows that repeat an earlier row', () => {
  it('takes the later of alike rows away, and one undo brings it back', () => {
    const engine = opened(TABLE);
    const rows = engine.getSheets()[0].rows;
    expect(engine.tools.removeDuplicates(0, rect(0, 0, 4, 2), [0, 1], true)).toBe(1);
    expect(engine.getSheets()[0].rows).toBe(rows - 1);
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe('East');
    expect(engine.getEvaluatedValue(0, 4, 0)).toBeNull();
    expect(engine.canUndo()).toBe(true);
    engine.undo();
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe('North');
    expect(engine.getEvaluatedValue(0, 4, 0)).toBe('East');
    expect(engine.getSheets()[0].rows).toBe(rows);
    engine.redo();
    expect(engine.getEvaluatedValue(0, 4, 0)).toBeNull();
    engine.destroy();
  });

  it('takes the later of alike rows when every column is compared', () => {
    const engine = opened([['Region', 'Amount'], ['North', 120], ['South', 80], ['North', 120]]);
    expect(engine.tools.removeDuplicates(0, rect(0, 0, 3, 1), [], true)).toBe(1);
    expect(engine.getEvaluatedValue(0, 3, 0)).toBeNull();
    engine.destroy();
  });

  it('compares only the columns chosen', () => {
    const engine = opened([['North', 1], ['North', 2]]);
    expect(engine.tools.removeDuplicates(0, rect(0, 0, 1, 1), [1], false)).toBe(0);
    expect(engine.tools.removeDuplicates(0, rect(0, 0, 1, 1), [0], false)).toBe(1);
    expect(engine.getEvaluatedValue(0, 1, 0)).toBeNull();
    engine.destroy();
  });

  it('never counts a row that is empty in the compared columns', () => {
    const engine = opened([['', '', 'x'], ['', '', 'y']]);
    expect(engine.tools.removeDuplicates(0, rect(0, 0, 1, 2), [0, 1], false)).toBe(0);
    expect(engine.canUndo()).toBe(false);
    engine.destroy();
  });

  it('takes whole rows, so the cells beside the range stay in line and the formulas follow', () => {
    const engine = opened([
      ['x', 1, 'one', '=B3'],
      ['x', 2, 'two', null],
      ['y', 3, 'three', null],
    ]);
    engine.setCellComment(0, 2, 0, { text: 'on y' });
    expect(engine.tools.removeDuplicates(0, rect(0, 0, 2, 0), [0], false)).toBe(1);
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe(3);
    expect(engine.getEvaluatedValue(0, 1, 2)).toBe('three');
    expect(engine.getRawInput(0, 0, 3)).toBe('=B2');
    expect(engine.getEvaluatedValue(0, 0, 3)).toBe(3);
    expect(engine.getSheets()[0].comments?.['1:0']?.text).toBe('on y');
    engine.undo();
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe(2);
    expect(engine.getRawInput(0, 0, 3)).toBe('=B3');
    expect(engine.getSheets()[0].comments?.['2:0']?.text).toBe('on y');
    engine.destroy();
  });

  it('is refused on a locked sheet before a row moves', () => {
    const engine = opened(TABLE);
    engine.setSheetProtection(0, { enabled: true });
    expect(() => engine.tools.removeDuplicates(0, rect(0, 0, 3, 2), [], true)).toThrow(ProtectedSheetError);
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe('North');
    engine.destroy();
  });
});

describe('cutting a text into columns', () => {
  it('writes the fields from the cell to the right, and one undo takes them back', () => {
    const engine = opened([['Doe, John'], ['Smith, Jane']]);
    expect(engine.tools.textToColumns(0, rect(0, 0, 1, 0), 'comma')).toBe(2);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe('Doe');
    expect(engine.getEvaluatedValue(0, 0, 1)).toBe(' John');
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe(' Jane');
    engine.undo();
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe('Doe, John');
    expect(engine.getEvaluatedValue(0, 1, 1)).toBeNull();
    engine.destroy();
  });

  it('writes a field the way it would be typed, and leaves a row that does not split as it is', () => {
    const engine = opened([[123.456, null], ['1;2;3', null]]);
    engine.updateRangeStyle(0, at(0, 0), { numFmt: 'number', decimals: 2 });
    expect(engine.tools.textToColumns(0, rect(0, 0, 1, 0), 'semicolon')).toBe(3);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(123.456);
    expect([1, 2, 3].map((_, col) => engine.getEvaluatedValue(0, 1, col))).toEqual([1, 2, 3]);
    engine.destroy();
  });

  it('reads what the cell shows, not the formula that makes it', () => {
    const engine = opened([['="a,b"', null]]);
    expect(engine.tools.textToColumns(0, at(0, 0), 'comma')).toBe(2);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe('a');
    expect(engine.getEvaluatedValue(0, 0, 1)).toBe('b');
    engine.destroy();
  });

  it('is refused over a merged cell before anything is written', () => {
    const engine = opened([['a,b', null, null]]);
    engine.mergeRange(0, rect(0, 1, 0, 2));
    expect(() => engine.tools.textToColumns(0, at(0, 0), 'comma')).toThrow(/merged cell/);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe('a,b');
    engine.destroy();
  });

  it('opens no step of the history when no row splits', () => {
    const engine = opened([['one text'], ['another']]);
    expect(engine.tools.textToColumns(0, rect(0, 0, 1, 0), 'comma')).toBe(0);
    expect(engine.canUndo()).toBe(false);
    expect(() => engine.setCellInput(0, 0, 0, 'typed')).not.toThrow();
    expect(engine.canUndo()).toBe(true);
    engine.destroy();
  });
});

describe('the search for a value that reaches a goal', () => {
  /** A sheet whose set cell A1 reads the changing cell B1, which holds 10. */
  const solvable = (): WorkbookEngine => opened([['=2*B1+1', 10]]);

  it('finds the value, writes it as one step, and one undo takes it back', () => {
    const engine = solvable();
    expect(engine.canUndo()).toBe(false);
    const outcome = engine.tools.goalSeek(0, cell(0, 0), 11, cell(0, 1));
    expect(outcome.ok).toBe(true);
    expect(engine.getEvaluatedValue(0, 0, 1)).toBeCloseTo(5, 6);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBeCloseTo(11, 3);
    engine.undo();
    expect(engine.getEvaluatedValue(0, 0, 1)).toBe(10);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(21);
    engine.destroy();
  });

  it('leaves everything as it was, and opens no step, when nothing is found', () => {
    const flat = opened([['=B1*0+4', 10]]);
    expect(flat.tools.goalSeek(0, cell(0, 0), 11, cell(0, 1))).toMatchObject({ ok: false, reason: 'flat' });
    expect(flat.canUndo()).toBe(false);

    const unreachable = opened([['=B1*B1', 10]]);
    expect(unreachable.tools.goalSeek(0, cell(0, 0), -5, cell(0, 1))).toMatchObject({ ok: false, reason: 'noSolution' });
    expect(unreachable.canUndo()).toBe(false);

    const noNumber = opened([['text', 1]]);
    expect(noNumber.tools.goalSeek(0, cell(0, 0), 3, cell(0, 1))).toMatchObject({ ok: false, reason: 'notNumber' });

    for (const engine of [flat, unreachable, noNumber]) {
      expect(engine.getEvaluatedValue(0, 0, 1)).toBe(engine === noNumber ? 1 : 10);
      engine.destroy();
    }
  });

  it('refuses a changing cell that holds a formula, and a locked sheet', () => {
    const engine = opened([['=1+1', '=A1*2']]);
    expect(() => engine.tools.goalSeek(0, cell(0, 1), 10, cell(0, 0))).toThrow(/value, not a formula/);
    expect(engine.getRawInput(0, 0, 0)).toBe('=1+1');
    engine.setSheetProtection(0, { enabled: true });
    expect(() => engine.tools.goalSeek(0, cell(0, 1), 10, cell(0, 1))).toThrow(ProtectedSheetError);
    engine.destroy();
  });
});

describe('text cut into fields', () => {
  it('writes each field the way its cell takes it: a cell of the text format keeps "2" text', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('S');
    engine.setCellInput(0, 0, 0, '1+1,2');
    engine.updateRangeStyle(0, { start: { row: 0, col: 1 }, end: { row: 0, col: 1 } }, { formatCode: '@' });
    expect(engine.tools.textToColumns(0, { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } }, 'comma')).toBe(2);
    expect(engine.getEvaluatedValue(0, 0, 1)).toBe('2');
    expect(engine.isFormulaCell(0, 0, 0)).toBe(false);
    engine.destroy();
  });
});
