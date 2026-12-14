import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';
import type { CellBounds, CellRange } from '../types/grid';

const at = (row: number, col: number): CellBounds => ({ minRow: row, minCol: col, maxRow: row, maxCol: col });
const block = (minRow: number, maxRow: number, minCol: number, maxCol: number): CellRange => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});

/** The row and the column of an address like `B3`. */
const place = (address: string): [number, number] => [
  Number(address.slice(1)) - 1,
  address.charCodeAt(0) - 65,
];

/** What the cells hold at the given addresses; an empty cell is a dot. */
const read = (engine: WorkbookEngine, addresses: string[]) =>
  addresses
    .map((address) => {
      const [row, col] = place(address);
      return String(engine.getRawInput(0, row, col) || '.');
    })
    .join(' ');

/** What the cells draw at the given addresses; an empty cell is a dot. */
const shown = (engine: WorkbookEngine, addresses: string[]) =>
  addresses
    .map((address) => {
      const [row, col] = place(address);
      return engine.cellDisplay(0, row, col) || '.';
    })
    .join(' ');

describe('the formulas around a move', () => {
  it('a bystander reads where the cell stands now, and the moved formula keeps its reading', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, '7');
    engine.setCellInput(0, 0, 1, '=A1');
    engine.setCellInput(0, 0, 2, '=B1');
    const source = block(0, 0, 1, 1);
    engine.movePayload(0, at(4, 2), engine.copyPayload(0, source), 0, source);
    // The formula kept what it read; the bystander reads the landing, and both still show the seven.
    expect(read(engine, ['B1', 'C1', 'C5'])).toBe('. =C5 =A1');
    expect(shown(engine, ['C1', 'C5'])).toBe('7 7');
    engine.undo();
    expect(read(engine, ['B1', 'C1', 'C5'])).toBe('=A1 =B1 .');
    engine.destroy();
  });

  it('an absolute reference follows the same way, on both ends of the move', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('ABS');
    engine.setCellInput(0, 0, 0, '7');
    engine.setCellInput(0, 0, 1, '=$A$1');
    engine.setCellInput(0, 0, 5, '=$B$1');
    const source = block(0, 0, 0, 1);
    engine.movePayload(0, at(4, 2), engine.copyPayload(0, source), 0, source);
    // The absolute spelling keeps the cell pinned and the pin moves with the cell.
    expect(read(engine, ['D5', 'F1'])).toBe('=$C$5 =$D$5');
    engine.undo();
    expect(read(engine, ['A1', 'B1', 'F1', 'C5'])).toBe('7 =$A$1 =$B$1 .');
    engine.destroy();
  });

  it('a range follows when every cell of it moved, one that reaches past the block stands', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, '1');
    engine.setCellInput(0, 0, 1, '2');
    engine.setCellInput(0, 1, 0, '3');
    engine.setCellInput(0, 1, 1, '4');
    engine.setCellInput(0, 0, 3, '=SUM(A1:B2)');
    engine.setCellInput(0, 1, 3, '=SUM(A1:B3)');
    engine.setCellInput(0, 0, 4, '=SUM(A1:A2)');
    const source = block(0, 1, 0, 1);
    engine.movePayload(0, at(4, 4), engine.copyPayload(0, source), 0, source);
    // The whole range and the column of the block went with it. The range that reaches
    // past the block stands for the formula it sits beside, endpoint by endpoint, the
    // way a bystander reads: the moved end follows, the standing end keeps its place,
    // and the two are written smaller address first.
    expect(read(engine, ['D1', 'D2', 'E1'])).toBe('=SUM(E5:F6) =SUM(B3:E5) =SUM(E5:E6)');
    expect(shown(engine, ['D1', 'E1'])).toBe('10 4');
    expect(read(engine, ['E5', 'F5', 'E6', 'F6'])).toBe('1 2 3 4');
    engine.undo();
    expect(read(engine, ['D1', 'D2', 'E1', 'E5'])).toBe('=SUM(A1:B2) =SUM(A1:B3) =SUM(A1:A2) .');
    engine.destroy();
  });

  it('a formula the move carries keeps the range it read outside the block', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 11, 0, '=SUM(A7:A11)');
    const source = block(11, 11, 0, 0);
    engine.movePayload(0, at(11, 2), engine.copyPayload(0, source), 0, source);
    // The formula travelled; its text did not shift with it, the way a copy's would.
    expect(read(engine, ['A12', 'C12'])).toBe('. =SUM(A7:A11)');
    engine.undo();
    expect(read(engine, ['A12', 'C12'])).toBe('=SUM(A7:A11) .');
    engine.destroy();
  });

  it('a formula that leaves its sheet names the sheet it left in front of the read it keeps', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, '7');
    engine.setCellInput(0, 0, 1, '=A1');
    engine.setCellInput(0, 0, 2, '=B1');
    engine.addSheet();
    const source = block(0, 0, 1, 1);
    engine.movePayload(1, at(0, 0), engine.copyPayload(0, source), 0, source);
    // The moved formula reads the cell where it stayed; the bystander reads the landing's sheet.
    expect(engine.getRawInput(1, 0, 0)).toBe('=Move!A1');
    expect(read(engine, ['C1'])).toBe('=Sheet2!A1');
    expect(shown(engine, ['C1'])).toBe('7');
    expect(engine.cellDisplay(1, 0, 0)).toBe('7');
    engine.undo();
    expect(read(engine, ['B1', 'C1'])).toBe('=A1 =B1');
    expect(engine.getRawInput(1, 0, 0)).toBeFalsy();
    engine.destroy();
  });

  it('a formula that changes sheets keeps a read of a third sheet, and reads what travelled with it bare', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, '5');
    engine.setCellInput(0, 0, 1, '=Sheet3!A1');
    engine.setCellInput(0, 0, 2, '=A1');
    engine.addSheet();
    engine.addSheet();
    engine.setCellInput(2, 0, 0, '4');
    const source = block(0, 0, 0, 2);
    engine.movePayload(1, at(4, 4), engine.copyPayload(0, source), 0, source);
    expect(read(engine, ['A1', 'B1', 'C1'])).toBe('. . .');
    expect(engine.getRawInput(1, 4, 5)).toBe('=Sheet3!A1');
    expect(engine.getRawInput(1, 4, 6)).toBe('=E5');
    expect(engine.cellDisplay(1, 4, 5)).toBe('4');
    engine.destroy();
  });

  it('a formula far around the move comes back with one undo', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, '7');
    engine.setCellInput(0, 0, 1, '=A1');
    engine.setCellInput(0, 19, 7, '=B1');
    const source = block(0, 0, 1, 1);
    engine.movePayload(0, at(4, 2), engine.copyPayload(0, source), 0, source);
    expect(read(engine, ['C5', 'H20'])).toBe('=A1 =C5');
    engine.undo();
    expect(read(engine, ['B1', 'C5', 'H20'])).toBe('=A1 . =B1');
    engine.destroy();
  });

  it('a move of the values alone carries no formula, and the readers follow the value', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, '7');
    engine.setCellInput(0, 0, 1, '=A1');
    engine.setCellInput(0, 0, 2, '=B1');
    const source = block(0, 0, 1, 1);
    engine.movePayload(0, at(4, 2), engine.copyPayload(0, source), 0, source, {
      mode: 'values',
      transpose: false,
    });
    // The value landed, and the reader beside the empty source reads where it stands now.
    expect(read(engine, ['C1'])).toBe('=C5');
    expect(engine.getRawInput(0, 4, 2)).toBe('7');
    engine.undo();
    expect(read(engine, ['B1', 'C1', 'C5'])).toBe('=A1 =B1 .');
    engine.destroy();
  });

  it("a transposed block's bystanders follow the mirrored landing, and its formula reads the mirrored cell", () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, '1');
    engine.setCellInput(0, 0, 1, '=A1*2');
    engine.setCellInput(0, 0, 3, '=A1+B1');
    const source = block(0, 0, 0, 1);
    engine.movePayload(0, at(4, 4), engine.copyPayload(0, source), 0, source, {
      mode: 'all',
      transpose: true,
    });
    // The bystander reads both ends of the mirrored block where they stand now.
    expect(read(engine, ['D1'])).toBe('=E5+E6');
    expect(engine.getRawInput(0, 5, 4)).toBe('=E5*2');
    expect(engine.cellDisplay(0, 5, 4)).toBe('2');
    engine.destroy();
  });

  it('a moved formula that lands on the cell it read names a circle', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 25, '100');
    engine.setCellInput(0, 0, 1, '=Z1');
    const source = block(0, 0, 1, 1);
    engine.movePayload(0, at(0, 25), engine.copyPayload(0, source), 0, source);
    // The text is kept, as everywhere else; the engine is the one that says it is a circle.
    expect(read(engine, ['B1', 'Z1'])).toBe('. =Z1');
    expect(engine.cellDisplay(0, 0, 25)).toContain('#');
    engine.destroy();
  });
});

