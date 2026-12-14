import { describe, expect, it } from 'vitest';
import type { PivotAggregation } from '../../extensions/pivot';
import type { PivotDefinition, PivotTexts } from '../../types/pivot';
import type { RawCellValue } from '../../types/grid';
import { buildPivot } from './buildPivot';
import { keyOf } from './pivotKeys';

const WHOLE = { minRow: 0, maxRow: 5, minCol: 0, maxCol: 3 };

/** A definition with a header row over the whole source below. */
function definition(
  rows: number[],
  columns: number[],
  values: { col: number; agg: PivotAggregation }[],
  extra: Partial<PivotDefinition> = {}
): PivotDefinition {
  return {
    version: 1,
    source: { sheetName: 'Data', bounds: WHOLE, hasHeader: true },
    rows,
    columns,
    values,
    totals: { rows: false, columns: false },
    ...extra,
  };
}

/** The same without a header row, over a source that is not `SOURCE`. */
function plain(
  rows: number[],
  columns: number[],
  values: { col: number; agg: PivotAggregation }[],
  height: number,
  width: number,
  extra: Partial<PivotDefinition> = {}
): PivotDefinition {
  return {
    ...definition(rows, columns, values, extra),
    source: {
      sheetName: 'Data',
      bounds: { minRow: 0, maxRow: height - 1, minCol: 0, maxCol: width - 1 },
      hasHeader: false,
    },
  };
}

/** The source behind a Proxy that notes every cell that is read. */
function counted(matrix: RawCellValue[][]): { matrix: RawCellValue[][]; reads: string[] } {
  const reads: string[] = [];
  return {
    reads,
    matrix: matrix.map((line, row) =>
      new Proxy(line, {
        get(target, key) {
          if (typeof key === 'string' && /^\d+$/.test(key)) reads.push(`${row}:${key}`);
          return Reflect.get(target, key);
        },
      })
    ),
  };
}

// Region, Product, Amount, Qty. West/Apple holds a text where a number should stand.
const SOURCE: RawCellValue[][] = [
  ['Region', 'Product', 'Amount', 'Qty'],
  ['West', 'Apple', 10, 1],
  ['West', 'Pear', 20, 2],
  ['East', 'Apple', 30, 3],
  ['East', 'Apple', 5, 4],
  ['West', 'Apple', 'n/a', null],
];

const FIVE: { col: number; agg: PivotAggregation }[] = [
  { col: 2, agg: 'sum' },
  { col: 2, agg: 'count' },
  { col: 2, agg: 'average' },
  { col: 2, agg: 'min' },
  { col: 2, agg: 'max' },
];

