import { describe, expect, it } from 'vitest';
import type { PivotAggregation, PivotTable } from '../../extensions/pivot';
import type { PivotDefinition, PivotTotals } from '../../types/pivot';
import type { RawCellValue } from '../../types/grid';
import { MAX_COLUMNS, MAX_ROWS } from '../limits';
import { buildPivot } from './buildPivot';
import { layoutPivot } from './pivotLayout';

const WHOLE = { minRow: 0, maxRow: 3, minCol: 0, maxCol: 2 };

/** A definition over the whole source, with the names its header row gives the fields. */
function definition(
  rows: number[],
  columns: number[],
  values: { col: number; agg: PivotAggregation }[],
  totals: PivotTotals = { rows: false, columns: false },
  names = ['Region', 'Product', 'Amount']
): PivotDefinition {
  return {
    version: 1,
    source: { sheetName: 'Data', bounds: WHOLE, hasHeader: true },
    rows,
    columns,
    values,
    totals,
    fieldNames: names,
  };
}

// Region, Product, Amount. The labels stand in the order of the sort: East before West.
const SOURCE: RawCellValue[][] = [
  ['Region', 'Product', 'Amount'],
  ['West', 'Apple', 10],
  ['West', 'Pear', 20],
  ['East', 'Apple', 30],
];

const SUM = { col: 2, agg: 'sum' as const };

/** The layout of a pivot over the source with the given fields. */
function layout(def: PivotDefinition, source: RawCellValue[][] = SOURCE) {
  return layoutPivot(buildPivot(source, def), def);
}

/** A table of the given size with one block, for the limits. */
function tableOf(height: number, width: number): PivotTable {
  return {
    rowLabels: Array.from({ length: height }, (_, row) => [`row ${row}`]),
    columnLabels: Array.from({ length: width }, (_, col) => [`column ${col}`]),
    blocks: [
      {
        header: 'Sum of Amount',
        cells: Array.from({ length: height }, () => Array<number>(width).fill(1)),
      },
    ],
    cells: [],
  };
}

