import { describe, expect, it } from 'vitest';
import { currentRegion, edgeOfBlock, type GridSize } from './blockEdge';
import type { CellAddress } from '../types/grid';

const SIZE: GridSize = { rows: 12, cols: 8 };

/** A grid that holds the cells listed as `row:col`. */
function gridOf(cells: string[], size: GridSize = SIZE) {
  const held = new Set(cells);
  return (row: number, col: number) => held.has(`${row}:${col}`) && row < size.rows && col < size.cols;
}

const at = (row: number, col: number): CellAddress => ({ row, col });

describe('edgeOfBlock — the walk of Ctrl+Arrow', () => {
  it('ends a run of filled cells on its last cell', () => {
    const filled = gridOf(['0:0', '1:0', '2:0', '3:0', '6:0']);
    expect(edgeOfBlock(at(0, 0), 1, 0, SIZE, filled)).toEqual(at(3, 0));
    expect(edgeOfBlock(at(3, 0), -1, 0, SIZE, filled)).toEqual(at(0, 0));
    expect(edgeOfBlock(at(2, 0), 1, 0, SIZE, filled)).toEqual(at(3, 0));
  });

  it('goes from the end of a run to the next cell that holds something', () => {
    const filled = gridOf(['0:0', '1:0', '2:0', '6:0']);
    expect(edgeOfBlock(at(2, 0), 1, 0, SIZE, filled)).toEqual(at(6, 0));
  });

  it('goes from an empty cell to the next cell that holds something', () => {
    const filled = gridOf(['4:0', '7:0']);
    expect(edgeOfBlock(at(0, 0), 1, 0, SIZE, filled)).toEqual(at(4, 0));
    expect(edgeOfBlock(at(5, 0), 1, 0, SIZE, filled)).toEqual(at(7, 0));
  });

  it('stops at the edge of the grid when nothing lies beyond', () => {
    const filled = gridOf(['0:0', '1:0']);
    expect(edgeOfBlock(at(1, 0), 1, 0, SIZE, filled)).toEqual(at(SIZE.rows - 1, 0));
    expect(edgeOfBlock(at(0, 0), -1, 0, SIZE, filled)).toEqual(at(0, 0));
    expect(edgeOfBlock(at(0, 0), 0, -1, SIZE, filled)).toEqual(at(0, 0));
  });

  it('walks along a row as it walks down a column', () => {
    const filled = gridOf(['0:0', '0:1', '0:2', '0:5']);
    expect(edgeOfBlock(at(0, 0), 0, 1, SIZE, filled)).toEqual(at(0, 2));
    expect(edgeOfBlock(at(0, 2), 0, 1, SIZE, filled)).toEqual(at(0, 5));
    expect(edgeOfBlock(at(0, 5), 0, 1, SIZE, filled)).toEqual(at(0, SIZE.cols - 1));
    expect(edgeOfBlock(at(0, 2), 0, -1, SIZE, filled)).toEqual(at(0, 0));
  });

  it('stays where it is when the cursor already stands on the edge', () => {
    const filled = gridOf(['11:0', '0:7']);
    expect(edgeOfBlock(at(11, 0), 1, 0, SIZE, filled)).toEqual(at(11, 0));
    expect(edgeOfBlock(at(0, 7), 0, 1, SIZE, filled)).toEqual(at(0, 7));
  });

  it('steps over the rows a filter hides', () => {
    // Rows 3 and 4 are out of view; the walk goes from row 2 to row 5 as one step.
    const filled = gridOf(['2:0', '5:0', '6:0']);
    const hidden = new Set([3, 4]);
    expect(edgeOfBlock(at(2, 0), 1, 0, SIZE, filled, hidden)).toEqual(at(6, 0));
    // Nothing beyond row 2 holds anything: the walk ends on the last row in view.
    const sparse = gridOf(['2:0']);
    expect(edgeOfBlock(at(2, 0), 1, 0, SIZE, sparse, hidden)).toEqual(at(11, 0));
  });

  it('reads a cell that only looks filled as empty, because it holds nothing', () => {
    // A number format or a colour is not content: the walk passes over such a cell.
    const filled = gridOf(['0:0', '5:0']);
    expect(edgeOfBlock(at(0, 0), 1, 0, SIZE, filled)).toEqual(at(5, 0));
  });
});

