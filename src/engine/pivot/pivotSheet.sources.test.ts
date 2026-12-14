// The pivot and the sheet it reads from: the definition follows the source through a
// rename and into a duplicate, the source is read where its bounds say, and a label
// that looks like a formula or a number is written as a text.

import { describe, expect, it } from 'vitest';
import { definition, grid, opened, over, steps, STORED, TABLE } from './pivotSheetFixture';

describe('the pivot and its source sheet', () => {
  it('lets the name of the source follow the sheet through a rename, and keeps the pivot on a renamed target', () => {
    const engine = opened();
    engine.pivots.insert('Pivot', definition());

    engine.renameSheet(0, 'Sales');

    expect(engine.getSheets().map((sheet) => sheet.name)).toEqual(['Sales', 'Pivot']);
    expect(engine.getSheets()[1].pivot?.source.sheetName).toBe('Sales');
    engine.setCellInput(0, 1, 2, '70');
    engine.pivots.refresh(1);
    expect(engine.getEvaluatedValue(1, 3, 1)).toBe(70);

    // The undo of the rename takes the definition back to the name the sheet had.
    expect(steps(engine)).toBe(4);
    engine.undo();
    engine.undo();
    engine.undo();
    expect(engine.getSheets().map((sheet) => sheet.name)).toEqual(['Data', 'Pivot']);
    expect(engine.getSheets()[1].pivot).toEqual(STORED);
    engine.redo();
    expect(engine.getSheets()[1].pivot?.source.sheetName).toBe('Sales');

    engine.renameSheet(1, 'My pivot');
    const kept = engine.getSheets()[1].pivot;
    expect(kept?.source.sheetName).toBe('Sales');
    engine.setCellInput(0, 2, 2, '50');
    engine.pivots.refresh(1);
    expect(engine.getEvaluatedValue(1, 3, 2)).toBe(50);
    expect(engine.getSheets()[1].pivot).toEqual(kept);
  });

  it('carries the definition into a copy of the target sheet, as a copy of its own', () => {
    const engine = opened();
    engine.pivots.insert('Pivot', definition());

    engine.duplicateSheet(1);

    const [, pivot, copy] = engine.getSheets();
    expect(copy.pivot).toEqual(pivot.pivot);
    expect(copy.pivot).not.toBe(pivot.pivot);
    engine.setCellInput(0, 1, 2, '50');
    engine.pivots.refresh(2);
    expect(engine.getEvaluatedValue(2, 3, 1)).toBe(50);
    expect(engine.getEvaluatedValue(1, 3, 1)).toBe(10);
  });

  it('reads the source where its bounds say, not from the corner of the sheet', () => {
    // The source stands at B6:D9, and the fields are named in the columns of the sheet.
    const at = { sheetName: 'Data', bounds: { minRow: 5, maxRow: 8, minCol: 1, maxCol: 3 }, hasHeader: true };
    const engine = opened([]);
    engine.setCellInput(0, 0, 0, 'Region');
    engine.setCellInput(0, 8, 0, 'West');
    engine.pasteBlock(
      0,
      5,
      1,
      'Region\tProduct\tAmount\nWest\tApple\t10\nWest\tPear\t20\nEast\tApple\t30'
    );

    engine.pivots.insert('Pivot', definition({ source: at, rows: [1], columns: [2], values: [{ col: 3, agg: 'sum' }] }));

    expect(grid(engine, 1, 4, 3)).toEqual(TABLE);
    expect(engine.getSheets()[1].pivot).toEqual({
      ...STORED,
      source: at,
      rows: [1],
      columns: [2],
      values: [{ col: 3, agg: 'sum' }],
    });
  });

  it('writes a label that reads like a formula or a number as a text, and no cell of the sheet is an error', () => {
    const labels = ['=1+1', '+5', '-2', '@SUM(A1)', '.5', '5%', '1.2.3', '#N/A'];
    const marked = labels.map((label) => `'${label}`);
    const engine = opened([
      ['Region', 'Product', 'Amount'],
      ...labels.map((_, index) => [marked[index], marked[(index + 1) % labels.length], index + 1]),
    ]);
    // The source holds these as texts, the way a user types them or a file brings them.
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe('=1+1');

    engine.pivots.insert('Pivot', definition({ source: over('Data', labels.length) }));

    const cells = grid(engine, 1, 10, 10);
    const filled = cells.flat().filter((value) => value !== null);
    expect(filled.every((value) => typeof value === 'string' || typeof value === 'number')).toBe(true);
    // Every label owns a column of the block, so each row sums to the value of its own label.
    const sum = (line: unknown[]): number =>
      line.slice(1).reduce<number>((total, value) => total + (typeof value === 'number' ? value : 0), 0);
    const byLabel = Object.fromEntries(cells.slice(2).map((line) => [line[0], sum(line)]));
    expect(byLabel).toEqual(Object.fromEntries(labels.map((label, index) => [label, index + 1])));
    expect(engine.cellDisplay(1, 2, 0)).toBe(cells[2][0]);

    // A refresh lays them out again, and the undo of it puts the texts back as texts.
    engine.setCellInput(0, 1, 2, '100');
    engine.pivots.refresh(1);
    engine.undo();
    expect(grid(engine, 1, 10, 10)).toEqual(cells);
  });
});