describe('the formulas of a cut that lands', () => {
  it('a formula the landing writes over gives way to what lands there', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, '7');
    engine.setCellInput(0, 0, 1, '=A1');
    engine.setCellInput(0, 4, 2, '=B1');
    const source = block(0, 0, 0, 1);
    engine.movePayload(0, at(4, 2), engine.copyPayload(0, source), 0, source);
    // The cell at the landing was a reader before the move; now it holds what landed on it.
    expect(read(engine, ['A1', 'B1', 'C5', 'D5'])).toBe('. . 7 =C5');
    expect(shown(engine, ['C5', 'D5'])).toBe('7 7');
    engine.undo();
    expect(read(engine, ['A1', 'B1', 'C5', 'D5'])).toBe('7 =A1 =B1 .');
    engine.destroy();
  });

  it('leaves the rows the copy did not hold, and lets their formulas follow', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 0, 0, '1');
    engine.setCellInput(0, 1, 0, '2');
    engine.setCellInput(0, 2, 0, '=A1+A2');
    const source = block(0, 2, 0, 0);
    const copy = engine.copyPayload(0, source);
    // The copy holds the first two rows only, the way a filter would leave the third one out.
    const held = { ...copy, rows: 2, originRows: [0, 1], cells: copy.cells.slice(0, 2) };
    engine.movePayload(0, at(4, 2), held, 0, source);
    expect(read(engine, ['A1', 'A2', 'A3', 'C5', 'C6'])).toBe('. . =C5+C6 1 2');
    engine.destroy();
  });
});