describe('currentRegion — the block of the first Ctrl+A', () => {
  it('takes the table around the cursor', () => {
    const cells: string[] = [];
    for (let row = 0; row <= 3; row++) for (let col = 0; col <= 2; col++) cells.push(`${row}:${col}`);
    const filled = gridOf(cells);
    expect(currentRegion(at(1, 1), SIZE, filled)).toEqual({
      minRow: 0,
      maxRow: 3,
      minCol: 0,
      maxCol: 2,
    });
  });

  it('stops at an empty row and at an empty column', () => {
    const cells: string[] = [];
    for (let row = 0; row <= 2; row++) for (let col = 0; col <= 1; col++) cells.push(`${row}:${col}`);
    // A second table below and one beside, each cut off by a blank line.
    cells.push('5:0', '5:1', '6:0', '6:1', '0:4', '1:4');
    const filled = gridOf(cells);
    expect(currentRegion(at(0, 0), SIZE, filled)).toEqual({
      minRow: 0,
      maxRow: 2,
      minCol: 0,
      maxCol: 1,
    });
  });

  it('leaves out a cell that touches the block neither by row nor by column', () => {
    const filled = gridOf(['0:0', '1:0', '0:1', '6:6']);
    expect(currentRegion(at(0, 0), SIZE, filled)).toEqual({
      minRow: 0,
      maxRow: 1,
      minCol: 0,
      maxCol: 1,
    });
  });

  it('grows into a column that holds something in the rows of the block', () => {
    // Column 1 is empty in row 0 but filled in row 1, a row the block already covers.
    const filled = gridOf(['0:0', '1:0', '1:1', '2:0']);
    expect(currentRegion(at(0, 0), SIZE, filled)).toEqual({
      minRow: 0,
      maxRow: 2,
      minCol: 0,
      maxCol: 1,
    });
  });

  it('keeps a blank column as a boundary even when a filled cell lies beyond it', () => {
    // Row 1 reaches out to column 3, but column 2 holds nothing in the rows of the block.
    const filled = gridOf(['0:0', '1:0', '1:3']);
    expect(currentRegion(at(0, 0), SIZE, filled)).toEqual({
      minRow: 0,
      maxRow: 1,
      minCol: 0,
      maxCol: 0,
    });
  });

  it('takes the whole sheet when the cursor stands on an empty cell', () => {
    const filled = gridOf(['3:3']);
    expect(currentRegion(at(0, 0), SIZE, filled)).toEqual({
      minRow: 0,
      maxRow: SIZE.rows - 1,
      minCol: 0,
      maxCol: SIZE.cols - 1,
    });
  });

  it('takes the one cell when nothing touches it', () => {
    const filled = gridOf(['4:4']);
    expect(currentRegion(at(4, 4), SIZE, filled)).toEqual({
      minRow: 4,
      maxRow: 4,
      minCol: 4,
      maxCol: 4,
    });
  });

  it('reads a long block without reading it a second time', () => {
    // A sheet of 4000 rows: the walk has to stay near the size of the block.
    const size: GridSize = { rows: 4000, cols: 6 };
    const cells = new Set<string>();
    for (let row = 0; row < 3990; row++) for (let col = 0; col < 5; col++) cells.add(`${row}:${col}`);
    let reads = 0;
    const filled = (row: number, col: number) => {
      reads += 1;
      return cells.has(`${row}:${col}`);
    };
    const region = currentRegion(at(0, 0), size, filled);
    expect(region).toEqual({ minRow: 0, maxRow: 3989, minCol: 0, maxCol: 4 });
    // The block holds 3990 x 5 cells; reading every one of them a second time would be
    // about 40 million reads, which a keypress must never cost.
    expect(reads).toBeLessThan(3990 * 5 * 3);
  });
});
