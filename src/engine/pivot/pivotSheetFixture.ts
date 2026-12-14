// The fixtures the pivot-sheet tests share: the data of a small source table, the
// definitions the tests build on, and the helpers to open a workbook, read the
// evaluated grid of a sheet, count the steps of the history, and catch a refusal.
// Every engine a test opens is destroyed when the test is over.

import { afterEach } from 'vitest';
import { extensionRegistry } from '../../extensions/registry';
import type { RawCellValue } from '../../types/grid';
import type { PivotDefinition, PivotRefusal } from '../../types/pivot';
import { PivotRefusalError } from './pivotRules';
import { WorkbookEngine } from '../workbookEngine';

// Region, Product, Amount
export const DATA: RawCellValue[][] = [
  ['Region', 'Product', 'Amount'],
  ['West', 'Apple', 10],
  ['West', 'Pear', 20],
  ['East', 'Apple', 30],
];
export const BOUNDS = { minRow: 0, maxRow: 3, minCol: 0, maxCol: 2 };

/** A pivot over the whole data sheet that sums the amount per region and product. */
export function definition(extra: Partial<PivotDefinition> = {}): PivotDefinition {
  return {
    version: 1,
    source: { sheetName: 'Data', bounds: BOUNDS, hasHeader: true },
    rows: [0],
    columns: [1],
    values: [{ col: 2, agg: 'sum' }],
    totals: { rows: false, columns: false },
    ...extra,
  };
}

export const over = (sheetName: string, maxRow: number): PivotDefinition['source'] => ({
  sheetName,
  bounds: { minRow: 0, maxRow, minCol: 0, maxCol: 2 },
  hasHeader: true,
});

/** The table of that pivot on its sheet. The labels stand in the order of the sort. */
export const TABLE = [
  ['Region', 'Sum of Amount', null],
  [null, 'Apple', 'Pear'],
  ['East', 30, 0],
  ['West', 10, 20],
];

export const STORED: PivotDefinition = { ...definition(), fieldNames: ['Region', 'Product', 'Amount'] };

/** Region, Product, Amount with `count` rows of one product each, under one region. */
export function products(count: number, distinct: (row: number) => string): RawCellValue[][] {
  return [
    ['Region', 'Product', 'Amount'],
    ...Array.from({ length: count }, (_, row) => ['West', distinct(row), row + 1]),
  ];
}

export const engines: WorkbookEngine[] = [];

/** A workbook with one sheet that holds the data, destroyed when the test is over. */
export function opened(data: RawCellValue[][] = DATA): WorkbookEngine {
  const engine = new WorkbookEngine();
  engines.push(engine);
  engine.loadSheets([{ name: 'Data', data }]);
  return engine;
}

/** What the cells of a sheet hold, as the grid reads the value of them. */
export function grid(engine: WorkbookEngine, sheetIndex: number, rows: number, cols: number): unknown[][] {
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => engine.getEvaluatedValue(sheetIndex, row, col))
  );
}

/** How many steps of the history a workbook holds, once they are all taken and put back. */
export function steps(engine: WorkbookEngine): number {
  let count = 0;
  while (engine.canUndo()) {
    engine.undo();
    count += 1;
  }
  for (let step = 0; step < count; step++) engine.redo();
  return count;
}

/** The refusal an operation threw, which it must, or the error it threw for another reason. */
export function refusalOf(run: () => unknown): PivotRefusal {
  try {
    run();
  } catch (error) {
    if (error instanceof PivotRefusalError) return error.refusal;
    throw error;
  }
  throw new Error('the pivot was built, so nothing refused it');
}

afterEach(() => {
  engines.splice(0).forEach((engine) => engine.destroy());
  extensionRegistry.pivotEngine = null;
});

