import { beforeEach, describe, expect, it } from 'vitest';
import { styleKey } from './address';
import { DEFAULT_BORDER_COLOR, applyRangeBorders } from './borders';
import type { SheetMeta } from '../types/grid';

const C = DEFAULT_BORDER_COLOR;

const sheet: SheetMeta = {
  id: 's1',
  name: 'Sheet1',
  styles: {},
  colWidths: {},
  frozenRows: 0,
  frozenCols: 0,
  merges: [],
  rows: 50,
  cols: 16,
};

const range = (r1: number, c1: number, r2: number, con: number) =>
  ({ start: { row: r1, col: c1 }, end: { row: r2, col: con } });

describe('applyRangeBorders modes', () => {
  beforeEach(() => {
    sheet.styles = {};
  });

  it('draws all four edges on every cell of the selection', () => {
    applyRangeBorders(sheet, range(0, 0, 1, 1), 'all');
    for (const [r, c] of [[0, 0], [0, 1], [1, 0], [1, 1]] as const) {
      expect(sheet.styles[styleKey(r, c)]?.borders).toEqual({
        top: DEFAULT_BORDER_COLOR,
        right: DEFAULT_BORDER_COLOR,
        bottom: DEFAULT_BORDER_COLOR,
        left: DEFAULT_BORDER_COLOR,
      });
    }
  });

  it('draws the outer box only on the cells facing the rim', () => {
    applyRangeBorders(sheet, range(0, 0, 2, 2), 'outer');
    const st = sheet.styles;
    expect(st[styleKey(0, 0)]?.borders).toEqual({ top: C, left: C });
    expect(st[styleKey(0, 1)]?.borders).toEqual({ top: C });
    expect(st[styleKey(1, 0)]?.borders).toEqual({ left: C });
    expect(st[styleKey(1, 1)]?.borders).toEqual({});
    expect(st[styleKey(2, 2)]?.borders).toEqual({ bottom: C, right: C });
    expect(st[styleKey(2, 0)]?.borders).toEqual({ bottom: C, left: C });
  });

  it('draws all four edges on a one-cell outer border', () => {
    applyRangeBorders(sheet, range(4, 4, 4, 4), 'outer');
    expect(sheet.styles[styleKey(4, 4)]?.borders).toEqual({ top: C, right: C, bottom: C, left: C });
  });

  it("keeps an inner cell's own edges while the outer box goes around it", () => {
    applyRangeBorders(sheet, range(0, 0, 1, 1), 'all');
    applyRangeBorders(sheet, range(0, 0, 2, 2), 'outer');
    expect(sheet.styles[styleKey(0, 0)]?.borders?.top).toBe(C);
    expect(sheet.styles[styleKey(1, 1)]?.borders?.right).toBe(C);
  });

  it('clears the borders of the selection again and touches no style record without borders', () => {
    applyRangeBorders(sheet, range(6, 6, 6, 7), 'all');
    applyRangeBorders(sheet, range(6, 6, 6, 7), 'none');
    expect(sheet.styles[styleKey(6, 6)]?.borders).toBeUndefined();
    expect(sheet.styles[styleKey(6, 7)]?.borders).toBeUndefined();
    expect('borders' in sheet.styles[styleKey(6, 6)]!).toBe(true); // cleared in place
    applyRangeBorders(sheet, range(8, 8, 8, 8), 'none');
    expect(styleKey(8, 8) in sheet.styles).toBe(false);
  });

  it('leaves no borders behind on cells that never had a style', () => {
    applyRangeBorders(sheet, range(10, 10, 10, 10), 'none');
    expect(sheet.styles[styleKey(10, 10)]).toBeUndefined();
  });
});
