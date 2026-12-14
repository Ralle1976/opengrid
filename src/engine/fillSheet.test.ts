import { beforeEach, describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';
import { MAX_COLUMNS, MAX_ROWS } from './limits';

describe('fillRange in the workbook engine', () => {
  let engine: WorkbookEngine;
  beforeEach(() => {
    engine = new WorkbookEngine('en');
    engine.initEmpty();
  });

  it('continues a series and keeps the written values', () => {
    engine.setCellInput(0, 0, 0, '10');
    engine.setCellInput(0, 1, 0, '20');
    engine.fillRange(
      0,
      { start: { row: 0, col: 0 }, end: { row: 1, col: 0 } },
      { start: { row: 2, col: 0 }, end: { row: 4, col: 0 } }
    );
    expect(engine.getEvaluatedValue(0, 2, 0)).toBe(30);
    expect(engine.getEvaluatedValue(0, 4, 0)).toBe(50);
  });

  it('moves a formula with its references and counts the translation', () => {
    engine.setCellInput(0, 0, 1, '3');
    engine.setCellInput(0, 1, 1, '10');
    engine.setCellInput(0, 0, 0, '=B1*2');
    engine.fillRange(
      0,
      { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
      { start: { row: 1, col: 0 }, end: { row: 2, col: 0 } }
    );
    expect(engine.getRawInput(0, 1, 0)).toBe('=B2*2');
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe(20);
    expect(engine.getRawInput(0, 2, 0)).toBe('=B3*2');
  });

  it('copies a plain value when the strip has no series', () => {
    engine.setCellInput(0, 0, 0, 'true');
    engine.fillRange(
      0,
      { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
      { start: { row: 1, col: 0 }, end: { row: 1, col: 0 } }
    );
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe(true);
  });

  it('undoes the fill as one step', () => {
    engine.setCellInput(0, 0, 0, '10');
    engine.setCellInput(0, 1, 0, '20');
    engine.fillRange(
      0,
      { start: { row: 0, col: 0 }, end: { row: 1, col: 0 } },
      { start: { row: 2, col: 0 }, end: { row: 3, col: 0 } }
    );
    expect(engine.getEvaluatedValue(0, 2, 0)).toBe(30);
    engine.undo();
    expect(engine.getEvaluatedValue(0, 2, 0)).toBeNull();
    expect(engine.getEvaluatedValue(0, 3, 0)).toBeNull();
    // The source keeps its content.
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(10);
  });

  it('carries the bold style of the pattern cell it repeats', () => {
    engine.setCellInput(0, 0, 0, 'x');
    engine.setCellInput(0, 1, 0, 'y');
    engine.updateRangeStyle(0, { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } }, { bold: true });
    engine.fillRange(
      0,
      { start: { row: 0, col: 0 }, end: { row: 1, col: 0 } },
      { start: { row: 2, col: 0 }, end: { row: 3, col: 0 } }
    );
    expect(engine.getSheets()[0].styles['2:0']?.bold).toBe(true);
    expect(engine.getSheets()[0].styles['3:0']?.bold).toBeUndefined();

    // The look the fill wrote goes with its values: the one undo takes the whole fill back,
    // and the step before it — the bold of the pattern cell — stays.
    engine.undo();
    expect(engine.getSheets()[0].styles['2:0']).toBeUndefined();
    expect(engine.getSheets()[0].styles['0:0']?.bold).toBe(true);
  });

  it('refuses a fill past the last row, names the limit and writes nothing', () => {
    engine.setCellInput(0, MAX_ROWS - 1, 0, '1');
    const lastRow = { start: { row: MAX_ROWS - 1, col: 0 }, end: { row: MAX_ROWS - 1, col: 0 } };
    const beyond = { start: { row: MAX_ROWS, col: 0 }, end: { row: MAX_ROWS, col: 0 } };

    expect(() => engine.fillRange(0, lastRow, beyond)).toThrow(
      `Sheet "Sheet1" has ${MAX_ROWS + 1} rows, which is more than the ${MAX_ROWS} rows supported per sheet.`
    );

    // The refusal wrote no cell and left no step for Undo: the one undo takes back the typed cell.
    expect(engine.getSheets()[0].rows).toBe(MAX_ROWS);
    engine.undo();
    expect(engine.getEvaluatedValue(0, MAX_ROWS - 1, 0)).toBeNull();
  });

  it('refuses a fill past the last column the same way', () => {
    engine.setCellInput(0, 0, MAX_COLUMNS - 1, '2');
    const lastColumn = { start: { row: 0, col: MAX_COLUMNS - 1 }, end: { row: 0, col: MAX_COLUMNS - 1 } };
    const beyond = { start: { row: 0, col: MAX_COLUMNS }, end: { row: 0, col: MAX_COLUMNS } };

    expect(() => engine.fillRange(0, lastColumn, beyond)).toThrow(
      `Sheet "Sheet1" has ${MAX_COLUMNS + 1} columns, which is more than the ${MAX_COLUMNS} columns supported per sheet.`
    );

    engine.undo();
    expect(engine.getEvaluatedValue(0, 0, MAX_COLUMNS - 1)).toBeNull();
  });

  it('refuses a target that is not an adjacent extension', () => {
    engine.setCellInput(0, 0, 0, '1');
    expect(() =>
      engine.fillRange(
        0,
        { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
        { start: { row: 5, col: 0 }, end: { row: 6, col: 0 } }
      )
    ).toThrow();
  });

  it('reports how far a column reaches', () => {
    expect(engine.columnExtent(0, 0)).toBe(0);
    engine.setCellInput(0, 4, 0, 'x');
    expect(engine.columnExtent(0, 0)).toBe(5);
  });
});
