// The refusals of a pivot: what the engine refuses before anything is written, with
// the sheets and the history as witnesses that nothing changed.

import { describe, expect, it, vi } from 'vitest';
import type { HyperFormula } from 'hyperformula';
import type { RawCellValue } from '../../types/grid';
import type { PivotDefinition, PivotRefusalCode } from '../../types/pivot';
import { MAX_ROWS } from '../limits';
import { WorkbookEngine } from '../workbookEngine';
import { DATA, engines, definition, grid, opened, products, over, refusalOf, steps } from './pivotSheetFixture';

describe('the refusals of a pivot', () => {
  const refused: [string, RawCellValue[][], PivotDefinition, PivotRefusalCode][] = [
    ['an empty source', [[null]], definition(), 'empty-source'],
    [
      'a first row that names nothing while the header switch is on',
      [
        [null, null, null],
        ['West', 'Apple', 10],
      ],
      definition(),
      'header-unnamed',
    ],
    [
      'a pivot without a row field and without a column field',
      DATA,
      definition({ rows: [], columns: [] }),
      'no-fields',
    ],
    ['a pivot without a value field', DATA, definition({ values: [] }), 'no-value'],
    ['two column fields', DATA, definition({ rows: [], columns: [0, 1] }), 'two-columns'],
    [
      'a result beyond the columns of a sheet',
      products(300, (row) => `Product ${row}`),
      definition({ source: over('Data', 300) }),
      'too-large',
    ],
    [
      'a source sheet that no longer exists',
      DATA,
      definition({ source: over('Gone', 3) }),
      'source-missing',
    ],
    [
      'a source whose header no longer matches the definition',
      DATA,
      definition({ fieldNames: ['Region', 'Total', 'Amount'] }),
      'header-changed',
    ],
  ];

  // The form asks for the reason before it writes; the operation that is called all the same throws it.
  it.each(refused)('refuses %s before anything is written', (_, data, def, code) => {
    const engine = opened(data);
    const before = engine.getSheets();
    const cells = engine.extractSheetMatrix(0);

    const refusal = engine.pivots.refusal('Pivot', def);

    expect(refusal?.code).toBe(code);
    // A sentence, in the words of the engine, which the interface shows as it is.
    expect(refusal?.message).toMatch(/^[A-Z].*\.$/);
    expect(refusalOf(() => engine.pivots.insert('Pivot', def))).toEqual(refusal);
    expect(engine.getSheets()).toEqual(before);
    expect(engine.extractSheetMatrix(0)).toEqual(cells);
    expect(engine.canUndo()).toBe(false);
  });

  it('refuses a target whose name is taken or that a sheet cannot have', () => {
    const engine = opened();

    const taken = engine.pivots.refusal('Data', definition());
    expect(taken).toEqual({
      code: 'target-taken',
      message: 'A sheet named "Data" already exists. Choose another name for the pivot.',
    });
    expect(refusalOf(() => engine.pivots.insert('Data', definition()))).toEqual(taken);
    expect(refusalOf(() => engine.pivots.insert('a/b', definition())).code).toBe('target-name');
    expect(refusalOf(() => engine.pivots.insert('', definition())).code).toBe('target-name');
    expect(engine.getSheets().map((sheet) => sheet.name)).toEqual(['Data']);
    expect(engine.canUndo()).toBe(false);

    // The spaces around a name are not part of it.
    engine.pivots.insert(' Pivot 2 ', definition());
    expect(engine.getSheets().map((sheet) => sheet.name)).toEqual(['Data', 'Pivot 2']);
  });

  it('refuses a pivot of its own sheet while the workbook holds as many sheets as it can', () => {
    const engine = new WorkbookEngine();
    engines.push(engine);
    engine.loadSheets(
      Array.from({ length: 100 }, (_, index) => ({ name: `Sheet ${index + 1}`, data: DATA }))
    );

    const full = engine.pivots.refusal('Pivot', definition({ source: over('Sheet 1', 3) }));
    expect(full).toEqual({
      code: 'workbook-full',
      message: 'The workbook already has 100 sheets, which is the most it can hold. Take a sheet away first.',
    });
    expect(refusalOf(() => engine.pivots.insert('Pivot', definition({ source: over('Sheet 1', 3) })))).toEqual(full);
    expect(engine.getSheets()).toHaveLength(100);
    expect(engine.canUndo()).toBe(false);
  });

  it('refuses a refresh whose source is gone, whose header changed or whose result outgrew a sheet', () => {
    const expectKept = (engine: WorkbookEngine, sheetIndex: number, code: PivotRefusalCode): void => {
      const sheets = engine.getSheets();
      const target = grid(engine, sheetIndex, 6, 5);
      const source = engine.extractSheetMatrix(0);
      const count = steps(engine);

      expect(refusalOf(() => engine.pivots.refresh(sheetIndex)).code).toBe(code);

      expect(engine.getSheets()).toEqual(sheets);
      expect(grid(engine, sheetIndex, 6, 5)).toEqual(target);
      expect(engine.extractSheetMatrix(0)).toEqual(source);
      expect(steps(engine)).toBe(count);
    };

    const gone = opened();
    gone.pivots.insert('Pivot', definition());
    gone.deleteSheet(0);
    expectKept(gone, 0, 'source-missing');

    const renamed = opened();
    renamed.pivots.insert('Pivot', definition());
    renamed.setCellInput(0, 0, 1, 'Total');
    expectKept(renamed, 1, 'header-changed');
    expect(refusalOf(() => renamed.pivots.refresh(1)).message).toBe(
      'The header of the source no longer matches the pivot: column B reads "Total" instead of "Product".'
    );

    // 255 products beside the row field fill a sheet to its last column; one more refuses.
    const grown = opened(products(300, (row) => (row < 255 ? `P${row}` : 'P0')));
    grown.pivots.insert('Pivot', definition({ source: over('Data', 300) }));
    expect(grown.contentSize(1)).toEqual({ rows: 3, cols: 256 });
    grown.setCells(0, [{ row: 256, col: 1, raw: 'Q' }]);
    expectKept(grown, 1, 'too-large');
    expect(refusalOf(() => grown.pivots.refresh(1)).message).toBe(
      'The pivot has 257 columns, which is more than the 256 columns supported per sheet.'
    );
  });

  it('refuses to refresh a sheet that is not the target of a pivot, and says so', () => {
    const engine = opened();

    expect(() => engine.pivots.refresh(0)).toThrow('Sheet 1 is not the target of a pivot.');
    expect(() => engine.pivots.refresh(7)).toThrow('Sheet 8 is not the target of a pivot.');
    expect(engine.canUndo()).toBe(false);
  });

  it('refuses a source box beyond what a sheet can hold before it reads a cell', () => {
    const engine = opened();
    const reads = vi.spyOn((engine as unknown as { hf: HyperFormula }).hf, 'getCellValue');
    // A definition that did not come from the grid: the dialog could not name a box of that size.
    const beyond = definition({ source: over('Data', MAX_ROWS + 5) });
    const expected = {
      code: 'too-large',
      message: 'The source of the pivot has 10006 rows, which is more than the 10000 rows supported per sheet.',
    };

    expect(engine.pivots.refusal('Pivot', beyond)).toEqual(expected);
    expect(refusalOf(() => engine.pivots.insert('Pivot', beyond))).toEqual(expected);
    expect(reads).not.toHaveBeenCalled();
    expect(engine.getSheets().map((sheet) => sheet.name)).toEqual(['Data']);
    expect(engine.canUndo()).toBe(false);
  });
});
