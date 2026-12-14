import { describe, expect, it } from 'vitest';
import {
  clampFreeze,
  freezeAtCell,
  freezeModeOf,
  frozenColumnLeft,
  frozenInsets,
  frozenRowTop,
  rowHeight,
  xlsxPaneXml,
} from './freezePanes';
import { DEFAULT_COL_WIDTH, HEADER_HEIGHT, ROW_HEADER_WIDTH, ROW_HEIGHT } from './gridDefaults';
import type { SheetMeta } from '../types/grid';

const sheet = (over: Partial<Omit<SheetMeta, 'merges'>> = {}): SheetMeta => ({
  id: 'sheet-1',
  name: 'Sheet1',
  rows: 50,
  cols: 16,
  colWidths: {},
  styles: {},
  merges: [],
  frozenRows: 0,
  frozenCols: 0,
  ...over,
});

describe('clampFreeze', () => {
  it('keeps a band that fits the sheet', () => {
    expect(clampFreeze(2, 3, { rows: 50, cols: 16 })).toEqual({ rows: 2, cols: 3 });
  });

  it('never pins the whole grid, so one row and one column stay scrollable', () => {
    expect(clampFreeze(50, 16, { rows: 50, cols: 16 })).toEqual({ rows: 49, cols: 15 });
    expect(clampFreeze(1, 1, { rows: 1, cols: 1 })).toEqual({ rows: 0, cols: 0 });
  });

  it('reads anything that is not a positive whole number as no freeze', () => {
    for (const bad of [-1, 0, 1.5, Number.NaN, Infinity, '2', null, undefined, {}]) {
      expect(clampFreeze(bad, bad, { rows: 50, cols: 16 })).toEqual({ rows: 0, cols: 0 });
    }
  });
});

describe('freezeAtCell', () => {
  it('pins everything above and left of the cell', () => {
    expect(freezeAtCell({ row: 3, col: 2 })).toEqual({ rows: 3, cols: 2 });
  });

  it('pins nothing from the corner', () => {
    expect(freezeAtCell({ row: 0, col: 0 })).toEqual({ rows: 0, cols: 0 });
  });
});

describe('frozen offsets', () => {
  it('starts a frozen row below the column header', () => {
    expect(frozenRowTop(sheet(), 0)).toBe(HEADER_HEIGHT);
    expect(frozenRowTop(sheet(), 2)).toBe(HEADER_HEIGHT + 2 * ROW_HEIGHT);
  });

  it('counts a row by the height the user gave it', () => {
    const meta = sheet({ rowHeights: { 0: 60 } });
    expect(frozenRowTop(meta, 1)).toBe(HEADER_HEIGHT + 60);
    expect(frozenRowTop(meta, 2)).toBe(HEADER_HEIGHT + 60 + ROW_HEIGHT);
    expect(rowHeight(meta, 0)).toBe(60);
    expect(rowHeight(meta, 1)).toBe(ROW_HEIGHT);
  });

  it('starts a frozen column after the row-number gutter and the columns before it', () => {
    const meta = sheet({ colWidths: { 0: 200, 1: 90 }, frozenCols: 2 });
    expect(frozenColumnLeft(meta, 0)).toBe(ROW_HEADER_WIDTH);
    expect(frozenColumnLeft(meta, 1)).toBe(ROW_HEADER_WIDTH + 200);
    expect(frozenColumnLeft(meta, 2)).toBe(ROW_HEADER_WIDTH + 200 + 90);
  });

  it('falls back to the default width for a column that was never sized', () => {
    expect(frozenColumnLeft(sheet(), 1)).toBe(ROW_HEADER_WIDTH + DEFAULT_COL_WIDTH);
  });

  it('reports the insets a reveal has to clear', () => {
    const meta = sheet({ colWidths: { 0: 200 }, frozenRows: 2, frozenCols: 1 });
    expect(frozenInsets(meta)).toEqual({
      left: ROW_HEADER_WIDTH + 200,
      top: HEADER_HEIGHT + 2 * ROW_HEIGHT,
    });
  });

  it('reports the header and gutter alone when nothing is frozen', () => {
    expect(frozenInsets(sheet())).toEqual({ left: ROW_HEADER_WIDTH, top: HEADER_HEIGHT });
  });
});

describe('freezeModeOf', () => {
  it('names the presets and calls anything else a selection band', () => {
    expect(freezeModeOf({ frozenRows: 0, frozenCols: 0 })).toBe('none');
    expect(freezeModeOf({ frozenRows: 1, frozenCols: 0 })).toBe('row');
    expect(freezeModeOf({ frozenRows: 0, frozenCols: 1 })).toBe('col');
    expect(freezeModeOf({ frozenRows: 2, frozenCols: 0 })).toBe('selection');
    expect(freezeModeOf({ frozenRows: 1, frozenCols: 1 })).toBe('selection');
  });

  it('treats a sheet saved before freezing existed as unfrozen', () => {
    expect(freezeModeOf({})).toBe('none');
  });
});

describe('xlsxPaneXml', () => {
  it('writes nothing when no band is frozen', () => {
    expect(xlsxPaneXml({ rows: 0, cols: 0 })).toBeNull();
  });

  it('splits on the rows alone and names the first cell that still scrolls', () => {
    const xml = xlsxPaneXml({ rows: 1, cols: 0 }) ?? '';
    expect(xml).toContain('ySplit="1"');
    expect(xml).not.toContain('xSplit');
    expect(xml).toContain('topLeftCell="A2"');
    expect(xml).toContain('activePane="bottomLeft"');
    expect(xml).toContain('state="frozen"');
  });

  it('splits on the columns alone', () => {
    const xml = xlsxPaneXml({ rows: 0, cols: 2 }) ?? '';
    expect(xml).toContain('xSplit="2"');
    expect(xml).not.toContain('ySplit');
    expect(xml).toContain('topLeftCell="C1"');
    expect(xml).toContain('activePane="topRight"');
  });

  it('splits on both axes', () => {
    const xml = xlsxPaneXml({ rows: 2, cols: 1 }) ?? '';
    expect(xml).toContain('xSplit="1"');
    expect(xml).toContain('ySplit="2"');
    expect(xml).toContain('topLeftCell="B3"');
    expect(xml).toContain('activePane="bottomRight"');
  });

  it('labels a column past Z the way the grid does', () => {
    expect(xlsxPaneXml({ rows: 0, cols: 27 }) ?? '').toContain('topLeftCell="AB1"');
  });
});
