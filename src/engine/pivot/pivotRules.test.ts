import { describe, expect, it } from 'vitest';
import type { PivotAggregation } from '../../extensions/pivot';
import type { CellBounds, RawCellValue } from '../../types/grid';
import type { PivotDefinition } from '../../types/pivot';
import { MAX_COLUMNS, MAX_ROWS, MAX_SHEETS } from '../limits';
import {
  PivotRefusalError,
  fieldNamesOf,
  pivotRefusal,
  sizeRefusal,
  sourceSizeRefusal,
  targetRefusal,
  workbookFullRefusal,
} from './pivotRules';

const WHOLE = { minRow: 0, maxRow: 2, minCol: 0, maxCol: 1 };

function definition(extra: Partial<PivotDefinition> = {}): PivotDefinition {
  return {
    version: 1,
    source: { sheetName: 'Data', bounds: WHOLE, hasHeader: false },
    rows: [0],
    columns: [],
    values: [{ col: 1, agg: 'sum' }],
    totals: { rows: false, columns: false },
    ...extra,
  };
}

const TWO_CELLS: RawCellValue[][] = [['West', 10]];

// Region, Product, Amount
const WITH_HEADER: RawCellValue[][] = [
  ['Region', 'Product', 'Amount'],
  ['West', 'Apple', 10],
  ['East', 'Pear', 20],
];
const HEADER = { minRow: 0, maxRow: 2, minCol: 0, maxCol: 2 };
const headerDefinition = (extra: Partial<PivotDefinition> = {}): PivotDefinition =>
  definition({
    source: { sheetName: 'Data', bounds: HEADER, hasHeader: true },
    rows: [0],
    columns: [1],
    values: [{ col: 2, agg: 'sum' as PivotAggregation }],
    fieldNames: ['Region', 'Product', 'Amount'],
    ...extra,
  });

