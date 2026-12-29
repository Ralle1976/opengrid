import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';
import type { CellBounds, CellRange, RawCellValue } from '../types/grid';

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
const read = (engine: WorkbookEngine, sheetIndex: number, addresses: string[]) =>
  addresses
    .map((address) => {
      const [row, col] = place(address);
      return String(engine.getRawInput(sheetIndex, row, col) || '.');
    })
    .join(' ');

/** What the cells evaluate to; a broken formula names its error, an empty cell is a dot. */
const values = (engine: WorkbookEngine, sheetIndex: number, addresses: string[]) =>
  addresses
    .join(' ')
    ? addresses
        .map((address) => {
          const [row, col] = place(address);
          const value = engine.getEvaluatedValue(sheetIndex, row, col);
          const shown = typeof value === 'object' && value !== null ? value.value : value;
          return String(shown ?? '.');
        })
        .join(' ')
    : '';

/** An engine that holds the given cells, written by their addresses. */
function seeded(cells: Record<string, string>): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.initEmpty('Move');
  for (const [address, content] of Object.entries(cells)) {
    const [row, col] = place(address);
    engine.setCellInput(0, row, col, content);
  }
  return engine;
}

describe('the formulas around a move that read it', () => {
  it('follows the cell it read, whatever the reference was fixed with', () => {
    const engine = seeded({ A1: '7', C1: '=A1', D1: '=$A$1' });
    const source = block(0, 0, 0, 0);

    engine.movePayload(0, at(0, 4), engine.copyPayload(0, source), 0, source);
    expect(read(engine, 0, ['A1', 'C1', 'D1', 'E1'])).toBe('. =E1 =$E$1 7');
    // The bystander reads the cell where it stands now, so its value came along too.
    expect(values(engine, 0, ['C1', 'E1'])).toBe('7 7');

    engine.undo();
    expect(read(engine, 0, ['A1', 'C1', 'D1', 'E1'])).toBe('7 =A1 =$A$1 .');
    engine.destroy();
  });

  it('moves a range endpoint alone and reads the rest smaller address first', () => {
    const engine = seeded({ A1: '1', A2: '2', A3: '3', C1: '=SUM(A1:A3)' });
    const source = block(0, 1, 0, 0);

    engine.movePayload(0, at(4, 4), engine.copyPayload(0, source), 0, source);
    expect(read(engine, 0, ['A1', 'A2', 'A3', 'E5', 'E6', 'C1'])).toBe('. . 3 1 2 =SUM(A3:E5)');
    engine.destroy();
  });

  it('moves a range that crossed the landing whole, endpoints together', () => {
    const engine = seeded({ A1: '1', A2: '2', C1: '=SUM(A1:A2)' });
    const source = block(0, 1, 0, 0);

    engine.movePayload(0, at(4, 4), engine.copyPayload(0, source), 0, source);
    expect(read(engine, 0, ['C1', 'E5', 'E6'])).toBe('=SUM(E5:E6) 1 2');
    engine.destroy();
  });

  it('writes over the formula that read the move when the landing lands on it', () => {
    const engine = seeded({ A1: '7', C1: '=A1' });
    const source = block(0, 0, 0, 0);

    engine.movePayload(0, at(0, 2), engine.copyPayload(0, source), 0, source);
    // The landing wrote the value where the formula stood; the formula is gone.
    expect(read(engine, 0, ['A1', 'C1'])).toBe('. 7');
    engine.undo();
    expect(read(engine, 0, ['A1', 'C1'])).toBe('7 =A1');
    engine.destroy();
  });

  it('leaves a formula that reads nothing that moved standing', () => {
    const engine = seeded({ A1: '7', C1: '=B9' });
    const source = block(0, 0, 0, 0);

    engine.movePayload(0, at(0, 4), engine.copyPayload(0, source), 0, source);
    expect(read(engine, 0, ['C1'])).toBe('=B9');
    engine.destroy();
  });

  it('takes a bystander on another sheet along, in the same one step', () => {
    const engine = seeded({ A1: '7', C1: '=A1' });
    engine.addSheet();
    engine.renameSheet(1, 'There');
    engine.setCellInput(1, 0, 2, '=Move!A1');
    const source = block(0, 0, 0, 0);

    engine.movePayload(0, at(0, 4), engine.copyPayload(0, source), 0, source);
    expect(read(engine, 1, ['C1'])).toBe('=Move!E1');
    expect(read(engine, 0, ['A1', 'E1'])).toBe('. 7');

    engine.undo();
    expect(read(engine, 1, ['C1'])).toBe('=Move!A1');
    expect(read(engine, 0, ['A1', 'E1'])).toBe('7 .');
    engine.destroy();
  });

  it('takes its bystander over the sheets when the move itself crosses them', () => {
    const engine = seeded({ A1: '5', C1: '=A1' });
    engine.addSheet();
    engine.renameSheet(1, 'There');
    const source = block(0, 0, 0, 0);

    engine.movePayload(1, at(0, 0), engine.copyPayload(0, source), 0, source);
    expect(read(engine, 0, ['A1', 'C1'])).toBe('. =There!A1');
    expect(read(engine, 1, ['A1'])).toBe('5');

    engine.undo();
    expect(read(engine, 0, ['A1', 'C1'])).toBe('5 =A1');
    expect(read(engine, 1, ['A1'])).toBe('.');
    engine.destroy();
  });

  it('shows a circular read instead of refusing the move', () => {
    const engine = seeded({ A1: '=D1', B1: '5', D1: '=C1' });
    const source = block(0, 0, 0, 0);

    engine.movePayload(0, at(0, 2), engine.copyPayload(0, source), 0, source);
    // The formula kept the read it had and arrived at C1 reading D1, and D1 reads C1:
    // a cycle. The move stands and shows the error, the way a typed formula does.
    expect(read(engine, 0, ['A1', 'C1', 'D1'])).toBe('. =D1 =C1');
    expect(values(engine, 0, ['C1', 'D1'])).toBe('#CYCLE! #CYCLE!');

    engine.undo();
    expect(read(engine, 0, ['A1', 'B1', 'C1', 'D1'])).toBe('=D1 5 . =C1');
    engine.destroy();
  });

  it('moves the look alone and follows no readable cell', () => {
    const engine = seeded({ A1: '7', C1: '=A1' });
    engine.updateRangeStyle(0, block(0, 0, 0, 0), { bold: true });
    const source = block(0, 0, 0, 0);

    engine.movePayload(0, at(0, 4), engine.copyPayload(0, source), 0, source, {
      mode: 'formats',
      transpose: false,
    });
    // The look travelled, no readable cell did: the bystander keeps reading the place.
    expect(read(engine, 0, ['A1', 'C1', 'E1'])).toBe('. =A1 .');
    expect(engine.getSheets()[0].styles['0:4']?.bold).toBe(true);
    engine.destroy();
  });
});

