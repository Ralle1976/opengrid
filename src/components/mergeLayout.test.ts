import { describe, expect, it } from 'vitest';
import { cutSidesOf } from './mergeLayout';
import type { CellBounds, MergeRect } from '../types/grid';

const bounds = (minRow: number, minCol: number, maxRow: number, maxCol: number): CellBounds => ({
  minRow,
  minCol,
  maxRow,
  maxCol,
});
const at = (row: number, col: number): MergeRect => ({ minRow: row, maxRow: row, minCol: col, maxCol: col });

/** The sides a cell of the source carries, named and in the order of the clock. */
function sidesOf(
  cell: MergeRect,
  source: CellBounds,
  hiddenRows: number[] = [],
  hiddenCols: number[] = []
): string[] {
  const sides = cutSidesOf(cell, source, new Set(hiddenRows), new Set(hiddenCols));
  return (['top', 'right', 'bottom', 'left'] as const).filter((side) => sides[side]);
}

describe('the outline of a cut', () => {
  it('runs around the source, and each cell carries only the sides that face out', () => {
    const source = bounds(1, 1, 2, 2);
    expect(sidesOf(at(1, 1), source)).toEqual(['top', 'left']);
    expect(sidesOf(at(1, 2), source)).toEqual(['top', 'right']);
    expect(sidesOf(at(2, 1), source)).toEqual(['bottom', 'left']);
    expect(sidesOf(at(2, 2), source)).toEqual(['right', 'bottom']);
  });

  it('gives a lone cell all four sides', () => {
    expect(sidesOf(at(3, 2), bounds(3, 2, 3, 2))).toEqual(['top', 'right', 'bottom', 'left']);
  });

  it('falls to the next line shown when a hidden one lies at the edge of the source', () => {
    // The first row of the source is hidden: the second one carries the top side.
    expect(sidesOf(at(2, 1), bounds(1, 1, 3, 1), [1])).toEqual(['top', 'right', 'left']);
    // The last column of the source is hidden: the one before it carries the right side.
    expect(sidesOf(at(1, 2), bounds(1, 1, 2, 3), [], [3])).toEqual(['top', 'right']);
    // A line hidden in the middle of the source is no edge: the rows around it keep no side towards it.
    expect(sidesOf(at(1, 1), bounds(1, 1, 3, 1), [2])).toEqual(['top', 'right', 'left']);
    expect(sidesOf(at(3, 1), bounds(1, 1, 3, 1), [2])).toEqual(['right', 'bottom', 'left']);
  });

  it('gives a block on the edge of the source the side of the source', () => {
    // A merged block of two rows covers the last row of the source and one row beyond it.
    const block: MergeRect = { minRow: 2, maxRow: 3, minCol: 1, maxCol: 1 };
    expect(sidesOf(block, bounds(1, 1, 2, 2))).toEqual(['bottom', 'left']);
  });
});
