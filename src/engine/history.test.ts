import { describe, expect, it } from 'vitest';
import { MAX_UNDO_STEPS } from './limits';
import { WorkbookEngine } from './workbookEngine';

const cell = (row: number, col: number) => ({ start: { row, col }, end: { row, col } });
const block = (minRow: number, maxRow: number, minCol: number, maxCol: number) => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});

describe('the undo history of the workbook', () => {
  it('takes a format back and puts it again', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Undo');
    engine.setCellInput(0, 0, 0, '5');
    engine.updateRangeStyle(0, cell(0, 0), { bold: true, numFmt: 'currency' });

    expect(engine.getSheets()[0].styles['0:0']?.bold).toBe(true);
    engine.undo();
    expect(engine.getSheets()[0].styles['0:0']?.bold).toBeUndefined();
    engine.redo();
    expect(engine.getSheets()[0].styles['0:0']?.bold).toBe(true);
    expect(engine.getSheets()[0].styles['0:0']?.numFmt).toBe('currency');
    engine.destroy();
  });

  it('takes a border, a merge, a width and a frozen band back', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Undo');
    engine.setCellInput(0, 0, 0, 'a');
    engine.setCellInput(0, 0, 1, 'b');
    engine.setRangeBorders(0, cell(0, 0), 'all');
    engine.mergeRange(0, block(0, 0, 0, 1));
    engine.setColumnWidth(0, 0, 200);
    engine.setFreezePanes(0, 2, 0);

    const sheet = engine.getSheets()[0];
    expect(sheet.styles['0:0']?.borders?.top).toBeDefined();
    expect(sheet.merges).toHaveLength(1);
    expect(sheet.colWidths[0]).toBe(200);
    expect(sheet.frozenRows).toBe(2);

    engine.undo();
    expect(engine.getSheets()[0].frozenRows).toBe(0);
    engine.undo();
    expect(engine.getSheets()[0].colWidths[0]).toBeUndefined();
    engine.undo();
    expect(engine.getSheets()[0].merges).toHaveLength(0);
    engine.undo();
    expect(engine.getSheets()[0].styles['0:0']?.borders).toBeUndefined();
    engine.destroy();
  });

  it('takes a filter, its narrowing and a rule back, one step each', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Undo');
    engine.setCellInput(0, 0, 0, 'on');
    engine.setCellInput(0, 1, 0, 'off');
    engine.setAutoFilter(0, { minRow: 0, maxRow: 1, minCol: 0, maxCol: 0 });
    engine.setColumnFilterValues(0, 0, ['on']);
    engine.addConditionalRule(0, {
      id: 'rule-1',
      minRow: 0,
      maxRow: 1,
      minCol: 0,
      maxCol: 0,
      kind: 'cellValue',
      operator: 'greaterThan',
      value: 'a',
      fillColor: 'DDF3E4',
    });
    expect(engine.filterHiddenRows(0)).toEqual(new Set([1]));
    expect(engine.getSheets()[0].conditionalFormats).toHaveLength(1);

    engine.undo();
    expect(engine.getSheets()[0].conditionalFormats).toHaveLength(0);
    // The column is narrowed again: the step before is still there.
    expect(engine.filterHiddenRows(0)).toEqual(new Set([1]));
    engine.undo();
    expect(engine.filterHiddenRows(0)).toEqual(new Set());
    expect(engine.getSheets()[0].filter).toBeDefined();
    engine.undo();
    expect(engine.getSheets()[0].filter).toBeUndefined();

    engine.redo();
    expect(engine.getSheets()[0].filter).toBeDefined();
    engine.destroy();
  });

  it('takes an inserted row back with its content and its look', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Undo');
    engine.setCellInput(0, 0, 0, 'first');
    engine.setCellInput(0, 1, 0, 'second');
    engine.updateRangeStyle(0, cell(1, 0), { italic: true });

    engine.insertRows(0, 0, 1);
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe('first');
    expect(engine.getEvaluatedValue(0, 2, 0)).toBe('second');

    engine.undo();
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe('first');
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe('second');
    expect(engine.getSheets()[0].styles['1:0']?.italic).toBe(true);
    engine.destroy();
  });

  it('keeps the history of the cell edits when a row is inserted', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Undo');
    engine.setCellInput(0, 0, 0, 'typed');
    expect(engine.canUndo()).toBe(true);

    engine.insertRows(0, 2, 1);
    // The insert does not throw the history of the edits away.
    expect(engine.canUndo()).toBe(true);
    engine.undo();
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe('typed');
    engine.undo();
    expect(engine.getEvaluatedValue(0, 0, 0)).toBeNull();
    engine.destroy();
  });

  it('takes a cleared range back in one step', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Undo');
    engine.setCellInput(0, 0, 0, 'a');
    engine.setCellInput(0, 1, 0, 'b');
    engine.setCellInput(0, 3, 0, 'c');
    engine.clearRange(0, block(0, 3, 0, 0));

    expect(engine.getEvaluatedValue(0, 1, 0)).toBeNull();
    engine.undo();
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe('a');
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe('b');
    expect(engine.getEvaluatedValue(0, 3, 0)).toBe('c');
    engine.destroy();
  });

  it('forgets the history of a redo once a new change comes', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Undo');
    engine.setCellInput(0, 0, 0, 'a');
    engine.undo();
    expect(engine.canRedo()).toBe(true);
    engine.setCellInput(0, 0, 0, 'b');
    expect(engine.canRedo()).toBe(false);
    engine.destroy();
  });

  it('takes a formula back the way it was written', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Undo');
    engine.setCellInput(0, 0, 0, '3');
    engine.setCellInput(0, 1, 0, '=A1*2');
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe(6);

    engine.undo();
    expect(engine.getRawInput(0, 1, 0)).toBe('');
    expect(engine.getEvaluatedValue(0, 1, 0)).toBeNull();
    engine.redo();
    expect(engine.getRawInput(0, 1, 0)).toBe('=A1*2');
    expect(engine.getEvaluatedValue(0, 1, 0)).toBe(6);
    engine.destroy();
  });

  it('keeps a bounded number of steps, so a long session does not grow without end', () => {
    // The reference spreadsheet keeps a hundred steps; the oldest leaves when a new one lands.
    const engine = new WorkbookEngine();
    engine.initEmpty('Undo');
    const edits = MAX_UNDO_STEPS + 20;
    for (let edit = 0; edit < edits; edit += 1) engine.setCellInput(0, 0, 0, String(edit));

    let undone = 0;
    while (engine.canUndo()) {
      engine.undo();
      undone += 1;
    }
    expect(undone).toBe(MAX_UNDO_STEPS);
    // Twenty edits stand as they were made; the cell shows the one before the oldest kept step.
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(edits - MAX_UNDO_STEPS - 1);

    let redone = 0;
    while (engine.canRedo()) {
      engine.redo();
      redone += 1;
    }
    expect(redone).toBe(MAX_UNDO_STEPS);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(edits - 1);
    engine.destroy();
  });
});
