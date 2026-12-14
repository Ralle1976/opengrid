import { describe, expect, it } from 'vitest';
import type { HyperFormula } from 'hyperformula';
import type { SheetBook } from './sheetBook';
import { WorkbookNames } from './workbookNames';
import { expressionsOf, idOf, localTo, nameLedger, namesOf } from './testFixtures';

describe('changing names', () => {
  it('carries the formulas along when a name is renamed, and back on undo', () => {
    const engine = nameLedger();
    const contextSheetId = idOf(engine);
    engine.names.define({ name: 'Total', expression: 'A1:A3', contextSheetId });
    engine.setCellInput(0, 3, 0, '=SUM(Total)');
    engine.setCellInput(1, 2, 0, '="Total"&Total');

    expect(engine.names.update({ name: 'Total' }, { name: 'Grand', expression: 'A1:A3', contextSheetId }).ok).toBe(
      true
    );
    expect([engine.getRawInput(0, 3, 0), engine.getRawInput(1, 2, 0)]).toEqual(['=SUM(Grand)', '="Total"&Grand']);
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe(6);

    engine.undo();
    expect(namesOf(engine)).toEqual(['Total']);
    expect([engine.getRawInput(0, 3, 0), engine.getRawInput(1, 2, 0)]).toEqual(['=SUM(Total)', '="Total"&Total']);
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe(6);
    engine.redo();
    expect(namesOf(engine)).toEqual(['Grand']);
    expect(engine.getRawInput(0, 3, 0)).toBe('=SUM(Grand)');
    engine.destroy();
  });

  it('leaves the formulas of a sheet alone where a name of the same letters is its own', () => {
    const engine = nameLedger();
    const contextSheetId = idOf(engine);
    engine.names.define({ name: 'Base', expression: 'A1:A3', contextSheetId });
    engine.names.define({
      name: 'Base',
      expression: 'A1:A2',
      contextSheetId: idOf(engine, 1),
      ...localTo(engine, 1),
    });
    engine.setCellInput(0, 3, 0, '=SUM(Base)');
    engine.setCellInput(1, 3, 0, '=SUM(Base)');

    engine.names.update({ name: 'Base' }, { name: 'Column', expression: 'A1:A3', contextSheetId });
    expect([engine.getRawInput(0, 3, 0), engine.getRawInput(1, 3, 0)]).toEqual(['=SUM(Column)', '=SUM(Base)']);
    expect([engine.getEvaluatedValue(0, 3, 0), engine.getEvaluatedValue(1, 3, 0)]).toEqual([6, 30]);
    engine.destroy();
  });

  it('changes what a name stands for, its comment and its case, and takes it back', () => {
    const engine = nameLedger();
    const contextSheetId = idOf(engine);
    engine.names.define({ name: 'total', expression: 'A1:A2', comment: 'first two', contextSheetId });
    engine.setCellInput(0, 3, 0, '=SUM(total)');

    expect(
      engine.names.update({ name: 'total' }, { name: 'Total', expression: 'A1:A3', comment: 'all', contextSheetId })
        .ok
    ).toBe(true);
    expect(engine.names.list()).toMatchObject([{ name: 'Total', expression: '=Sheet1!$A$1:$A$3', comment: 'all' }]);
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe(6);

    engine.undo();
    expect(engine.names.list()).toMatchObject([
      { name: 'total', expression: '=Sheet1!$A$1:$A$2', comment: 'first two' },
    ]);
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe(3);
    engine.destroy();
  });

  it('takes a name away, which breaks the cells that read it, and brings it back', () => {
    const engine = nameLedger();
    engine.names.define({ name: 'Rate', expression: '0.19', contextSheetId: idOf(engine) });
    engine.setCellInput(0, 3, 0, '=Rate*100');
    expect(engine.getEvaluatedValue(0, 3, 0)).toBeCloseTo(19);

    expect(engine.names.remove({ name: 'rate' }).ok).toBe(true);
    expect(namesOf(engine)).toEqual([]);
    expect(engine.getEvaluatedValue(0, 3, 0)).toMatchObject({ value: '#NAME?' });
    expect(engine.names.remove({ name: 'rate' })).toEqual({ ok: false, refused: 'name.missing' });
    expect(engine.names.update({ name: 'rate' }, { name: 'Rate', expression: '0.19' })).toEqual({
      ok: false,
      refused: 'name.missing',
    });

    engine.undo();
    expect(namesOf(engine)).toEqual(['Rate']);
    expect(engine.getEvaluatedValue(0, 3, 0)).toBeCloseTo(19);
    engine.redo();
    expect(namesOf(engine)).toEqual([]);
    engine.destroy();
  });

  it('counts the formulas that read a name, as the sheet they stand on reads it', () => {
    const engine = nameLedger();
    const contextSheetId = idOf(engine);
    engine.names.define({ name: 'Rate', expression: '0.19', contextSheetId });
    engine.names.define({ name: 'Base', expression: 'A1:A2', contextSheetId: idOf(engine, 1), ...localTo(engine, 1) });
    engine.names.define({ name: 'Base', expression: 'A1:A3', contextSheetId });
    engine.setCellInput(0, 3, 0, '=Rate*100');
    engine.setCellInput(1, 3, 0, '=RATE*100');
    // A string that spells a name reads nothing.
    engine.setCellInput(0, 5, 0, '="Rate"');
    engine.setCellInput(1, 4, 0, '=SUM(Base)');
    engine.setCellInput(0, 4, 0, '=SUM(Base)');

    expect(engine.names.readers({ name: 'rate' })).toBe(2);
    // The second sheet reads the name that is its own, and not the one of the workbook.
    expect(engine.names.readers({ name: 'Base' })).toBe(1);
    expect(engine.names.readers({ name: 'Base', sheetId: idOf(engine, 1) })).toBe(1);
    expect(engine.names.readers({ name: 'Missing' })).toBe(0);
    engine.destroy();
  });

  it('follows the rows a sheet gains and the name a sheet gets, as steps of the history', () => {
    const engine = nameLedger();
    engine.names.define({ name: 'Total', expression: 'A1:A3', contextSheetId: idOf(engine) });
    engine.names.define({ name: 'Base', expression: 'A1', contextSheetId: idOf(engine, 1), ...localTo(engine, 1) });

    engine.insertRows(0, 1, 1);
    expect(expressionsOf(engine)).toEqual(['=Sheet1!$A$1:$A$4', '=Sheet2!$A$1']);
    engine.undo();
    expect(expressionsOf(engine)).toEqual(['=Sheet1!$A$1:$A$3', '=Sheet2!$A$1']);
    engine.renameSheet(0, 'Ledger');
    expect(expressionsOf(engine)).toEqual(['=Ledger!$A$1:$A$3', '=Sheet2!$A$1']);
    engine.undo();
    expect(namesOf(engine)).toEqual(['Total', 'Base']);

    engine.deleteSheet(1);
    expect(namesOf(engine)).toEqual(['Total']);
    engine.undo();
    expect(namesOf(engine)).toEqual(['Total', 'Base']);
    expect(expressionsOf(engine)).toEqual(['=Sheet1!$A$1:$A$3', '=Sheet2!$A$1']);
    engine.destroy();
  });

  it('carries only the formulas of its own sheet along when a sheet renames its name', () => {
    const engine = nameLedger();
    const contextSheetId = idOf(engine, 1);
    const second = localTo(engine, 1);
    engine.names.define({ name: 'Base', expression: 'A1', contextSheetId, ...second });
    engine.setCellInput(1, 2, 0, '=Base');
    engine.setCellInput(0, 2, 0, '=Base');

    expect(
      engine.names.update({ name: 'Base', ...second }, { name: 'Floor', expression: 'A1', contextSheetId, ...second })
        .ok
    ).toBe(true);
    expect([engine.getRawInput(0, 2, 0), engine.getRawInput(1, 2, 0)]).toEqual(['=Base', '=Floor']);
    engine.undo();
    expect([engine.getRawInput(0, 2, 0), engine.getRawInput(1, 2, 0)]).toEqual(['=Base', '=Base']);
    engine.destroy();
  });

  it('moves a name from a sheet to the workbook, and the other way', () => {
    const engine = nameLedger();
    const contextSheetId = idOf(engine);
    engine.names.define({
      name: 'Base',
      expression: 'A1:A2',
      contextSheetId: idOf(engine, 1),
      ...localTo(engine, 1),
    });
    engine.setCellInput(0, 0, 1, '=SUM(Base)');
    engine.setCellInput(1, 0, 1, '=SUM(Base)');
    // The first sheet has no name of these letters to read.
    expect([engine.getEvaluatedValue(0, 0, 1), engine.getEvaluatedValue(1, 0, 1)]).toMatchObject([
      { value: '#NAME?' },
      30,
    ]);

    expect(
      engine.names.update({ name: 'Base', ...localTo(engine, 1) }, { name: 'Base', expression: 'A1:A3', contextSheetId })
        .ok
    ).toBe(true);
    expect(engine.names.list()).toMatchObject([{ name: 'Base', sheetIndex: undefined, expression: '=Sheet1!$A$1:$A$3' }]);
    expect([engine.getRawInput(0, 0, 1), engine.getRawInput(1, 0, 1)]).toEqual(['=SUM(Base)', '=SUM(Base)']);
    expect([engine.getEvaluatedValue(0, 0, 1), engine.getEvaluatedValue(1, 0, 1)]).toEqual([6, 6]);

    expect(
      engine.names.update({ name: 'Base' }, { name: 'Base', expression: 'A1', contextSheetId, ...localTo(engine) }).ok
    ).toBe(true);
    expect(engine.names.list()).toMatchObject([{ name: 'Base', sheetIndex: 0, expression: '=Sheet1!$A$1' }]);
    // Now it is the second sheet that has nothing to read.
    expect([engine.getEvaluatedValue(0, 0, 1), engine.getEvaluatedValue(1, 0, 1)]).toMatchObject([1, { value: '#NAME?' }]);
    engine.undo();
    expect(engine.names.list()).toMatchObject([{ name: 'Base', sheetIndex: undefined }]);
    engine.destroy();
  });

  it('does not pass an error off as a refusal once the names have changed', () => {
    const engine = nameLedger();
    const inner = engine as unknown as { hf: HyperFormula; book: SheetBook };
    let failing = false;
    const names = new WorkbookNames({
      hf: () => inner.hf,
      book: inner.book,
      locale: () => 'en',
      record: (_scope, mutate) => {
        mutate();
        // The way a history fails that has nothing to do with the name: after the change was made.
        if (failing) throw new Error('the history could not take the step');
      },
    });
    const contextSheetId = idOf(engine);
    expect(names.define({ name: 'Tax', expression: '0.19', contextSheetId }).ok).toBe(true);

    failing = true;
    expect(() => names.define({ name: 'Net', expression: '=Tax*2', contextSheetId })).toThrow(
      'the history could not take the step'
    );
    expect(names.list().map((name) => name.name)).toEqual(['Net', 'Tax']);
    engine.destroy();
  });
});
