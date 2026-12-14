import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';
import type { CellBounds, CellRange } from '../types/grid';

const at = (row: number, col: number): CellBounds => ({ minRow: row, minCol: col, maxRow: row, maxCol: col });
const block = (minRow: number, maxRow: number, minCol: number, maxCol: number): CellRange => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});

/** A sheet that holds `a b` in `B2:C2` and `c d` in `B3:C3`. */
function seeded(look = false): { engine: WorkbookEngine; source: CellRange } {
  const engine = new WorkbookEngine();
  engine.initEmpty('Move');
  engine.setCellInput(0, 1, 1, 'a');
  engine.setCellInput(0, 1, 2, 'b');
  engine.setCellInput(0, 2, 1, 'c');
  engine.setCellInput(0, 2, 2, 'd');
  const source = block(1, 2, 1, 2);
  if (look) engine.updateRangeStyle(0, source, { bold: true });
  return { engine, source };
}

/** Rows 2 and 3 over the columns A to C; an empty cell is a dot. */
function rows(engine: WorkbookEngine): string[] {
  return [1, 2].map((row) =>
    [0, 1, 2].map((col) => engine.getRawInput(0, row, col) || '.').join(' ')
  );
}

describe('what a move leaves of its source', () => {
  it('keeps every cell when the block lands partly on its own source', () => {
    const { engine, source } = seeded();
    // The block moves one column to the left: its second column lands on its own first.
    engine.movePayload(0, at(1, 0), engine.copyPayload(0, source), 0, source);
    expect(rows(engine)).toEqual(['a b .', 'c d .']);

    // One step takes the whole move back.
    engine.undo();
    expect(rows(engine)).toEqual(['. a b', '. c d']);
    engine.destroy();
  });

  it('keeps every cell when a mirrored block lands partly on its own source', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    engine.setCellInput(0, 1, 1, 'a');
    engine.setCellInput(0, 2, 1, 'b');
    const column = block(1, 2, 1, 1);

    // The column becomes a row that starts where the column started.
    engine.movePayload(0, at(1, 1), engine.copyPayload(0, column), 0, column, {
      mode: 'all',
      transpose: true,
    });
    expect(rows(engine)).toEqual(['. a b', '. . .']);
    engine.destroy();
  });

  it('changes nothing and opens no step when the block lands on its own place', () => {
    const { engine, source } = seeded(true);
    const steps = engine.canUndo();

    engine.movePayload(0, at(1, 1), engine.copyPayload(0, source), 0, source);
    expect(rows(engine)).toEqual(['. a b', '. c d']);
    expect(engine.getSheets()[0].styles['1:1']?.bold).toBe(true);
    expect(engine.canUndo()).toBe(steps);
    engine.destroy();
  });

  it('leaves the source without content and without look, and one undo brings both back', () => {
    const { engine, source } = seeded(true);
    engine.movePayload(0, at(4, 4), engine.copyPayload(0, source), 0, source);

    // The look went with the cells: the source stands plain, the landing is bold.
    let styles = engine.getSheets()[0].styles;
    expect(styles['1:1']).toBeUndefined();
    expect(styles['2:2']).toBeUndefined();
    expect(styles['4:4']?.bold).toBe(true);
    expect(styles['5:5']?.bold).toBe(true);

    engine.undo();
    styles = engine.getSheets()[0].styles;
    expect(styles['1:1']?.bold).toBe(true);
    expect(styles['2:2']?.bold).toBe(true);
    expect(styles['4:4']).toBeUndefined();
    expect(rows(engine)).toEqual(['. a b', '. c d']);
    engine.destroy();
  });

  it('empties the whole source of its look when the values alone move onto it', () => {
    const { engine, source } = seeded(true);
    engine.movePayload(0, at(1, 0), engine.copyPayload(0, source), 0, source, {
      mode: 'values',
      transpose: false,
    });
    // The values landed, and the source stands as if it had been emptied before.
    expect(rows(engine)).toEqual(['a b .', 'c d .']);
    expect(Object.keys(engine.getSheets()[0].styles)).toEqual([]);
    engine.destroy();
  });

  it('empties the whole source of its content when the look alone moves onto it', () => {
    const { engine, source } = seeded(true);
    engine.setCellInput(0, 1, 0, 'p');
    engine.setCellInput(0, 2, 0, 'q');

    engine.movePayload(0, at(1, 0), engine.copyPayload(0, source), 0, source, {
      mode: 'formats',
      transpose: false,
    });
    // The look lies over `A2:B3`; the landing kept its content, the source lost all of
    // its own, and the look of its last column went with the move.
    expect(rows(engine)).toEqual(['p . .', 'q . .']);
    const styles = engine.getSheets()[0].styles;
    expect(['1:0', '2:0', '1:1', '2:1'].every((key) => styles[key]?.bold === true)).toBe(true);
    expect(styles['1:2']).toBeUndefined();
    expect(styles['2:2']).toBeUndefined();
    engine.destroy();
  });

  it('leaves the source without its look when the cells move to another sheet', () => {
    const { engine, source } = seeded(true);
    engine.addSheet();

    engine.movePayload(1, at(0, 0), engine.copyPayload(0, source), 0, source);
    expect(engine.getSheets()[0].styles['1:1']).toBeUndefined();
    expect(engine.getSheets()[1].styles['0:0']?.bold).toBe(true);

    engine.undo();
    expect(engine.getSheets()[0].styles['1:1']?.bold).toBe(true);
    expect(engine.getSheets()[1].styles['0:0']).toBeUndefined();
    engine.destroy();
  });

  it('leaves the cells of a hidden row alone, content and look', () => {
    const { engine, source } = seeded(true);
    engine.setRowsHidden(0, [2], true);

    engine.movePayload(0, at(4, 4), engine.copyPayload(0, source), 0, source);
    // The hidden row was not part of the copy, so the move leaves it standing whole.
    expect(engine.getRawInput(0, 2, 1)).toBe('c');
    expect(engine.getRawInput(0, 2, 2)).toBe('d');
    const styles = engine.getSheets()[0].styles;
    expect(styles['2:1']?.bold).toBe(true);
    expect(styles['2:2']?.bold).toBe(true);
    // The shown row moved.
    expect(styles['1:1']).toBeUndefined();
    expect(engine.getRawInput(0, 4, 4)).toBe('a');
    engine.destroy();
  });

  it('empties nothing when the copy holds no visible row', () => {
    const { engine, source } = seeded(true);
    engine.setRowsHidden(0, [1, 2], true);
    const payload = engine.copyPayload(0, source);
    expect(payload.rows).toBe(0);

    engine.movePayload(0, at(4, 4), payload, 0, source);
    // Nothing moved, so nothing is emptied.
    expect(engine.getRawInput(0, 1, 1)).toBe('a');
    expect(engine.getSheets()[0].styles['1:1']?.bold).toBe(true);
    engine.destroy();
  });

  it('leaves the content and the look of the source standing when the landing is refused', () => {
    const { engine, source } = seeded(true);
    engine.mergeRange(0, block(4, 5, 4, 4));

    expect(() => engine.movePayload(0, at(4, 4), engine.copyPayload(0, source), 0, source)).toThrow();
    expect(rows(engine)).toEqual(['. a b', '. c d']);
    expect(engine.getSheets()[0].styles['1:1']?.bold).toBe(true);
    engine.destroy();
  });

  it('takes the cell of a row that was hidden after the cut, because the copy holds it', () => {
    const { engine, source } = seeded(true);
    const payload = engine.copyPayload(0, source);
    engine.setRowsHidden(0, [2], true);

    engine.movePayload(0, at(4, 4), payload, 0, source);
    // The copy was made while the row was shown, so the whole block moved: nothing of it
    // stays behind in the hidden row.
    expect(engine.getRawInput(0, 2, 1)).toBeFalsy();
    expect(engine.getRawInput(0, 2, 2)).toBeFalsy();
    expect(engine.getSheets()[0].styles['2:1']).toBeUndefined();
    expect(engine.getRawInput(0, 5, 4)).toBe('c');
    expect(engine.getSheets()[0].styles['5:5']?.bold).toBe(true);
    engine.destroy();
  });

  it('leaves the cell of a row that was hidden at the cut, when it is shown again before the paste', () => {
    const { engine, source } = seeded(true);
    engine.setRowsHidden(0, [2], true);
    const payload = engine.copyPayload(0, source);
    engine.setRowsHidden(0, [2], false);

    engine.movePayload(0, at(4, 4), payload, 0, source);
    // The copy never held the row: nothing of it moves, and nothing of it is lost.
    expect(engine.getRawInput(0, 2, 1)).toBe('c');
    expect(engine.getRawInput(0, 2, 2)).toBe('d');
    expect(engine.getSheets()[0].styles['2:1']?.bold).toBe(true);
    expect(engine.getRawInput(0, 4, 4)).toBe('a');
    expect(engine.getRawInput(0, 5, 4)).toBeFalsy();
    expect(engine.getSheets()[0].styles['1:1']).toBeUndefined();
    engine.destroy();
  });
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

describe('what a move leaves of the cells around it', () => {
  const cases: {
    name: string;
    cells: Record<string, string>;
    source: CellRange;
    target: CellBounds;
    after: Record<string, string>;
  }[] = [
    {
      name: 'a cell moves down its column',
      cells: { B1: 'top', B2: 'u', B3: 'v' },
      source: block(0, 0, 1, 1),
      target: at(4, 1),
      after: { B1: '.', B2: 'u', B3: 'v', B5: 'top' },
    },
    {
      name: 'a cell moves up its column',
      cells: { B5: 'top', B3: 'u', B4: 'v' },
      source: block(4, 4, 1, 1),
      target: at(0, 1),
      after: { B1: 'top', B3: 'u', B4: 'v', B5: '.' },
    },
    {
      name: 'a cell moves to the right',
      cells: { B2: 'top', C2: 'u', D2: 'v' },
      source: block(1, 1, 1, 1),
      target: at(1, 5),
      after: { B2: '.', C2: 'u', D2: 'v', F2: 'top' },
    },
    {
      name: 'a cell moves to the left',
      cells: { F2: 'top', C2: 'u', D2: 'v' },
      source: block(1, 1, 5, 5),
      target: at(1, 1),
      after: { B2: 'top', C2: 'u', D2: 'v', F2: '.' },
    },
    {
      name: 'a block moves down and to the right',
      cells: { B2: 'a', C2: 'b', B3: 'u', C3: 'v', B4: 'w' },
      source: block(1, 1, 1, 2),
      target: at(4, 4),
      after: { B2: '.', C2: '.', B3: 'u', C3: 'v', B4: 'w', E5: 'a', F5: 'b' },
    },
  ];

  it.each(cases)('leaves the cells between standing when $name', ({ cells, source, target, after }) => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Move');
    for (const [address, value] of Object.entries(cells)) {
      const [row, col] = place(address);
      engine.setCellInput(0, row, col, value);
    }
    engine.updateRangeStyle(0, block(0, 9, 0, 7), { bold: true });

    engine.movePayload(0, target, engine.copyPayload(0, source), 0, source);
    const addresses = Object.keys(after);
    // Only the source lost its cells; the look of the cells around the move stands too.
    expect(read(engine, addresses)).toBe(Object.values(after).join(' '));
    for (const address of addresses) {
      // An address that still holds something keeps or got the look: the cells around,
      // and the landing.
      if (after[address] === '.') continue;
      expect([address, engine.getSheets()[0].styles[place(address).join(':')]?.bold]).toEqual([
        address,
        true,
      ]);
    }
    engine.destroy();
  });
});