describe('buildPivot', () => {
  it('walks the source once: every cell the pivot names is read exactly once', () => {
    const source = counted(SOURCE);

    buildPivot(source.matrix, definition([0], [1], [{ col: 2, agg: 'sum' }, { col: 3, agg: 'count' }]));

    // Four named columns in five rows of data, and the header where it names a block.
    expect(source.reads).toHaveLength(22);
    expect(new Set(source.reads).size).toBe(22);
    expect(source.reads.filter((at) => at.startsWith('0:'))).toEqual(['0:2', '0:3']);
  });

  it('sums, counts, averages and takes the minimum and the maximum of a group', () => {
    const table = buildPivot(SOURCE, definition([], [], FIVE));

    expect(table.blocks.map((block) => block.cells[0][0])).toEqual([65, 5, 16.25, 5, 30]);
  });

  it('answers 0 for a sum and a count where a group holds no number, and nothing for the rest', () => {
    const table = buildPivot(SOURCE, definition([0], [1], FIVE));

    // The labels stand in the order of the sort, so East comes before West.
    expect(table.rowLabels).toEqual([['East'], ['West']]);
    expect(table.columnLabels).toEqual([['Apple'], ['Pear']]);
    // West/Apple holds 10 and a text: the text counts and adds nothing to the sum.
    // East/Pear was never reached: 0 where a 0 is the answer, null where it would lie.
    const [sum, count, average, min, max] = table.blocks.map((block) => block.cells);
    expect(sum).toEqual([[35, 0], [10, 20]]);
    expect(count).toEqual([[2, 0], [2, 1]]);
    expect(average).toEqual([[17.5, null], [10, 20]]);
    expect(min).toEqual([[5, null], [10, 20]]);
    expect(max).toEqual([[30, null], [10, 20]]);

    // The flat list names every value by the labels that lead to it, block by block.
    expect(table.cells.map((cell) => cell.value)).toEqual([...sum, ...count, ...average, ...min, ...max].flat());
    expect(table.cells[1]).toEqual({ rowLabels: ['East'], columnLabels: ['Pear'], value: 0 });
    expect(table.cells[9]).toEqual({ rowLabels: ['East'], columnLabels: ['Pear'], value: null });
  });

  it('carries the row totals, the column totals and the grand total as the definition asks', () => {
    const fields = [
      { col: 2, agg: 'sum' as const },
      { col: 3, agg: 'sum' as const },
    ];
    const both = buildPivot(
      SOURCE,
      definition([0], [1], fields, { totals: { rows: true, columns: true } })
    );
    expect(both.rowTotals).toEqual([[35, 30], [7, 3]]);
    expect(both.columnTotals).toEqual([[45, 20], [8, 2]]);
    expect(both.grandTotal).toEqual([65, 10]);

    const none = buildPivot(SOURCE, definition([0], [1], fields));
    expect(none.rowTotals).toBeUndefined();
    expect(none.columnTotals).toBeUndefined();
    expect(none.grandTotal).toBeUndefined();

    const totalsRow = buildPivot(
      SOURCE,
      definition([0], [1], fields, { totals: { rows: true, columns: false } })
    );
    expect(totalsRow.rowTotals).toBeUndefined();
    expect(totalsRow.columnTotals).toEqual([[45, 20], [8, 2]]);
    expect(totalsRow.grandTotal).toEqual([65, 10]);

    const totalsColumn = buildPivot(
      SOURCE,
      definition([0], [1], fields, { totals: { rows: false, columns: true } })
    );
    expect(totalsColumn.rowTotals).toEqual([[35, 30], [7, 3]]);
    expect(totalsColumn.columnTotals).toBeUndefined();
    expect(totalsColumn.grandTotal).toEqual([65, 10]);

    // The totals column totals a row over its columns, so it needs a column field;
    // the totals row totals a column over its rows, so it needs a row field.
    const withoutColumns = buildPivot(
      SOURCE,
      definition([0], [], fields, { totals: { rows: true, columns: true } })
    );
    expect(withoutColumns.rowTotals).toBeUndefined();
    expect(withoutColumns.columnTotals).toEqual([[65], [10]]);
    const withoutRows = buildPivot(
      SOURCE,
      definition([], [1], fields, { totals: { rows: true, columns: true } })
    );
    expect(withoutRows.rowTotals).toEqual([[65], [10]]);
    expect(withoutRows.columnTotals).toBeUndefined();
  });

  it('orders the labels the way the sort feature orders a column', () => {
    const labels: RawCellValue[] = ['Cherry', 10, 'Ápple', '', 2, 'apple', 'banana', 1];

    const table = buildPivot(
      labels.map((label) => [label, 1]),
      plain([0], [], [{ col: 1, agg: 'sum' }], labels.length, 2)
    );

    // Numbers before text, the text in the English order without regard to case and
    // with an accented letter at its base letter, a cell that holds nothing last.
    expect(table.rowLabels).toEqual([['1'], ['2'], ['10'], ['apple'], ['Ápple'], ['banana'], ['Cherry'], ['(empty)']]);
  });

  it('nests the tuples in the order of the row fields', () => {
    const matrix: RawCellValue[][] = [
      ['b', 'z', 1],
      ['b', 'y', 2],
      ['a', 'z', 3],
      ['a', 'y', 4],
    ];

    const table = buildPivot(matrix, plain([0, 1], [], [{ col: 2, agg: 'sum' }], 4, 3));

    expect(table.rowLabels).toEqual([['a', 'y'], ['a', 'z'], ['b', 'y'], ['b', 'z']]);
    expect(table.blocks[0].cells).toEqual([[4], [3], [2], [1]]);
  });

  it('never merges two tuples whose labels merely look alike once joined', () => {
    // The characters the key is made of are escaped inside a label, and a cell that
    // holds nothing gets a slot no label can spell.
    expect(keyOf(['a\u0000b'])).not.toBe(keyOf(['a', 'b']));
    expect(keyOf(['a\u0001\u0000b'])).not.toBe(keyOf(['a\u0000b']));
    expect(keyOf(['\u0002'])).not.toBe(keyOf([null]));
    expect(keyOf(['\u0001'])).not.toBe(keyOf(['\u0002']));
    expect(keyOf(['(empty)'])).not.toBe(keyOf([null]));

    const matrix: RawCellValue[][] = [
      ['a', 'b', 1],
      ['a\u0000b', null, 2],
      ['a\u0001\u0000b', null, 3],
      [null, null, 4],
      ['\u0002', null, 5],
    ];

    const table = buildPivot(matrix, plain([0, 1], [], [{ col: 2, agg: 'sum' }], 5, 3));

    const sums = Object.fromEntries(
      table.rowLabels.map((labels, index) => [JSON.stringify(labels), table.blocks[0].cells[index][0]])
    );
    expect(sums).toEqual({
      '["a","b"]': 1,
      '["a\\u0000b","(empty)"]': 2,
      '["a\\u0001\\u0000b","(empty)"]': 3,
      '["(empty)","(empty)"]': 4,
      '["\\u0002","(empty)"]': 5,
    });
  });

  it('names a block after the aggregation and its field, and takes the words from the caller', () => {
    const english = buildPivot(
      SOURCE,
      definition([0], [1], [{ col: 2, agg: 'sum' }, { col: 3, agg: 'count' }])
    );
    expect(english.blocks.map((block) => block.header)).toEqual(['Sum of Amount', 'Count of Qty']);

    const lettered = buildPivot(
      SOURCE,
      definition([0], [1], [{ col: 2, agg: 'sum' }], {
        source: { sheetName: 'Data', bounds: WHOLE, hasHeader: false },
      })
    );
    expect(lettered.blocks[0].header).toBe('Sum of C');
    // Without a header row the first line is data, like every other row.
    expect(lettered.rowLabels).toEqual([['East'], ['Region'], ['West']]);

    const texts: PivotTexts = {
      aggregateOf: (aggregation, field) => `${field}: ${aggregation}`,
      empty: '(leer)',
      total: 'Gesamt',
    };
    const german = buildPivot(SOURCE, definition([0], [1], [{ col: 2, agg: 'sum' }]), texts);
    expect(german.blocks[0].header).toBe('Amount: sum');
  });

  it('reads the columns of the sheet and the first row of the matrix as the header, wherever the source starts', () => {
    // The source stands at B8:E11: the matrix is what lies inside, the columns it
    // names are those of the sheet, and the header row is the first row of the matrix.
    const source = counted([
      ['Region', 'Product', 'Amount'],
      ['West', 'Apple', 10],
      ['West', 'Pear', 20],
      ['East', 'Apple', 30],
    ]);
    const at = { minRow: 7, maxRow: 10, minCol: 1, maxCol: 3 };

    const table = buildPivot(
      source.matrix,
      definition([1], [2], [{ col: 3, agg: 'sum' }], { source: { sheetName: 'Data', bounds: at, hasHeader: true } })
    );

    expect(table.blocks[0].header).toBe('Sum of Amount');
    expect(table.rowLabels).toEqual([['East'], ['West']]);
    expect(table.columnLabels).toEqual([['Apple'], ['Pear']]);
    expect(table.blocks[0].cells).toEqual([[30, 0], [10, 20]]);
    // Three data rows of three named cells, and the header where it names the block.
    expect(source.reads).toHaveLength(10);
    expect(source.reads.filter((at) => at.startsWith('0:'))).toEqual(['0:2']);

    // Without a header row the field is named after its column of the sheet.
    const lettered = buildPivot(
      source.matrix.slice(1),
      definition([1], [2], [{ col: 3, agg: 'sum' }], {
        source: { sheetName: 'Data', bounds: { ...at, minRow: 8 }, hasHeader: false },
      })
    );
    expect(lettered.blocks[0].header).toBe('Sum of D');
    expect(lettered.blocks[0].cells).toEqual([[30, 0], [10, 20]]);
  });

  it('makes no group of a row that holds nothing the pivot reads, and skips a blank value', () => {
    const matrix: RawCellValue[][] = [
      ['West', 'Apple', 10],
      [null, null, null],
      ['West', 'Pear', null],
      ['East', null, 30],
    ];

    const table = buildPivot(matrix, plain([0], [1], [{ col: 2, agg: 'count' }], 4, 3));

    expect(table.rowLabels).toEqual([['East'], ['West']]);
    expect(table.columnLabels).toEqual([['Apple'], ['Pear'], ['(empty)']]);
    expect(table.blocks[0].cells).toEqual([[0, 0, 1], [1, 0, 0]]);
  });

  it('counts a text in a value column and adds no number of it', () => {
    const matrix: RawCellValue[][] = [
      ['West', 'x'],
      ['West', 'y'],
      ['West', 4],
    ];

    const table = buildPivot(
      matrix,
      plain(
        [0],
        [],
        [
          { col: 1, agg: 'sum' },
          { col: 1, agg: 'count' },
          { col: 1, agg: 'average' },
        ],
        3,
        2
      )
    );

    const [sum, count, average] = table.blocks.map((block) => block.cells);
    expect(sum).toEqual([[4]]);
    expect(count).toEqual([[3]]);
    // The average reads the one number of the group, not the texts.
    expect(average).toEqual([[4]]);
  });
});
