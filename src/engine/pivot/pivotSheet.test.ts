// The pivot sheets a workbook builds: inserting a pivot makes its sheet with the
// values, the look and the definition, a refresh rebuilds the table and overwrites
// the target, and every operation is one step of the history.

import { describe, expect, it } from 'vitest';
import { ProtectedSheetError } from '../protection';
import { definition, opened, grid, TABLE, STORED, steps } from './pivotSheetFixture';

describe('the pivot sheets of a workbook', () => {
  it('makes the sheet of a pivot with its values, its look and its definition, as one step of the history', () => {
    const engine = opened();

    const sheets = engine.pivots.insert('Pivot', definition());

    expect(sheets.map((sheet) => sheet.name)).toEqual(['Data', 'Pivot']);
    // A sheet of values: a label, a number or nothing, and never a formula or an error.
    expect(grid(engine, 1, 4, 3)).toEqual(TABLE);
    // The look is bold on the header row and on the labels of the columns, nowhere else.
    expect(Object.keys(sheets[1].styles).sort()).toEqual(['0:0', '0:1', '1:1', '1:2']);
    expect(Object.values(sheets[1].styles).every((style) => style.bold)).toBe(true);
    expect(sheets[1].merges).toEqual([]);
    expect(sheets[1].frozenRows).toBe(0);
    // The definition belongs to the sheet it writes into, with the names of the fields.
    expect(sheets[1].pivot).toEqual(STORED);

    // The creation is one step: one undo takes the sheet away, and the redo brings it back.
    expect(steps(engine)).toBe(1);
    engine.undo();
    expect(engine.getSheets().map((sheet) => sheet.name)).toEqual(['Data']);
    expect(engine.getSheets()[0].pivot).toBeUndefined();
    engine.redo();
    expect(grid(engine, 1, 4, 3)).toEqual(TABLE);
    expect(engine.getSheets()[1].pivot).toEqual(STORED);
  });

  it('builds the table again into the same sheet, a smaller one too, as one step of the history', () => {
    const engine = opened();
    engine.pivots.insert('Pivot', definition());
    // Pear becomes a second Apple and East a third West, so the table loses a column and a row.
    engine.setCellInput(0, 2, 1, 'Apple');
    engine.setCellInput(0, 3, 0, 'West');

    engine.pivots.refresh(1);

    expect(grid(engine, 1, 4, 4)).toEqual([
      ['Region', 'Sum of Amount', null, null],
      [null, 'Apple', null, null],
      ['West', 60, null, null],
      [null, null, null, null],
    ]);
    // The sheet holds the new table and nothing of the larger one, not beside or below it.
    expect(grid(engine, 1, 40, 30).flat().filter((value) => value !== null)).toHaveLength(5);
    expect(Object.keys(engine.getSheets()[1].styles).sort()).toEqual(['0:0', '0:1', '1:1']);
    expect(engine.getSheets()[1].pivot).toEqual(STORED);

    // One undo gives the table that stood before and leaves the source as it is.
    const source = grid(engine, 0, 4, 3);
    expect(steps(engine)).toBe(4);
    engine.undo();
    expect(grid(engine, 1, 4, 3)).toEqual(TABLE);
    expect(grid(engine, 0, 4, 3)).toEqual(source);
    engine.redo();
    expect(engine.getEvaluatedValue(1, 2, 1)).toBe(60);
    expect(engine.getEvaluatedValue(1, 3, 2)).toBeNull();
  });

  it('overwrites what was typed into the target, and a cell that stood outside the table', () => {
    const engine = opened();
    engine.pivots.insert('Pivot', definition());
    engine.setCellInput(1, 3, 1, '999');
    engine.setCellInput(1, 20, 5, 'a note beside the table');
    engine.setCellInput(0, 1, 2, '70');

    engine.pivots.refresh(1);

    expect(grid(engine, 1, 4, 3)).toEqual([
      ['Region', 'Sum of Amount', null],
      [null, 'Apple', 'Pear'],
      ['East', 30, 0],
      ['West', 70, 20],
    ]);
    expect(engine.getEvaluatedValue(1, 20, 5)).toBeNull();

    // The refresh is the one step on top: one undo brings back all that stood on the sheet.
    expect(steps(engine)).toBe(5);
    engine.undo();
    expect(engine.getEvaluatedValue(1, 3, 1)).toBe(999);
    expect(engine.getEvaluatedValue(1, 20, 5)).toBe('a note beside the table');
    expect(engine.getEvaluatedValue(0, 1, 2)).toBe(70);
    engine.undo();
    expect(engine.getEvaluatedValue(0, 1, 2)).toBe(10);
  });

  it('keeps what the user made of the sheet and takes a merged block of the old table away', () => {
    const engine = opened();
    engine.pivots.insert('Pivot', definition({ totals: { rows: true, columns: true } }));
    engine.setFreezePanes(1, 2, 1);
    engine.mergeRange(1, { start: { row: 3, col: 0 }, end: { row: 4, col: 0 } });
    engine.setCellInput(0, 1, 2, '11');
    const pivot = engine.getSheets()[1].pivot;

    engine.pivots.refresh(1);

    // The totals row makes West the fourth row.
    expect(engine.getEvaluatedValue(1, 3, 1)).toBe(11);
    expect(engine.getSheets()[1].frozenRows).toBe(2);
    expect(engine.getSheets()[1].frozenCols).toBe(1);
    expect(engine.getSheets()[1].merges).toEqual([]);
    expect(engine.getSheets()[1].pivot).toEqual(pivot);
  });
});

describe('a locked pivot sheet', () => {
  it('refuses the refresh, and a refresh leaves nothing of the old table on the sheet but the definition', () => {
    const engine = opened();
    engine.pivots.insert('Pivot', definition());
    engine.setSheetProtection(1, { enabled: true });
    expect(() => engine.pivots.refresh(1)).toThrow(ProtectedSheetError);
    engine.setSheetProtection(1, undefined);

    // What stood on the cells of the larger table goes when the smaller one is written.
    engine.setCellComment(1, 3, 2, { text: 'on the old corner' });
    engine.setCellHyperlink(1, 3, 2, { target: 'https://example.com' });
    engine.addConditionalRule(1, { id: 'cf-old', minRow: 0, maxRow: 3, minCol: 0, maxCol: 3, kind: 'cellValue', operator: 'greaterThan', value: '1', fillColor: 'FF0000' });
    engine.setCellInput(0, 2, 1, 'Apple');
    engine.setCellInput(0, 3, 0, 'West');
    engine.pivots.refresh(1);

    const sheet = engine.getSheets()[1];
    expect(sheet.comments).toBeUndefined();
    expect(sheet.hyperlinks).toBeUndefined();
    expect(sheet.conditionalFormats).toBeUndefined();
    expect(sheet.merges).toEqual([]);
    expect(sheet.pivot).toEqual(STORED);
    engine.destroy();
  });
});
