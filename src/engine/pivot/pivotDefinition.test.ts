import { describe, expect, it } from 'vitest';
import type { PivotDefinition } from '../../types/pivot';
import { MAX_COLUMNS, MAX_ROWS } from '../limits';
import { copyPivot, sanitizePivot } from './pivotDefinition';

const BOUNDS = { minRow: 0, maxRow: 3, minCol: 0, maxCol: 2 };

/** A pivot of two value fields of one column, named as a dialog names it by the header row. */
function definition(): PivotDefinition {
  return {
    version: 1,
    source: { sheetName: 'Data', bounds: BOUNDS, hasHeader: true },
    rows: [0],
    columns: [1],
    values: [
      { col: 2, agg: 'sum' },
      { col: 2, agg: 'count' },
    ],
    totals: { rows: true, columns: false },
    fieldNames: ['Region', 'Product', 'Amount', 'Amount'],
  };
}

/** The same definition without its names. */
const { fieldNames: _names, ...BARE } = definition();

/** A definition as a file or a saved copy spells it: plain data, with nothing but what it says. */
const SPELLT = JSON.parse(JSON.stringify(definition()));

describe('a definition from outside the grid', () => {
  it('is taken over as it is spelled', () => {
    const taken = sanitizePivot(SPELLT);
    expect(taken).toEqual(definition());
    // What is kept is a copy: the names that came in are not the names that are held.
    expect(taken?.fieldNames).not.toBe(SPELLT.fieldNames);
    expect(taken?.source.bounds).not.toBe(SPELLT.source.bounds);
  });

  it('says nothing where the file says nothing', () => {
    // The header switch, the totals and the names are the parts a definition may leave out.
    const taken = sanitizePivot({
      version: 1,
      source: { sheetName: 'Data', bounds: BOUNDS },
      rows: [0],
      columns: [],
      values: [{ col: 2, agg: 'sum' }],
    });
    expect(taken).toEqual({
      version: 1,
      source: { sheetName: 'Data', bounds: BOUNDS, hasHeader: false },
      rows: [0],
      columns: [],
      values: [{ col: 2, agg: 'sum' }],
      totals: { rows: false, columns: false },
    });
    expect(taken && 'fieldNames' in taken).toBe(false);
  });

  it('is left out when a part of it is not one a refresh could read', () => {
    const source = (change: object): unknown => ({ ...SPELLT, source: { ...SPELLT.source, ...change } });
    const box = (change: object): unknown => source({ bounds: { ...BOUNDS, ...change } });
    const wrong: unknown[] = [
      null,
      'a pivot',
      {},
      { ...SPELLT, version: 2 },
      { ...SPELLT, version: '1' },
      source({ sheetName: '' }),
      source({ sheetName: undefined }),
      source({ bounds: null }),
      // The edge of a sheet is the last row and column it has; a box ends before the limits.
      box({ maxRow: MAX_ROWS }),
      box({ maxCol: MAX_COLUMNS }),
      box({ minRow: 4, maxRow: 3 }),
      box({ minCol: -1 }),
      box({ maxRow: 2.5 }),
      box({ maxRow: '3' }),
      box({ maxCol: undefined }),
      { ...SPELLT, rows: [0, 'a'] },
      { ...SPELLT, rows: [MAX_COLUMNS] },
      // The three lists of fields have to be spelled, an empty one too.
      { ...SPELLT, columns: undefined },
      { ...SPELLT, columns: [1, 2] },
      { ...SPELLT, values: [] },
      { ...SPELLT, values: [{ col: 2, agg: 'median' }] },
      { ...SPELLT, values: [{ col: MAX_COLUMNS, agg: 'sum' }] },
      { ...SPELLT, values: [{ col: -1, agg: 'sum' }, { col: 2, agg: 'count' }] },
      { ...SPELLT, rows: [], columns: [] },
    ];

    for (const input of wrong) expect(sanitizePivot(input)).toBeUndefined();

    // The last row a sheet has is inside a box, so a sheet of the tallest size is a source.
    const tall = { minRow: 0, maxRow: MAX_ROWS - 1, minCol: 0, maxCol: 2 };
    expect(sanitizePivot(box(tall))?.source.bounds).toEqual(tall);
  });

  it('keeps the names of the header row only as a whole set', () => {
    const named = (fieldNames: unknown): PivotDefinition | undefined => sanitizePivot({ ...SPELLT, fieldNames });
    // A name that is missing would hold the header to "undefined" in its column.
    const noNames = (fieldNames: unknown): void => {
      const taken = named(fieldNames);
      expect(taken).toEqual(BARE);
      expect(taken && 'fieldNames' in taken).toBe(false);
    };

    expect(named(['Region', 'Product', 'Amount', 'Amount'])?.fieldNames).toEqual(definition().fieldNames);
    noNames(['Region', 'Product', 'Amount']);
    noNames(['Region', 'Product', 'Amount', 'Amount', 'Note']);
    noNames(['Region', 'Product', 'Amount', null]);
    noNames('Region');
    noNames(undefined);
  });

  it('follows a source sheet that got another name on its way into the workbook', () => {
    expect(sanitizePivot(SPELLT, new Map([['Data', 'Data (2)']]))).toEqual({
      ...definition(),
      source: { ...definition().source, sheetName: 'Data (2)' },
    });
    expect(sanitizePivot(SPELLT, new Map([['Other', 'Data']]))).toEqual(definition());
  });
});

describe('a copy of a definition', () => {
  it('shares nothing with the original', () => {
    const original = definition();
    const copy = copyPivot(original);
    expect(copy).toEqual(original);
    for (const part of ['source', 'rows', 'columns', 'values', 'totals', 'fieldNames'] as const) {
      expect(copy[part]).not.toBe(original[part]);
    }
    expect(copy.source.bounds).not.toBe(original.source.bounds);
    expect(copy.values[0]).not.toBe(original.values[0]);

    // A definition without names stays one without names.
    const bare = copyPivot(BARE);
    expect(bare).toEqual(BARE);
    expect(bare && 'fieldNames' in bare).toBe(false);
    expect(copyPivot(undefined)).toBeUndefined();
  });

  it('normalizes and preserves valueFormat on sanitizePivot and copyPivot', () => {
    for (const fmt of ['integer', 'decimal2', 'currencyEur', 'currencyUsd', 'percent'] as const) {
      const sanitized = sanitizePivot({ ...BARE, valueFormat: fmt });
      expect(sanitized?.valueFormat).toBe(fmt);
      expect(copyPivot(sanitized)?.valueFormat).toBe(fmt);
    }
    const auto = sanitizePivot({ ...BARE, valueFormat: 'auto' });
    expect(auto?.valueFormat).toBeUndefined();
    const invalid = sanitizePivot({ ...BARE, valueFormat: 'bogus' });
    expect(invalid?.valueFormat).toBeUndefined();
  });
});
