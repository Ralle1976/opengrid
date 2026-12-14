import { describe, expect, it } from 'vitest';
import { ORIGIN, restoreSnapshot, snapshotOfWorkbook } from '../hooks/sessionRestore';
import type { CellRange } from '../types/grid';
import { WorkbookEngine } from './workbookEngine';
import { idOf, localTo, nameLedger } from './testFixtures';

const cursor = { activeSheetIndex: 0, activeCell: ORIGIN, selection: { start: ORIGIN, end: ORIGIN } as CellRange };

describe('the names survive a saved session', () => {
  it('brings the names of the workbook and of a sheet back, and the formulas still read them', () => {
    const engine = nameLedger();
    engine.names.define({ name: 'Rate', expression: '0.19', comment: 'VAT', contextSheetId: idOf(engine) });
    engine.names.define({
      name: 'Base',
      expression: 'A1:A2',
      contextSheetId: idOf(engine, 1),
      ...localTo(engine, 1),
    });
    engine.setCellInput(1, 3, 0, '=SUM(Base)*Rate');
    const snapshot = snapshotOfWorkbook(engine, cursor);
    expect(snapshot.definedNames).toEqual([
      { name: 'Rate', expression: '=0.19', comment: 'VAT' },
      { name: 'Base', expression: '=Sheet2!$A$1:$A$2', sheetIndex: 1 },
    ]);

    const reopened = new WorkbookEngine();
    restoreSnapshot(reopened, snapshot);
    expect(reopened.names.list()).toMatchObject([
      { name: 'Rate', expression: '=0.19', comment: 'VAT', sheetIndex: undefined, value: '0.19' },
      { name: 'Base', expression: '=Sheet2!$A$1:$A$2', sheetIndex: 1, refersTo: { sheetIndex: 1 } },
    ]);
    expect(reopened.getEvaluatedValue(1, 3, 0)).toBeCloseTo(5.7);
    // Loading is the first entry of the new history, not a step to take back.
    expect(reopened.canUndo()).toBe(false);
    engine.destroy();
    reopened.destroy();
  });

  it('writes no names into the copy of a workbook that has none, and opens a copy from before names', () => {
    const engine = nameLedger();
    expect(snapshotOfWorkbook(engine, cursor).definedNames).toBeUndefined();

    const snapshot = snapshotOfWorkbook(engine, cursor);
    delete snapshot.definedNames;
    const reopened = new WorkbookEngine();
    restoreSnapshot(reopened, snapshot);
    expect(reopened.names.list()).toEqual([]);
    engine.destroy();
    reopened.destroy();
  });

  it('leaves out a name a damaged copy tells of, and keeps the sheets', () => {
    const engine = nameLedger();
    const snapshot = snapshotOfWorkbook(engine, cursor);
    // Typed as it is for the test: a copy may hold anything where a name should be.
    snapshot.definedNames = [
      { name: 'Gone', expression: 'Sheet2!A1', sheetIndex: 9 },
      { name: 'Broken', expression: '=SUM(' },
      { name: 'A1', expression: 'Sheet1!A1' },
      null,
      { name: 5 },
    ] as unknown as typeof snapshot.definedNames;

    const reopened = new WorkbookEngine();
    const view = restoreSnapshot(reopened, snapshot);
    expect(view.sheets.map((sheet) => sheet.name)).toEqual(['Sheet1', 'Sheet2']);
    expect(reopened.names.list()).toEqual([]);
    engine.destroy();
    reopened.destroy();
  });
});
