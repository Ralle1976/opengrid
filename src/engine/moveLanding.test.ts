import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';
import type { CellBounds, CellRange } from '../types/grid';

const at = (row: number, col: number): CellBounds => ({ minRow: row, minCol: col, maxRow: row, maxCol: col });
const area = (minRow: number, maxRow: number, minCol: number, maxCol: number): CellBounds => ({
  minRow,
  minCol: minCol,
  maxRow,
  maxCol,
});
const block = (minRow: number, maxRow: number, minCol: number, maxCol: number): CellRange => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});

/** The row and the column of an address like `B3`. */
const place = (address: string): [number, number] => [Number(address.slice(1)) - 1, address.charCodeAt(0) - 65];

/** What the cells hold at the given addresses; an empty cell is a dot. */
const read = (engine: WorkbookEngine, addresses: string[]) =>
  addresses
    .map((address) => {
      const [row, col] = place(address);
      return String(engine.getRawInput(0, row, col) || '.');
    })
    .join(' ');

describe('where a cut may land', () => {
  it('refuses a larger selection, and the cut stands', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, '5');
    engine.setCellInput(0, 0, 1, '=A1');
    engine.setCellInput(0, 0, 2, '=B1');
    const source = block(0, 0, 0, 1);
    // Four cells a row, twice the width of the cut: a copy would tile it, a move would
    // write its cells twice and empty them once. The reference spreadsheet refuses.
    expect(() => engine.movePayload(0, area(4, 5, 3, 4), engine.copyPayload(0, source), 0, source)).toThrow(
      /own size/
    );
    // Nothing was written and nothing was emptied.
    expect(read(engine, ['A1', 'B1', 'C1', 'D5', 'E5', 'D6', 'E6'])).toBe('5 =A1 =B1 . . . .');
    engine.destroy();
  });

  it('lands once on a block of its own shape, and once on a single cell', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, 'a');
    engine.setCellInput(0, 0, 1, 'b');
    const source = block(0, 0, 0, 1);
    const copy = engine.copyPayload(0, source);
    // A block of the cut's own shape holds it exactly once.
    engine.movePayload(0, area(4, 4, 3, 4), copy, 0, source);
    expect(read(engine, ['A1', 'B1', 'D5', 'E5'])).toBe('. . a b');
    engine.undo();
    // A single cell takes the whole block, the way one clicked cell anchors a paste.
    engine.movePayload(0, at(4, 3), copy, 0, source);
    expect(read(engine, ['A1', 'B1', 'D5', 'E5'])).toBe('. . a b');
    engine.destroy();
  });

  it('changes nothing on its own place and opens no step of the history', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, '5');
    engine.setCellInput(0, 0, 1, '=A1');
    const source = block(0, 0, 0, 1);
    const copy = engine.copyPayload(0, source);
    engine.movePayload(0, area(0, 0, 0, 1), copy, 0, source);
    expect(read(engine, ['A1', 'B1'])).toBe('5 =A1');
    // One undo reaches past the no-op and takes the last real write back.
    engine.undo();
    expect(read(engine, ['A1', 'B1'])).toBe('5 .');
    engine.destroy();
  });

  it('mirrors a block onto its own place, which is a move and not a no-op', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, '1');
    engine.setCellInput(0, 0, 1, '2');
    engine.setCellInput(0, 1, 0, '3');
    engine.setCellInput(0, 1, 1, '4');
    const source = block(0, 1, 0, 1);
    engine.movePayload(0, area(0, 1, 0, 1), engine.copyPayload(0, source), 0, source, {
      mode: 'all',
      transpose: true,
    });
    expect(read(engine, ['A1', 'B1', 'A2', 'B2'])).toBe('1 3 2 4');
    engine.destroy();
  });
});
