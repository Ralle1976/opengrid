import { describe, expect, it } from 'vitest';
import type { SortKey } from './sort';
import { WorkbookEngine } from './workbookEngine';
import type { CellRange } from '../types/grid';

const block = (minRow: number, maxRow: number, minCol: number, maxCol: number): CellRange => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});

/** A sheet that holds `a b` in `B2:C2` and `c d` in `B3:C3`, both rows bold. */
function seeded(): { engine: WorkbookEngine; source: CellRange } {
  const engine = new WorkbookEngine();
  engine.initEmpty('Cut');
  engine.setCellInput(0, 1, 1, 'a');
  engine.setCellInput(0, 1, 2, 'b');
  engine.setCellInput(0, 2, 1, 'c');
  engine.setCellInput(0, 2, 2, 'd');
  const source = block(1, 2, 1, 2);
  engine.updateRangeStyle(0, source, { bold: true });
  return { engine, source };
}

describe('whether the source of a cut still holds what was cut', () => {
  it('holds it while nothing touched the source, through a change elsewhere', () => {
    const { engine, source } = seeded();
    const cut = engine.copyPayload(0, source);

    expect(engine.sourceHoldsCopy(0, source, cut)).toBe(true);
    engine.setCellInput(0, 9, 9, 'elsewhere');
    engine.updateRangeStyle(0, block(9, 9, 9, 9), { italic: true });
    expect(engine.sourceHoldsCopy(0, source, cut)).toBe(true);
    engine.destroy();
  });

  it('holds it while the sheet shows other rows, because it reads the cells by their address', () => {
    // A row hidden after the cut.
    const { engine, source } = seeded();
    const whole = engine.copyPayload(0, source);
    engine.setRowsHidden(0, [2], true);
    expect(engine.sourceHoldsCopy(0, source, whole)).toBe(true);
    engine.destroy();

    // A row hidden at the cut and shown again before the paste.
    const again = seeded();
    again.engine.setRowsHidden(0, [2], true);
    const half = again.engine.copyPayload(0, again.source);
    again.engine.setRowsHidden(0, [2], false);
    expect(again.engine.sourceHoldsCopy(0, again.source, half)).toBe(true);
    again.engine.destroy();
  });

  it('no longer holds it when a cell of the source was written to', () => {
    const { engine, source } = seeded();
    const cut = engine.copyPayload(0, source);

    engine.setCellInput(0, 1, 1, 'changed');
    expect(engine.sourceHoldsCopy(0, source, cut)).toBe(false);
    engine.destroy();
  });

  it('no longer holds it when the look of a cell of the source changed', () => {
    const { engine, source } = seeded();
    const cut = engine.copyPayload(0, source);

    engine.updateRangeStyle(0, block(2, 2, 2, 2), { italic: true });
    expect(engine.sourceHoldsCopy(0, source, cut)).toBe(false);
    engine.destroy();
  });

  it('no longer holds it when other cells were sorted under the cut', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Cut');
    engine.setCellInput(0, 1, 1, 'c');
    engine.setCellInput(0, 2, 1, 'a');
    engine.setCellInput(0, 3, 1, 'b');
    const source = block(1, 2, 1, 1);
    const cut = engine.copyPayload(0, source);
    const ascending: SortKey[] = [{ by: 1, direction: 'asc' }];

    engine.sortRange(0, block(1, 3, 1, 1), ascending, false);
    expect([engine.getRawInput(0, 1, 1), engine.getRawInput(0, 2, 1)]).toEqual(['a', 'b']);
    expect(engine.sourceHoldsCopy(0, source, cut)).toBe(false);
    engine.destroy();
  });

  it('no longer holds it when rows were inserted or deleted over the source', () => {
    const { engine, source } = seeded();
    const cut = engine.copyPayload(0, source);

    engine.insertRows(0, 0);
    expect(engine.sourceHoldsCopy(0, source, cut)).toBe(false);
    engine.undo();
    engine.deleteRows(0, 0);
    expect(engine.sourceHoldsCopy(0, source, cut)).toBe(false);
    engine.destroy();
  });

  it('does not hold it on a sheet that is gone', () => {
    const { engine, source } = seeded();
    expect(engine.sourceHoldsCopy(5, source, engine.copyPayload(0, source))).toBe(false);
    engine.destroy();
  });
});
