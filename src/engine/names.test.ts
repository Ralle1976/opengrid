import { describe, expect, it } from 'vitest';
import {
  NamedExpressionNameIsAlreadyTakenError,
  NamedExpressionNameIsInvalidError,
  NoRelativeAddressesAllowedError,
} from 'hyperformula';
import type { NameInput, NameRefusal } from './nameRules';
import { refusalOf } from './names';
import { WorkbookEngine } from './workbookEngine';
import { expressionsOf, idOf, localTo, nameLedger, namesOf } from './testFixtures';

describe('defined names', () => {
  it('gives cells and a value a name, and formulas read them', () => {
    const engine = nameLedger();
    const contextSheetId = idOf(engine);
    expect(engine.names.define({ name: 'Rate', expression: '0.19', comment: 'VAT', contextSheetId }).ok).toBe(true);
    expect(engine.names.define({ name: 'Total', expression: 'A1:A3', contextSheetId }).ok).toBe(true);
    engine.setCellInput(0, 3, 0, '=SUM(Total)*Rate');

    expect(engine.getEvaluatedValue(0, 3, 0)).toBeCloseTo(1.14);
    const [rate, total] = engine.names.list();
    expect(rate).toMatchObject({
      name: 'Rate',
      expression: '=0.19',
      comment: 'VAT',
      value: '0.19',
      sheetIndex: undefined,
      refersTo: undefined,
    });
    expect(total).toMatchObject({ name: 'Total', expression: '=Sheet1!$A$1:$A$3', value: '', sheetIndex: undefined });
    expect(total.refersTo).toEqual({
      sheetIndex: 0,
      range: { start: { row: 0, col: 0 }, end: { row: 2, col: 0 } },
    });
    engine.destroy();
  });

  it('spells every reference absolute and with the sheet it was read against', () => {
    const engine = nameLedger();
    engine.names.define({ name: 'Span', expression: '=SUM(Sheet2!B2:C3)', contextSheetId: idOf(engine, 1) });
    engine.names.define({ name: 'Net', expression: 'SUMME(A1;A2)*2', contextSheetId: idOf(engine, 1) });

    expect(expressionsOf(engine)).toEqual(['=SUM(Sheet2!$A$1,Sheet2!$A$2)*2', '=SUM(Sheet2!$B$2:$C$3)']);
    engine.destroy();
  });

  it('refuses a name it cannot take and leaves the workbook as it was', () => {
    const engine = nameLedger();
    const contextSheetId = idOf(engine);
    engine.names.define({ name: 'Tax', expression: 'A1', contextSheetId });
    const cases: [NameInput, NameRefusal][] = [
      [{ name: '  ', expression: 'A1' }, 'name.empty'],
      [{ name: 'X'.repeat(256), expression: 'A1' }, 'name.long'],
      [{ name: '1x', expression: 'A1' }, 'name.characters'],
      [{ name: 'A1', expression: 'A1' }, 'name.cell'],
      [{ name: 'RC1', expression: 'A1' }, 'name.cell'],
      [{ name: 'tax', expression: 'A1' }, 'name.taken'],
      [{ name: 'Net', expression: '   ' }, 'expression.empty'],
      [{ name: 'Net', expression: '=SUM(' }, 'expression.parse'],
      [{ name: 'Net', expression: 'SUM(A:B)' }, 'expression.columns'],
      [{ name: 'Net', expression: 'A1', sheetId: 'no-such-sheet' }, 'sheet.missing'],
      [{ name: 'Net', expression: 'A1', contextSheetId: 'no-such-sheet' }, 'sheet.missing'],
    ];
    for (const [input, refused] of cases) {
      expect(engine.names.define({ contextSheetId, ...input }), input.name).toEqual({ ok: false, refused });
    }
    // Without a sheet to read against, a bare reference would mean another cell on every sheet.
    expect(engine.names.define({ name: 'Net', expression: 'A1' })).toEqual({ ok: false, refused: 'sheet.missing' });
    expect(namesOf(engine)).toEqual(['Tax']);
    // No refused name became a step of the history: the one step there is took the name Tax.
    engine.undo();
    expect(namesOf(engine)).toEqual([]);
    engine.destroy();
  });

  it('lets the same letters live on two sheets and on the workbook; a sheet reads its own first', () => {
    const engine = nameLedger();
    const first = idOf(engine);
    const second = idOf(engine, 1);
    engine.names.define({ name: 'Base', expression: 'A1:A3', contextSheetId: first, ...localTo(engine) });
    engine.names.define({ name: 'Base', expression: 'A1:A2', contextSheetId: second, ...localTo(engine, 1) });
    expect(
      engine.names.define({ name: 'Base', expression: 'A1', contextSheetId: first, ...localTo(engine) })
    ).toEqual({ ok: false, refused: 'name.taken' });
    engine.names.define({ name: 'Base', expression: 'B1', contextSheetId: first });
    engine.addSheet();
    for (const index of [0, 1, 2]) engine.setCellInput(index, 4, 0, '=SUM(Base)');

    expect([0, 1, 2].map((index) => engine.getEvaluatedValue(index, 4, 0))).toEqual([6, 30, 0]);
    expect(engine.names.list().map((name) => name.sheetIndex)).toEqual([undefined, 0, 1]);
    expect(engine.names.resolve('Base', 0)).toEqual({
      sheetIndex: 0,
      range: { start: { row: 0, col: 0 }, end: { row: 2, col: 0 } },
    });
    expect(engine.names.resolve('base', 2)).toEqual({
      sheetIndex: 0,
      range: { start: { row: 0, col: 1 }, end: { row: 0, col: 1 } },
    });
    expect(engine.names.resolve('Nope', 0)).toBeNull();
    engine.destroy();
  });

  it("keeps the names working through a change of the engine's language", () => {
    const engine = nameLedger();
    const contextSheetId = idOf(engine);
    engine.names.define({ name: 'Total', expression: 'ROUND(SUM(A1:A3), 1)', contextSheetId });
    engine.names.define({ name: 'Rate', expression: '0.19', comment: 'VAT', contextSheetId });
    engine.setCellInput(0, 3, 0, '=Total*Rate');

    expect(engine.setLocale('de')).toBe(true);
    engine.names.define({ name: 'Net', expression: 'SUMME(A1;A2)', contextSheetId });
    engine.setCellInput(0, 4, 0, '=Net');
    expect(engine.getEvaluatedValue(0, 3, 0)).toBeCloseTo(1.14);

    expect(engine.setLocale('en')).toBe(true);
    expect([engine.getEvaluatedValue(0, 3, 0), engine.getEvaluatedValue(0, 4, 0), engine.getRawInput(0, 4, 0)]).toEqual(
      [1.14, 3, '=Net']
    );
    expect(expressionsOf(engine)).toEqual([
      '=SUM(Sheet1!$A$1,Sheet1!$A$2)',
      '=0.19',
      '=ROUND(SUM(Sheet1!$A$1:$A$3), 1)',
    ]);
    expect(engine.names.list().map((name) => name.comment)).toEqual([undefined, 'VAT', undefined]);
    engine.destroy();
  });

  it('loads the names a file carried and tells the ones apart it could not take', () => {
    const engine = new WorkbookEngine();
    const loaded = engine.loadWorkbook(
      [{ name: 'Sheet1', data: [[1], [2], ['=SUM(Revenue)']] }],
      [
        { name: 'Revenue', expression: 'Sheet1!A1:A2' },
        { name: 'Tax', expression: '0.19', comment: 'VAT', sheetIndex: 0 },
        { name: 'Broken', expression: '=SUM(' },
        { name: 'Elsewhere', expression: 'Sheet1!A1', sheetIndex: 5 },
        { name: 'A1', expression: 'Sheet1!A1' },
        { name: 'Duplicate', expression: 'Sheet1!A1' },
        { name: 'duplicate', expression: 'Sheet1!A2' },
      ]
    );

    expect(loaded.refusedNames).toEqual(['Broken', 'Elsewhere', 'A1', 'duplicate']);
    expect(engine.getEvaluatedValue(0, 2, 0)).toBe(3);
    expect(engine.names.list().map((name) => [name.name, name.sheetIndex])).toEqual([
      ['Duplicate', undefined],
      ['Revenue', undefined],
      ['Tax', 0],
    ]);
    expect(engine.canUndo()).toBe(false);
    engine.destroy();
  });

  it('takes letters with a dot and with umlauts', () => {
    const engine = nameLedger();
    const contextSheetId = idOf(engine);
    engine.names.define({ name: 'Tax.Rate', expression: '0.19', contextSheetId });
    engine.names.define({ name: 'Größe', expression: 'A1', contextSheetId });
    engine.setCellInput(0, 3, 0, '=Größe*Tax.Rate');
    expect(engine.getEvaluatedValue(0, 3, 0)).toBeCloseTo(0.19);

    engine.names.update({ name: 'Tax.Rate' }, { name: 'Tax', expression: '0.19', contextSheetId });
    expect(engine.getRawInput(0, 3, 0)).toBe('=Größe*Tax');
    engine.destroy();
  });

  it('names the reason the engine threw', () => {
    expect(refusalOf(new NamedExpressionNameIsAlreadyTakenError('Tax'))).toBe('name.taken');
    expect(refusalOf(new NamedExpressionNameIsInvalidError('1x'))).toBe('name.characters');
    expect(refusalOf(new NoRelativeAddressesAllowedError())).toBe('expression.relative');
    expect(refusalOf(new Error('anything else'))).toBe('expression.parse');
  });
});

describe('the names a file or a saved session carries', () => {
  it('take a comment that is no text as none, and refuse an expression that would make another program act', () => {
    const engine = new WorkbookEngine();
    const loaded = engine.loadWorkbook(
      [{ name: 'S1', data: [['a']] }],
      [
        { name: 'Bad', expression: '=1', comment: 42 as unknown as string },
        { name: 'Net', expression: '=WEBSERVICE("https://example.invalid")' },
        { name: 'Pipe', expression: '=DDE("cmd";"/C calc";"A0")' },
        { name: 'Fine', expression: '=2' },
      ]
    );
    expect(loaded.refusedNames).toEqual(['Net', 'Pipe']);
    expect(engine.names.list().map((name) => name.name)).toEqual(['Bad', 'Fine']);
    expect(engine.names.list()[0].comment).toBeUndefined();
    engine.destroy();
  });
});
