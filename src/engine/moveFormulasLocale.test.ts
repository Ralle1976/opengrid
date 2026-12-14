import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';
import type { CellBounds, CellRange } from '../types/grid';

const at = (row: number, col: number): CellBounds => ({ minRow: row, minCol: col, maxRow: row, maxCol: col });
const block = (minRow: number, maxRow: number, minCol: number, maxCol: number): CellRange => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});

describe('a move under the German interface', () => {
  it('follows the cells and keeps the functions German on screen', () => {
    const engine = new WorkbookEngine('de');
    engine.initEmpty('Q1');
    engine.setCellInput(0, 0, 0, '1');
    engine.setCellInput(0, 1, 0, '2');
    engine.setCellInput(0, 2, 0, '=SUMME(A1:A2)');
    engine.setCellInput(0, 3, 0, '=SUMME(Q1!A1:A2)');
    const source = block(0, 1, 0, 0);
    engine.movePayload(0, at(4, 2), engine.copyPayload(0, source), 0, source);
    // Both totals followed the block, and the German spelling survives the rewrite - with
    // and without a sheet name in the formula, which are two ways through the rewriter.
    expect(engine.getRawInput(0, 2, 0)).toBe('=SUM(C5:C6)');
    expect(engine.getRawInput(0, 3, 0)).toBe('=SUM(C5:C6)');
    expect(engine.getDisplayInput(0, 2, 0, 'de')).toBe('=SUMME(C5:C6)');
    expect(engine.getDisplayInput(0, 3, 0, 'de')).toBe('=SUMME(C5:C6)');
    expect(engine.cellDisplay(0, 2, 0)).toBe('3');
    engine.undo();
    expect(engine.getDisplayInput(0, 2, 0, 'de')).toBe('=SUMME(A1:A2)');
    engine.destroy();
  });

  it('carries a formula to another sheet and keeps its German spelling on screen', () => {
    const engine = new WorkbookEngine('de');
    engine.initEmpty('Tabelle1');
    engine.setCellInput(0, 0, 0, '4');
    engine.setCellInput(0, 8, 0, '4');
    engine.setCellInput(0, 0, 1, '=SUMME(A9;1)');
    engine.addSheet();
    const source = block(0, 0, 0, 1);
    engine.movePayload(1, at(2, 2), engine.copyPayload(0, source), 0, source);
    // The formula left its sheet, so it names the sheet it left in front of the read it
    // keeps; what it read inside the block it reads bare at the landing (nothing here).
    // The block A1:B1 lands on C3:D3: the value on C3, the formula on D3.
    expect(engine.getRawInput(1, 2, 3)).toBe('=SUM(Tabelle1!A9,1)');
    expect(engine.getDisplayInput(1, 2, 3, 'de')).toBe('=SUMME(Tabelle1!A9;1)');
    expect(engine.cellDisplay(1, 2, 3)).toBe('5');
    engine.undo();
    expect(engine.getDisplayInput(1, 2, 3, 'de')).toBe('');
    expect(engine.getRawInput(0, 0, 1)).toBe('=SUM(A9,1)');
    engine.destroy();
  });
});