describe('a range that names its sheet', () => {
  const seededBook = (sheets: Array<[string, RawCellValue[][]]>) => {
    const engine = new WorkbookEngine();
    engine.loadSheets(sheets.map(([name, data]) => ({ name, data })));
    return engine;
  };

  it('keeps the name in front of its first endpoint when the last one moves', () => {
    const engine = seededBook([
      ['Sheet1', [[1, 2], [3, 4]]],
      ['Sheet2', [['=SUM(Sheet1!A1:B2)']]],
    ]);
    engine.movePayload(0, at(2, 2), engine.copyPayload(0, block(1, 1, 1, 1)), 0, block(1, 1, 1, 1));
    expect(read(engine, 1, ['A1'])).toBe('=SUM(Sheet1!A1:C3)');
    expect(values(engine, 1, ['A1'])).toBe('10');
    engine.destroy();
  });

  it('carries the name when both endpoints land on another sheet, in front of the first endpoint only', () => {
    const engine = seededBook([
      ['Sheet1', [[1, 2], [3, 4]]],
      ['Sheet3', [[null, null], [null, null]]],
      ['Sheet2', [['=SUM(Sheet1!A1:B2)']]],
    ]);
    engine.movePayload(1, at(0, 0), engine.copyPayload(0, block(0, 1, 0, 1)), 0, block(0, 1, 0, 1));
    expect(read(engine, 2, ['A1'])).toBe('=SUM(Sheet3!A1:B2)');
    expect(values(engine, 2, ['A1'])).toBe('10');
    engine.destroy();
  });

  it('reads a range on the sheet of the move the same way, endpoints that cross included', () => {
    const engine = seededBook([
      ['Sheet1', [[1, 2], [3, 4], ['=SUM(A1:B2)']]],
      ['Sheet2', [['=SUM(Sheet1!A1:B2)']]],
    ]);
    engine.movePayload(0, at(3, 3), engine.copyPayload(0, block(0, 0, 0, 0)), 0, block(0, 0, 0, 0));
    // A1 went to D4: the range reads B2 to D4 now, on the sheet of the formula and named from the other one.
    expect(read(engine, 0, ['A3'])).toBe('=SUM(B2:D4)');
    expect(read(engine, 1, ['A1'])).toBe('=SUM(Sheet1!B2:D4)');
    expect(values(engine, 0, ['A3'])).toBe('5');
    engine.destroy();
  });
});
