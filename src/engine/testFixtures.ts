import { WorkbookEngine } from './workbookEngine';

/** A workbook of two sheets, so that the tests of names can tell the sheets apart. */
export function nameLedger(): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.loadSheets([
    { name: 'Sheet1', data: [[1], [2], [3]] },
    { name: 'Sheet2', data: [[10], [20]] },
  ]);
  return engine;
}

export const idOf = (engine: WorkbookEngine, index = 0): string => engine.getSheets()[index].id;

export const localTo = (engine: WorkbookEngine, index = 0): { sheetId: string } => ({
  sheetId: idOf(engine, index),
});

export const expressionsOf = (engine: WorkbookEngine): string[] =>
  engine.names.list().map((name) => name.expression);

export const namesOf = (engine: WorkbookEngine): string[] => engine.names.list().map((name) => name.name);
