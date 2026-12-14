import { afterEach, describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import type { PivotAggregation } from '../../extensions/pivot';
import type { PivotDefinition, PivotTexts } from '../../types/pivot';

// The words of a pivot sheet that no cell of the source spells. The engine's own are English;
// an interface hands over its own, on making the sheet and on building it again.

const DATA = [
  ['Region', 'Product', 'Amount'],
  ['West', 'Apple', 10],
  ['West', 'Pear', 20],
  // A row without a region: its group is named by the word for "empty".
  [null, 'Pear', 5],
  ['East', 'Apple', 30],
];

const DEFINITION: PivotDefinition = {
  version: 1,
  source: { sheetName: 'Data', bounds: { minRow: 0, maxRow: 4, minCol: 0, maxCol: 2 }, hasHeader: true },
  rows: [0],
  columns: [1],
  values: [{ col: 2, agg: 'sum' }],
  totals: { rows: true, columns: true },
};

const GERMAN: PivotTexts = {
  aggregateOf: (aggregation, field) =>
    `${({ sum: 'Summe', count: 'Anzahl', average: 'Mittelwert', min: 'Minimum', max: 'Maximum' } as Record<PivotAggregation, string>)[aggregation]} von ${field}`,
  empty: '(leer)',
  total: 'Gesamt',
};

/** The table with its words in English: the heading of the value, the group without a label, the totals. */
const ENGLISH = [
  ['Region', 'Sum of Amount', null, null],
  [null, 'Apple', 'Pear', 'Total'],
  ['East', 30, 0, 30],
  ['West', 10, 20, 30],
  ['(empty)', 0, 5, 5],
  ['Total', 40, 25, 65],
];
/** The same table, in the words handed over. */
const GERMAN_TABLE = [
  ['Region', 'Summe von Amount', null, null],
  [null, 'Apple', 'Pear', 'Gesamt'],
  ['East', 30, 0, 30],
  ['West', 10, 20, 30],
  ['(leer)', 0, 5, 5],
  ['Gesamt', 40, 25, 65],
];

const engines: WorkbookEngine[] = [];

/** A workbook whose first sheet holds the data, and the pivot over it on its second sheet. */
function withPivot(texts?: PivotTexts): WorkbookEngine {
  const engine = new WorkbookEngine();
  engines.push(engine);
  engine.loadSheets([{ name: 'Data', data: DATA }]);
  engine.pivots.insert('Pivot', DEFINITION, texts);
  return engine;
}

/** What the cells of the sheet of the pivot hold, as the grid reads the value of them. */
function table(engine: WorkbookEngine): unknown[][] {
  return Array.from({ length: 6 }, (_, row) =>
    Array.from({ length: 4 }, (_, col) => engine.getEvaluatedValue(1, row, col))
  );
}

afterEach(() => {
  engines.splice(0).forEach((engine) => engine.destroy());
});

describe('the words of a pivot sheet', () => {
  it('are the ones handed over, on making the sheet', () => {
    expect(table(withPivot(GERMAN))).toEqual(GERMAN_TABLE);
  });

  it('are the engine\'s English where none are handed over, on making the sheet and on building it again', () => {
    expect(table(withPivot())).toEqual(ENGLISH);

    // A sheet made in the words of one language is rebuilt in the words the rebuild hands over.
    const engine = withPivot(GERMAN);
    engine.pivots.refresh(1);
    expect(table(engine)).toEqual(ENGLISH);
    engine.pivots.refresh(1, GERMAN);
    expect(table(engine)).toEqual(GERMAN_TABLE);
  });
});
