import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';
import type { CellBounds, CellRange } from '../types/grid';

const at = (row: number, col: number): CellBounds => ({ minRow: row, minCol: col, maxRow: row, maxCol: col });
const block = (minRow: number, maxRow: number, minCol: number, maxCol: number): CellRange => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});

/** Where an address like `B3` lies: its row and its column, counted from A1. */
const place = (address: string): [number, number] => [Number(address.slice(1)) - 1, address.charCodeAt(0) - 65];

/** What the cells of the first sheet hold at the given addresses; an empty cell is a dot. */
const read = (engine: WorkbookEngine, addresses: string[]) =>
  addresses
    .map((address) => {
      const [row, col] = place(address);
      return String(engine.getRawInput(0, row, col) || '.');
    })
    .join(' ');

/** What a cell of a sheet draws; an empty cell is a dot. */
const shown = (engine: WorkbookEngine, sheetIndex: number, address: string) => {
  const [row, col] = place(address);
  return engine.cellDisplay(sheetIndex, row, col) || '.';
};

describe('a move on a sheet with a name that needs a second look', () => {
  it('reads a sheet named like an address as a sheet, and moves the cells behind its name', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Q1');
    engine.setCellInput(0, 0, 0, '1');
    engine.setCellInput(0, 0, 1, '2');
    engine.setCellInput(0, 1, 0, '3');
    engine.setCellInput(0, 1, 1, '4');
    engine.setCellInput(0, 0, 3, '=SUM(Q1!A1:B2)');
    engine.setCellInput(0, 0, 4, '=Q1!A1+Q1!B2');
    const source = block(0, 1, 0, 1);
    engine.movePayload(0, at(4, 4), engine.copyPayload(0, source), 0, source);
    // The Q1 is the sheet's name and not a cell: the block behind it travelled, and the
    // formulas that stayed read where it stands now.
    expect(read(engine, ['D1', 'E1'])).toBe('=SUM(E5:F6) =E5+F6');
    expect(shown(engine, 0, 'D1')).toBe('10');
    expect(shown(engine, 0, 'E1')).toBe('5');
    engine.undo();
    expect(read(engine, ['D1', 'E1', 'E5'])).toBe('=SUM(Q1!A1:B2) =Q1!A1+Q1!B2 .');
    engine.destroy();
  });

  it('reads a sheet named in other letters than the ASCII ones', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Übersicht');
    engine.setCellInput(0, 0, 0, '7');
    engine.setCellInput(0, 0, 1, '=Übersicht!A1');
    engine.setCellInput(0, 0, 2, '=Übersicht!B1');
    const source = block(0, 0, 0, 1);
    engine.movePayload(0, at(4, 4), engine.copyPayload(0, source), 0, source);
    // The moved formula reads the cell it travelled with where it stands now; the formula
    // that stayed reads the moved cell. Both are written bare, as the sheet is their own.
    expect(read(engine, ['A1', 'B1', 'C1', 'E5', 'F5'])).toBe('. . =F5 7 =E5');
    expect(shown(engine, 0, 'C1')).toBe('7');
    expect(shown(engine, 0, 'F5')).toBe('7');
    engine.undo();
    expect(read(engine, ['A1', 'B1', 'C1', 'E5'])).toBe('7 =Übersicht!A1 =Übersicht!B1 .');
    engine.destroy();
  });

  it('lets a reader elsewhere follow onto its own sheet, and names the sheet a moved formula left', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Q1');
    engine.setCellInput(0, 0, 0, '7');
    engine.setCellInput(0, 0, 1, '=$C$1');
    engine.setCellInput(0, 0, 2, '9');
    engine.addSheet();
    engine.setCellInput(1, 0, 2, '=Q1!A1');
    const source = block(0, 0, 0, 1);
    engine.movePayload(1, at(0, 0), engine.copyPayload(0, source), 0, source);
    // The reader on the second sheet now reads a cell of its own sheet; the moved formula
    // names the sheet it left in front of the absolute read it kept, dollars and all.
    expect(engine.getRawInput(1, 0, 2)).toBe('=A1');
    expect(engine.getRawInput(1, 0, 1)).toBe('=Q1!$C$1');
    expect(shown(engine, 1, 'C1')).toBe('7');
    expect(shown(engine, 1, 'B1')).toBe('9');
    expect(read(engine, ['A1', 'B1', 'C1'])).toBe('. . 9');
    engine.destroy();
  });

  it('writes a sheet whose name needs quotes that way, wherever a move makes it name the sheet', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Budget.2025');
    engine.setCellInput(0, 0, 0, '7');
    engine.setCellInput(0, 0, 1, '=$C$1');
    engine.setCellInput(0, 0, 2, '9');
    engine.addSheet();
    engine.addSheet();
    engine.setCellInput(1, 0, 2, '=Budget.2025!A1');
    engine.setCellInput(2, 0, 0, '=Budget.2025!A1');
    const source = block(0, 0, 0, 1);
    engine.movePayload(1, at(0, 0), engine.copyPayload(0, source), 0, source);
    // The formula the move carried names the sheet it left for the read it kept; the
    // formulas that stayed read the landing - bare on it, named elsewhere.
    expect(engine.getRawInput(1, 0, 1)).toBe("='Budget.2025'!$C$1");
    expect(engine.getRawInput(1, 0, 2)).toBe('=A1');
    expect(engine.getRawInput(2, 0, 0)).toBe('=Sheet2!A1');
    expect(shown(engine, 1, 'B1')).toBe('9');
    expect(shown(engine, 1, 'C1')).toBe('7');
    expect(shown(engine, 2, 'A1')).toBe('7');
    engine.destroy();
  });

  it('lets a formula follow a cell off a sheet whose name is made of digits', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('2025');
    engine.setCellInput(0, 0, 0, '7');
    engine.setCellInput(0, 0, 1, '=$C$1');
    engine.setCellInput(0, 0, 2, '9');
    engine.addSheet();
    engine.setCellInput(1, 0, 2, "='2025'!A1");
    const source = block(0, 0, 0, 1);
    engine.movePayload(1, at(0, 0), engine.copyPayload(0, source), 0, source);
    // The engine hands the name of the sheet back without its quotes; the move reads
    // it the way the workbook stores it, and so finds the cell the formula named.
    expect(engine.getRawInput(1, 0, 2)).toBe('=A1');
    expect(engine.getRawInput(1, 0, 1)).toBe("='2025'!$C$1");
    expect(shown(engine, 1, 'C1')).toBe('7');
    expect(shown(engine, 1, 'B1')).toBe('9');
    engine.destroy();
  });

  it('reads a name that holds a dot and a digit, and writes it in quotes', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Q1.2025');
    engine.setCellInput(0, 0, 0, '7');
    engine.setCellInput(0, 0, 1, '=$C$1');
    engine.setCellInput(0, 0, 2, '9');
    engine.addSheet();
    engine.addSheet();
    engine.setCellInput(1, 0, 2, "='Q1.2025'!A1");
    engine.setCellInput(2, 0, 0, "='Q1.2025'!A1");
    const source = block(0, 0, 0, 1);
    engine.movePayload(1, at(0, 0), engine.copyPayload(0, source), 0, source);
    // A dot in a bare name is read by neither the engine nor the rewriter, so the name
    // keeps its quotes everywhere a move makes the formula write it.
    expect(engine.getRawInput(1, 0, 1)).toBe("='Q1.2025'!$C$1");
    expect(engine.getRawInput(1, 0, 2)).toBe('=A1');
    expect(engine.getRawInput(2, 0, 0)).toBe('=Sheet2!A1');
    expect(shown(engine, 1, 'C1')).toBe('7');
    expect(shown(engine, 2, 'A1')).toBe('7');
    engine.destroy();
  });

  it('reads a name with a space and an apostrophe, and keeps the doubled quote', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty("It's 2025");
    engine.setCellInput(0, 0, 0, '7');
    engine.setCellInput(0, 0, 1, '=$C$1');
    engine.setCellInput(0, 0, 2, '9');
    engine.addSheet();
    engine.addSheet();
    engine.setCellInput(1, 0, 2, "='It''s 2025'!A1");
    engine.setCellInput(2, 0, 0, "='It''s 2025'!A1");
    const source = block(0, 0, 0, 1);
    engine.movePayload(1, at(0, 0), engine.copyPayload(0, source), 0, source);
    // The apostrophe of the name is escaped by doubling it, and the move writes it so.
    expect(engine.getRawInput(1, 0, 1)).toBe("='It''s 2025'!$C$1");
    expect(engine.getRawInput(1, 0, 2)).toBe('=A1');
    expect(engine.getRawInput(2, 0, 0)).toBe('=Sheet2!A1');
    expect(shown(engine, 1, 'C1')).toBe('7');
    expect(shown(engine, 2, 'A1')).toBe('7');
    engine.destroy();
  });
});
