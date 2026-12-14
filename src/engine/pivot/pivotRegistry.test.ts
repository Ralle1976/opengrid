import { afterEach, describe, expect, it } from 'vitest';
import type { PivotEngine } from '../../extensions/pivot';
import { extensionRegistry } from '../../extensions/registry';
import type { RawCellValue } from '../../types/grid';
import type { PivotDefinition } from '../../types/pivot';
import { WorkbookEngine } from '../workbookEngine';

// Region, Product, Amount
const DATA: RawCellValue[][] = [
  ['Region', 'Product', 'Amount'],
  ['West', 'Apple', 10],
  ['West', 'Pear', 20],
  ['East', 'Apple', 30],
];
const BOUNDS = { minRow: 0, maxRow: 3, minCol: 0, maxCol: 2 };

/** A pivot over the whole data sheet that sums the amount per region. */
function definition(extra: Partial<PivotDefinition> = {}): PivotDefinition {
  return {
    version: 1,
    source: { sheetName: 'Data', bounds: BOUNDS, hasHeader: true },
    rows: [0],
    columns: [],
    values: [{ col: 2, agg: 'sum' }],
    totals: { rows: false, columns: false },
    ...extra,
  };
}

const engines: WorkbookEngine[] = [];

/** A workbook with one sheet that holds the data, destroyed when the test is over. */
function opened(data: RawCellValue[][] = DATA): WorkbookEngine {
  const engine = new WorkbookEngine();
  engines.push(engine);
  engine.loadSheets([{ name: 'Data', data }]);
  return engine;
}

/** What the cells of a sheet hold, as the grid reads the value of them. */
function grid(engine: WorkbookEngine, sheetIndex: number, rows: number, cols: number): unknown[][] {
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => engine.getEvaluatedValue(sheetIndex, row, col))
  );
}

/** How many steps of the history a workbook holds, once they are all taken and put back. */
function steps(engine: WorkbookEngine): number {
  let count = 0;
  while (engine.canUndo()) {
    engine.undo();
    count += 1;
  }
  for (let step = 0; step < count; step++) engine.redo();
  return count;
}

afterEach(() => {
  engines.splice(0).forEach((engine) => engine.destroy());
  extensionRegistry.pivotEngine = null;
});

describe('the registry seam of the pivot', () => {
  it('holds the engine after the first use, reading the workbook that asked for it', () => {
    // Nothing is registered until a pivot is made: a workbook that holds none loads nothing of it.
    expect(extensionRegistry.pivotEngine).toBeNull();
    const engine = opened();
    const config = { rows: [0], columns: [], values: [{ col: 2, agg: 'sum' as const }], hasHeader: true };

    engine.pivots.insert('Pivot', definition());

    const registered = extensionRegistry.pivotEngine;
    expect(registered).not.toBeNull();
    expect(registered!.build('Data', BOUNDS, config)).toEqual({
      rowLabels: [['East'], ['West']],
      columnLabels: [[]],
      blocks: [{ header: 'Sum of Amount', cells: [[30], [30]] }],
      cells: [
        { rowLabels: ['East'], columnLabels: [], value: 30 },
        { rowLabels: ['West'], columnLabels: [], value: 30 },
      ],
    });
    // A build writes nothing: the creation is still the only step of the history.
    expect(steps(engine)).toBe(1);

    // The workbook that asks next hands over its own reader.
    const other = opened([
      ['Region', 'Product', 'Amount'],
      ['North', 'Pear', 7],
    ]);
    other.pivots.insert('Pivot', definition({ source: { ...definition().source, bounds: { ...BOUNDS, maxRow: 1 } } }));
    expect(extensionRegistry.pivotEngine!.build('Data', BOUNDS, config).blocks[0].cells).toEqual([[7]]);
    engine.setCellInput(0, 1, 2, '70');
    engine.pivots.refresh(1);
    expect(extensionRegistry.pivotEngine!.build('Data', BOUNDS, config).blocks[0].cells).toEqual([[30], [90]]);

    // An engine an extension put here is used as it is and is not asked for a reader.
    const byHand: PivotEngine = {
      build: (sheet) => ({
        rowLabels: [['by hand']],
        columnLabels: [],
        blocks: [{ header: `${sheet}, by hand`, cells: [[4]] }],
        cells: [{ rowLabels: ['by hand'], columnLabels: [], value: 4 }],
      }),
    };
    extensionRegistry.pivotEngine = byHand;
    const third = opened();
    third.pivots.insert('Pivot', definition());
    // With no column field the table has no row of column labels.
    expect(grid(third, 1, 2, 2)).toEqual([
      ['Region', 'Data, by hand'],
      ['by hand', 4],
    ]);
  });
});