describe('a cut that lands on a selection wider than its block', () => {
  it('refuses to land, for a move is not a copy that repeats or trims itself', () => {
    const { engine, source } = seeded();
    const payload = engine.copyPayload(0, source);

    // The selection covers 4 × 4 cells and the cut writes 2 × 2: the move is refused
    // with the sentence the interface shows, the source stands, and nothing is written
    // into the selection.
    expect(() =>
      engine.movePayload(0, { minRow: 0, maxRow: 3, minCol: 2, maxCol: 5 }, payload, 0, source)
    ).toThrow(/own size/);
    expect(read(engine, ['B2', 'C2', 'B3', 'C3'])).toBe('a b c d');
    expect(read(engine, ['C1', 'F1', 'C4', 'F4'])).toBe('. . . .');
    engine.destroy();
  });

  it('leaves the heights of the rows where they are', () => {
    const { engine, source } = seeded();
    engine.setRowHeight(0, 1, 60);
    engine.setRowHeight(0, 4, 30);

    engine.movePayload(0, at(4, 4), engine.copyPayload(0, source), 0, source);
    // A move of cells does not move the rows themselves: the heights stay with their rows.
    expect(engine.getSheets()[0].rowHeights).toEqual({ 1: 60, 4: 30 });
    engine.undo();
    expect(engine.getSheets()[0].rowHeights).toEqual({ 1: 60, 4: 30 });
    engine.destroy();
  });
});