describe('layoutPivot', () => {
  it('names the row fields in the header row and heads every block of values by its field', () => {
    const { rows, cols, cells, styles, refusal } = layout(definition([0], [1], [SUM]));

    expect(refusal).toBeNull();
    expect([rows, cols]).toEqual([4, 3]);
    // A label is a text; the mark in front of it keeps it one whatever it reads like.
    expect(cells).toEqual([
      ["'Region", "'Sum of Amount", null],
      [null, "'Apple", "'Pear"],
      ["'East", 30, 0],
      ["'West", 10, 20],
    ]);
    expect(Object.keys(styles).sort()).toEqual(['0:0', '0:1', '1:1', '1:2']);
  });

  it('lays a block per value field side by side, each headed by the aggregation and the field', () => {
    const { rows, cols, cells } = layout(
      definition([0], [1], [SUM, { col: 2, agg: 'count' }, { col: 2, agg: 'average' }])
    );

    expect([rows, cols]).toEqual([4, 7]);
    expect(cells).toEqual([
      ["'Region", "'Sum of Amount", null, "'Count of Amount", null, "'Average of Amount", null],
      [null, "'Apple", "'Pear", "'Apple", "'Pear", "'Apple", "'Pear"],
      ["'East", 30, 0, 1, 0, 30, null],
      ["'West", 10, 20, 1, 1, 10, 20],
    ]);
  });

  it('puts the totals row, the totals column and the grand total where they were switched on', () => {
    const both = layout(definition([0], [1], [SUM], { rows: true, columns: true }));
    expect([both.rows, both.cols]).toEqual([5, 4]);
    expect(both.cells).toEqual([
      ["'Region", "'Sum of Amount", null, null],
      [null, "'Apple", "'Pear", "'Total"],
      ["'East", 30, 0, 30],
      ["'West", 10, 20, 30],
      ["'Total", 40, 20, 60],
    ]);
    // Bold: the header row, the labels of the columns and everything of the totals.
    expect(Object.keys(both.styles).sort()).toEqual([
      '0:0', '0:1', '1:1', '1:2', '1:3', '2:3', '3:3', '4:0', '4:1', '4:2', '4:3',
    ]);

    const row = layout(definition([0], [1], [SUM], { rows: true, columns: false }));
    expect([row.rows, row.cols]).toEqual([5, 3]);
    expect(row.cells[4]).toEqual(["'Total", 40, 20]);

    const column = layout(definition([0], [1], [SUM], { rows: false, columns: true }));
    expect([column.rows, column.cols]).toEqual([4, 4]);
    expect(column.cells[1]).toEqual([null, "'Apple", "'Pear", "'Total"]);
    expect(column.cells[3]).toEqual(["'West", 10, 20, 30]);

    // Every block carries its own totals.
    const blocks = layout(
      definition([0], [1], [SUM, { col: 2, agg: 'count' }], { rows: true, columns: true })
    );
    expect([blocks.rows, blocks.cols]).toEqual([5, 7]);
    expect(blocks.cells[4]).toEqual(["'Total", 40, 20, 60, 2, 1, 3]);
  });

  it('runs one row per tuple of row labels, nested in the order of the row fields', () => {
    const { rows, cells } = layout(
      definition([0, 1], [], [SUM], undefined, ['Region', 'Product', 'Amount'])
    );

    expect(rows).toBe(4);
    // Every row carries all of its labels, so the table can be sorted and filtered.
    expect(cells).toEqual([
      ["'Region", "'Product", "'Sum of Amount"],
      ["'East", "'Apple", 30],
      ["'West", "'Apple", 10],
      ["'West", "'Pear", 20],
    ]);
  });

  it('names a field after its column while the definition keeps no name for it', () => {
    const def = definition([1], [], [SUM]);
    delete def.fieldNames;
    def.source.hasHeader = false;

    const { cells } = layout(def, [
      ['Region', 'Product', 'Amount'],
      ['West', 'Apple', 10],
    ]);

    // Without a header row the first line is data: Product holds a text and sums to 0.
    expect(cells).toEqual([
      ["'B", "'Sum of C"],
      ["'Apple", 10],
      ["'Product", 0],
    ]);
  });

  it('leaves a number a number and an empty average empty', () => {
    const { cells } = layout(definition([0], [1], [{ col: 2, agg: 'average' }]));

    // East/Pear was never reached and stays empty; West/Pear holds 20.
    expect(cells[2]).toEqual(["'East", 30, null]);
    expect(cells[3]).toEqual(["'West", 10, 20]);
    expect(cells[2][1]).toBe(30);
  });

  it('writes a label that reads like a formula or a number as a text, in the body as in the header', () => {
    const labels = ['=1+1', '+5', '-2', '@SUM(A1)', '.5', '5%', '1.2.3', '#N/A'];
    const source: RawCellValue[][] = [
      ['=SUM(A1)', '+5', 'n'],
      ...labels.map((label, index) => [label, (index + 1) * 10, index + 1]),
    ];

    const { cells } = layout(
      definition([0], [1], [{ col: 2, agg: 'sum' }], undefined, ['=SUM(A1)', '+5', 'n']),
      source
    );

    expect(cells).toHaveLength(10);
    expect(cells[0].slice(0, 2)).toEqual(["'=SUM(A1)", "'Sum of n"]);
    expect(cells[0].slice(2)).toEqual(Array(7).fill(null));
    expect(cells[1]).toEqual([null, ...labels.map((_, index) => `'${(index + 1) * 10}`)]);

    // Each label owns one column of the block, so the row sums to the value of its own.
    const sum = (values: (number | null)[]): number =>
      values.reduce<number>((total, value) => total + (value ?? 0), 0);
    const byLabel = Object.fromEntries(cells.slice(2).map((line) => [line[0], sum(line.slice(1) as (number | null)[])]));
    expect(byLabel).toEqual({
      "'=1+1": 1,
      "'+5": 2,
      "'-2": 3,
      "'@SUM(A1)": 4,
      "'.5": 5,
      "'5%": 6,
      "'1.2.3": 7,
      "'#N/A": 8,
    });
  });

  it('refuses a table beyond the rows, the columns or the cells a sheet can hold, before there are cells', () => {
    const def = definition([0], [], [SUM]);
    const tall = layoutPivot(tableOf(MAX_ROWS, 1), def);
    expect(tall.rows).toBe(MAX_ROWS + 1);
    expect(tall.refusal).toEqual({
      code: 'too-large',
      message: 'The pivot has 10001 rows, which is more than the 10000 rows supported per sheet.',
    });
    expect(tall.cells).toEqual([]);
    expect(tall.styles).toEqual({});

    const wide = layoutPivot(tableOf(1, MAX_COLUMNS), def);
    expect(wide.cols).toBe(MAX_COLUMNS + 1);
    expect(wide.refusal?.message).toBe(
      'The pivot has 257 columns, which is more than the 256 columns supported per sheet.'
    );

    const many = layoutPivot(tableOf(400, 250), def);
    expect([many.rows, many.cols]).toEqual([401, 251]);
    expect(many.refusal?.message).toBe(
      'The pivot has 100651 cells, which is more than the 100000 cells supported per sheet.'
    );

    // The edge itself still fits: 10000 rows, 256 columns, 390 rows of 256 columns.
    expect(layoutPivot(tableOf(MAX_ROWS - 1, 1), def).refusal).toBeNull();
    expect(layoutPivot(tableOf(1, MAX_COLUMNS - 1), def).refusal).toBeNull();
    const edge = layoutPivot(tableOf(389, MAX_COLUMNS - 1), def);
    expect([edge.rows, edge.cols]).toEqual([390, 256]);
    expect(edge.refusal).toBeNull();
    expect(edge.cells).toHaveLength(390);

    // A totals column is part of the table and counts.
    const withTotalsTable = tableOf(1, MAX_COLUMNS - 1);
    withTotalsTable.rowTotals = [Array<number>(MAX_COLUMNS - 1).fill(1)];
    const withTotals = layoutPivot(
      withTotalsTable,
      definition([0], [1], [SUM], { rows: false, columns: true })
    );
    expect(withTotals.cols).toBe(MAX_COLUMNS + 1);
    expect(withTotals.refusal?.code).toBe('too-large');
  });

  it('applies valueFormat styles to numeric data cells and totals across all 5 aggregations, never on labels', () => {
    const def: PivotDefinition = {
      ...definition(
        [0],
        [],
        [
          { col: 2, agg: 'sum' },
          { col: 2, agg: 'average' },
          { col: 2, agg: 'count' },
          { col: 2, agg: 'min' },
          { col: 2, agg: 'max' },
        ],
        { rows: true, columns: false }
      ),
      fieldNames: ['Region', 'Amount', 'Amount', 'Amount', 'Amount', 'Amount'],
      valueFormat: 'currencyEur',
    };
    const out = layout(def);
    expect(out.refusal).toBeNull();
    // Header row labels stay bold without currency formatting
    expect(out.styles['0:0']).toEqual({ bold: true });
    expect(out.styles['0:1']).toEqual({ bold: true });
    // Row labels carry no value style
    expect(out.styles['1:0']).toBeUndefined();
    // All 5 aggregation data columns get currencyEur
    for (let c = 1; c <= 5; c++) {
      expect(out.styles[`1:${c}`]).toEqual({ numFmt: 'currency', currencyCode: 'EUR' });
      expect(out.styles[`3:${c}`]).toEqual({ numFmt: 'currency', currencyCode: 'EUR', bold: true });
    }
    expect(out.cells[1]).toEqual(["'East", 30, 30, 1, 30, 30]);
    expect(out.cells[2]).toEqual(["'West", 30, 15, 2, 10, 20]);
    expect(out.cells[3]).toEqual(["'Total", 60, 20, 3, 10, 30]);

    const intOut = layout({ ...def, valueFormat: 'integer' });
    expect(intOut.styles['1:1']).toEqual({ numFmt: 'number', decimals: 0 });
    expect(intOut.styles['3:2']).toEqual({ numFmt: 'number', decimals: 0, bold: true });

    const pctOut = layout({ ...def, valueFormat: 'percent' });
    expect(pctOut.styles['2:1']).toEqual({ numFmt: 'percent' });
  });
});
