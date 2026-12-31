// The ways around the lock of a sheet that the audit found (#102, filed again with #112): a pivot
// refresh, the deletion of the sheet, a paste that carries the lock of its copy, and an unmerge.
// On a locked sheet each is refused before anything is written, or lands without touching the lock.
import { describe, expect, it } from 'vitest';
import type { CellRange } from '../types/grid';
import { ProtectedSheetError } from './protection';
import { definition, grid, opened } from './pivot/pivotSheetFixture';

const at = (row: number, col: number): CellRange => ({ start: { row, col }, end: { row, col } });
const place = (row: number, col: number) => ({ minRow: row, maxRow: row, minCol: col, maxCol: col });
const over = (minRow: number, minCol: number, maxRow: number, maxCol: number): CellRange => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});
const copy = (style: Record<string, unknown>) => ({
  rows: 1,
  cols: 1,
  origin: { row: 0, col: 0 },
  cells: [[{ raw: 'x', style }]],
});
const formats = { mode: 'formats', transpose: false } as const;

describe('a locked sheet and the ways around its lock', () => {
  it('refuses to build the pivot on it again, and keeps every cell as it was', () => {
    const engine = opened();
    engine.pivots.insert('Pivot', definition());
    engine.setSheetProtection(1, { enabled: true });
    const before = grid(engine, 1, 4, 3);
    engine.setCellInput(0, 3, 2, '300');
    expect(() => engine.pivots.refresh(1)).toThrow(ProtectedSheetError);
    expect(grid(engine, 1, 4, 3)).toEqual(before);
    expect(engine.getSheets()[1].pivot).toEqual({ ...definition(), fieldNames: ['Region', 'Product', 'Amount'] });
  });

  it('refuses to delete the sheet, and keeps it among the tabs', () => {
    const engine = opened();
    engine.addSheet();
    engine.setSheetProtection(0, { enabled: true });
    expect(() => engine.deleteSheet(0)).toThrow(ProtectedSheetError);
    expect(engine.getSheets().map((sheet) => sheet.name)).toEqual(['Data', 'Sheet2']);
    expect(engine.getEvaluatedValue(0, 3, 2)).toBe(30);
  });

  it('refuses to split a merged block, the way it refuses to make one', () => {
    const engine = opened();
    engine.mergeRange(0, over(0, 0, 0, 1));
    engine.setSheetProtection(0, { enabled: true });
    expect(() => engine.unmergeRange(0, over(0, 0, 0, 1))).toThrow(ProtectedSheetError);
    expect(engine.getSheets()[0].merges).toHaveLength(1);
  });

  it('lets a paste of the look land without opening a locked cell', () => {
    const engine = opened();
    engine.setSheetProtection(0, { enabled: true });
    engine.pastePayload(0, place(0, 0), copy({ locked: false, fillColor: 'FFEEAA' }), formats);
    const style = engine.getSheets()[0].styles['0:0'];
    expect(style?.fillColor).toBe('FFEEAA');
    expect(style?.locked).not.toBe(false);
    expect(() => engine.setCellInput(0, 0, 0, 'x')).toThrow(ProtectedSheetError);
  });

  it('lets a paste of the look land without closing an open cell', () => {
    const engine = opened();
    engine.updateRangeStyle(0, at(1, 1), { locked: false });
    engine.setSheetProtection(0, { enabled: true });
    engine.pastePayload(0, place(1, 1), copy({ bold: true }), formats);
    const style = engine.getSheets()[0].styles['1:1'];
    expect(style?.bold).toBe(true);
    expect(style?.locked).toBe(false);
    engine.setCellInput(0, 1, 1, '90');
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe(90);
  });

  it('keeps the lock of the open cells a whole paste lands on', () => {
    const engine = opened();
    engine.updateRangeStyle(0, at(1, 1), { locked: false });
    engine.setSheetProtection(0, { enabled: true });
    engine.pastePayload(0, place(1, 1), copy({ locked: false }), { mode: 'all', transpose: false });
    expect(engine.getSheets()[0].styles['1:1']?.locked).toBe(false);
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe('x');
  });

  it('carries the lock with a paste again once the sheet is opened', () => {
    const engine = opened();
    engine.updateRangeStyle(0, at(1, 1), { locked: false });
    engine.pastePayload(0, place(0, 0), copy({ locked: false }), formats);
    expect(engine.getSheets()[0].styles['0:0']?.locked).toBe(false);
    expect(engine.getSheets()[0].styles['1:1']?.locked).toBe(false);
  });

  it('lets the refresh, the deletion and the split through once the sheet is opened', () => {
    const engine = opened();
    engine.pivots.insert('Pivot', definition());
    // The block lies below the source table, so the merge leaves the pivot's header as it is.
    engine.mergeRange(0, over(5, 0, 5, 1));
    engine.setSheetProtection(1, { enabled: true });
    engine.setSheetProtection(0, { enabled: true });
    engine.setSheetProtection(1);
    engine.setSheetProtection(0);
    engine.setCellInput(0, 3, 2, '300');
    engine.pivots.refresh(1);
    // East and Apple sums to 300 now; the row of East is the third of the table.
    expect(grid(engine, 1, 4, 3)[2][1]).toBe(300);
    engine.unmergeRange(0, over(5, 0, 5, 1));
    expect(engine.getSheets()[0].merges).toHaveLength(0);
    engine.deleteSheet(1);
    expect(engine.getSheets().map((sheet) => sheet.name)).toEqual(['Data']);
  });
});