describe('the refusals of a pivot', () => {
  it('lets a source pass that holds a label and a value', () => {
    expect(pivotRefusal(TWO_CELLS, definition())).toBeNull();
    expect(pivotRefusal(WITH_HEADER, headerDefinition())).toBeNull();
  });

  it('refuses a source sheet that no longer exists', () => {
    expect(pivotRefusal(null, definition())).toEqual({
      code: 'source-missing',
      message: 'The source sheet "Data" no longer exists.',
    });
  });

  it('refuses a source that holds nothing at all', () => {
    for (const cells of [[], [[null]], [[null, null]]]) {
      expect(pivotRefusal(cells, definition())).toEqual({
        code: 'empty-source',
        message: 'The source is empty.',
      });
    }
    // With the header switch on, a source that holds nothing is empty before its header is unnamed.
    expect(pivotRefusal([[]], headerDefinition())?.message).toBe('The source is empty.');
  });

  it('refuses a source that holds fewer than two cells', () => {
    for (const cells of [[['West', null]], [['West'], [null]]]) {
      expect(pivotRefusal(cells, definition())).toEqual({
        code: 'empty-source',
        message: 'The source holds fewer than two cells.',
      });
    }
  });

  it('refuses a source that names no field in its first row while the header switch is on', () => {
    const cells: RawCellValue[][] = [
      [null, null],
      ['West', 10],
    ];

    expect(pivotRefusal(cells, definition({ source: { ...definition().source, hasHeader: true } }))).toEqual({
      code: 'header-unnamed',
      message:
        'The first row of the source names no field. Turn the header switch off, or name the fields in the first row.',
    });
  });

  it('refuses a source with a header row and nothing below it', () => {
    // One name alone is a single cell; a named header needs data under it.
    expect(pivotRefusal([['Region', null]], headerDefinition())).toEqual({
      code: 'empty-source',
      message: 'The source holds fewer than two cells.',
    });
    expect(pivotRefusal([['Region', 'Product', 'Amount']], headerDefinition())).toEqual({
      code: 'empty-source',
      message: 'The source holds no data below its header row.',
    });
    expect(
      pivotRefusal(
        [['Region', 'Product', 'Amount'], [null, null, null]],
        headerDefinition({ source: { ...headerDefinition().source, bounds: { ...HEADER, maxRow: 1 } } })
      )
    ).toEqual({
      code: 'empty-source',
      message: 'The source holds no data below its header row.',
    });
  });

  it('refuses a pivot without a row field and without a column field', () => {
    expect(pivotRefusal(TWO_CELLS, definition({ rows: [] }))).toEqual({
      code: 'no-fields',
      message: 'Choose at least one row field or column field.',
    });
    expect(pivotRefusal(TWO_CELLS, definition({ rows: [], columns: [1] }))).toBeNull();
  });

  it('refuses a pivot without a value field', () => {
    expect(pivotRefusal(TWO_CELLS, definition({ values: [] }))).toEqual({
      code: 'no-value',
      message: 'Choose at least one value field.',
    });
  });

  it('refuses two column fields', () => {
    const cells: RawCellValue[][] = [['a', 'b', 1]];
    const wide = { minRow: 0, maxRow: 0, minCol: 0, maxCol: 2 };
    const two = definition({
      source: { sheetName: 'Data', bounds: wide, hasHeader: false },
      columns: [0, 1],
      values: [{ col: 2, agg: 'sum' }],
    });

    expect(pivotRefusal(cells, two)).toEqual({
      code: 'two-columns',
      message: 'Two column fields are not supported yet.',
    });
  });

  it('refuses a field that lies outside the source, counted in the columns of the sheet', () => {
    const inside = { minRow: 0, maxRow: 2, minCol: 3, maxCol: 5 };
    const source = { sheetName: 'Data', bounds: inside, hasHeader: false };
    const sum = (col: number): PivotDefinition =>
      definition({ source, rows: [4], values: [{ col, agg: 'sum' }] });

    // The source occupies D to F; column C lies left of it and G right of it.
    expect(pivotRefusal(TWO_CELLS, sum(6))).toEqual({
      code: 'field-outside',
      message: 'Column G is not inside the source.',
    });
    expect(pivotRefusal(TWO_CELLS, definition({ source, rows: [2] }))).toEqual({
      code: 'field-outside',
      message: 'Column C is not inside the source.',
    });
    expect(pivotRefusal(TWO_CELLS, sum(5))).toBeNull();
  });

  it('refuses a source whose header no longer matches the definition', () => {
    const renamed: RawCellValue[][] = [
      ['Region', 'Total', 'Amount'],
      ['West', 'Apple', 10],
      ['East', 'Pear', 20],
    ];

    expect(pivotRefusal(renamed, headerDefinition())).toEqual({
      code: 'header-changed',
      message:
        'The header of the source no longer matches the pivot: column B reads "Total" instead of "Product".',
    });
    expect(pivotRefusal([['Area', 'Product', 'Amount'], ...renamed.slice(1)], headerDefinition())).toEqual({
      code: 'header-changed',
      message:
        'The header of the source no longer matches the pivot: column A reads "Area" instead of "Region".',
    });
    // The names the source gives now are the ones the definition keeps.
    expect(pivotRefusal(renamed, headerDefinition({ fieldNames: ['Region', 'Total', 'Amount'] }))).toBeNull();
    // Without a header row there is no signature to compare.
    expect(pivotRefusal(TWO_CELLS, definition({ fieldNames: ['Region', 'Amount'] }))).toBeNull();
  });

  it('refuses a result beyond the rows, the columns or the cells a sheet can hold', () => {
    expect(sizeRefusal(MAX_ROWS, 1)).toBeNull();
    expect(sizeRefusal(MAX_ROWS + 1, 1)).toEqual({
      code: 'too-large',
      message: 'The pivot has 10001 rows, which is more than the 10000 rows supported per sheet.',
    });
    expect(sizeRefusal(1, MAX_COLUMNS)).toBeNull();
    expect(sizeRefusal(1, MAX_COLUMNS + 1)).toEqual({
      code: 'too-large',
      message: 'The pivot has 257 columns, which is more than the 256 columns supported per sheet.',
    });
    expect(sizeRefusal(400, 250)).toBeNull();
    expect(sizeRefusal(401, 250)).toEqual({
      code: 'too-large',
      message: 'The pivot has 100250 cells, which is more than the 100000 cells supported per sheet.',
    });
  });

  it('refuses a source box beyond what a sheet can hold, decided on the box alone', () => {
    const box = (bounds: CellBounds): PivotDefinition =>
      definition({ source: { sheetName: 'Data', bounds, hasHeader: true } });
    const edge = { minRow: 0, maxRow: MAX_ROWS - 1, minCol: 0, maxCol: MAX_COLUMNS - 1 };

    expect(sourceSizeRefusal(box(edge))).toEqual({
      code: 'too-large',
      message: 'The source of the pivot has 2560000 cells, which is more than the 100000 cells supported per sheet.',
    });
    expect(sourceSizeRefusal(box({ ...edge, maxRow: MAX_ROWS }))?.message).toBe(
      'The source of the pivot has 10001 rows, which is more than the 10000 rows supported per sheet.'
    );
    // The most a sheet may hold passes, wherever on the sheet the box stands, and a small one too.
    const most = { minRow: 7, maxRow: 7 + 399, minCol: 2, maxCol: 2 + 249 };
    expect(sourceSizeRefusal(box(most))).toBeNull();
    expect(sourceSizeRefusal(definition())).toBeNull();
  });

  it('refuses a target name that is taken, or that a sheet cannot have', () => {
    expect(targetRefusal('Pivot', ['Data', 'Pivot'])).toEqual({
      code: 'target-taken',
      message: 'A sheet named "Pivot" already exists. Choose another name for the pivot.',
    });
    expect(targetRefusal('  data ', ['Data', 'Pivot'])?.code).toBe('target-taken');
    expect(targetRefusal('Pivot', ['Data'])).toBeNull();
    expect(targetRefusal(' Pivot 2 ', ['Data'])).toBeNull();

    expect(targetRefusal('', ['Data'])).toEqual({
      code: 'target-name',
      message: '"" is not a name a sheet can have.',
    });
    expect(targetRefusal('a/b', ['Data'])?.code).toBe('target-name');
  });

  it('refuses a pivot of its own sheet while the workbook holds as many sheets as it can', () => {
    expect(workbookFullRefusal()).toEqual({
      code: 'workbook-full',
      message: `The workbook already has ${MAX_SHEETS} sheets, which is the most it can hold. Take a sheet away first.`,
    });
  });

  it('names the first reason and only that', () => {
    const nothing = definition({ rows: [], columns: [0, 1], values: [] });
    expect(pivotRefusal(null, nothing)?.code).toBe('source-missing');
    expect(pivotRefusal([], nothing)?.code).toBe('empty-source');
    expect(pivotRefusal([], definition())?.message).toBe('The source is empty.');
    expect(pivotRefusal(TWO_CELLS, nothing)?.code).toBe('no-value');
    expect(pivotRefusal(TWO_CELLS, definition({ rows: [] }))?.code).toBe('no-fields');
    expect(pivotRefusal(TWO_CELLS, definition({ columns: [0, 1] }))?.code).toBe('two-columns');
    // A missing field comes before a field that lies outside, and both before a changed header.
    const moved = headerDefinition({ rows: [7], fieldNames: ['Area', 'Product', 'Amount'] });
    expect(pivotRefusal(WITH_HEADER, moved)?.code).toBe('field-outside');
  });

  it('keeps the names the header gives the fields, in the order the pivot reads them', () => {
    const unnamed: RawCellValue[][] = [
      [null, 'Product', null],
      ['West', 'Apple', 10],
    ];

    expect(fieldNamesOf(WITH_HEADER, headerDefinition())).toEqual(['Region', 'Product', 'Amount']);
    // A header cell that holds nothing leaves the field the letter of its column.
    expect(fieldNamesOf(unnamed, headerDefinition())).toEqual(['A', 'Product', 'C']);
    expect(fieldNamesOf(TWO_CELLS, definition())).toBeUndefined();
    // Two value fields of one column are named twice.
    const twice = headerDefinition({ values: [{ col: 2, agg: 'sum' }, { col: 2, agg: 'count' }] });
    expect(fieldNamesOf(WITH_HEADER, twice)).toEqual(['Region', 'Product', 'Amount', 'Amount']);
  });

  it('hands a refusal over as an error that keeps the code', () => {
    const refusal = pivotRefusal(null, definition());
    if (!refusal) throw new Error('the source is missing, so there is a refusal');

    const error = new PivotRefusalError(refusal);
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('PivotRefusalError');
    expect(error.message).toBe('The source sheet "Data" no longer exists.');
    expect(error.refusal.code).toBe('source-missing');
  });
});
