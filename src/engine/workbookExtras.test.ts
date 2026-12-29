import { describe, expect, it } from 'vitest';
import { snapshotOfWorkbook, restoreSnapshot, ORIGIN } from '../hooks/sessionRestore';
import { replaceAllInSheet, replaceCellMatch } from './findReplace';
import { WorkbookEngine } from './workbookEngine';
import { ProtectedSheetError } from './protection';
import { ValidationRejectedError } from './validation';
import type { CellRange, RawCellValue, ValidationRule } from '../types/grid';

const cursor = { activeSheetIndex: 0, activeCell: ORIGIN, selection: { start: ORIGIN, end: ORIGIN } as CellRange };
const at = (row: number, col: number): CellRange => ({ start: { row, col }, end: { row, col } });
const rect = (minRow: number, minCol: number, maxRow: number, maxCol: number): CellRange => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});
const place = (row: number, col: number) => ({ minRow: row, maxRow: row, minCol: col, maxCol: col });

function opened(data: RawCellValue[][], names: string[] = ['Data']): WorkbookEngine {
  const engine = new WorkbookEngine();
  const sheets = names.map((name, index) => ({ name, data: index === 0 ? data : [] }));
  engine.loadSheets(sheets);
  return engine;
}

const listRule = (formula1: string, minRow: number, maxRow: number): ValidationRule => ({
  minRow,
  maxRow,
  minCol: 0,
  maxCol: 0,
  type: 'list',
  formula1,
});

describe('the notes, the links and the rules of a sheet in the workbook', () => {
  it('puts a note on a cell and takes it off, each one step to take back', () => {
    const engine = opened([['a']]);
    engine.setCellComment(0, 0, 0, { text: 'why this number' });
    expect(engine.getSheets()[0].comments?.['0:0']?.text).toBe('why this number');
    engine.undo();
    expect(engine.getSheets()[0].comments).toBeUndefined();
    engine.redo();
    engine.setCellComment(0, 0, 0);
    expect(engine.getSheets()[0].comments).toBeUndefined();
    engine.undo();
    expect(engine.getSheets()[0].comments?.['0:0']?.text).toBe('why this number');
    engine.destroy();
  });

  it('lets Delete take the link off a cell and leave its note standing', () => {
    const engine = opened([['a']]);
    engine.setCellHyperlink(0, 0, 0, { target: 'https://example.org', tooltip: 'more' });
    engine.setCellComment(0, 0, 0, { text: 'a note' });
    engine.clearRange(0, at(0, 0));
    expect(engine.getSheets()[0].hyperlinks).toBeUndefined();
    expect(engine.getSheets()[0].comments?.['0:0']?.text).toBe('a note');
    engine.undo();
    expect(engine.getSheets()[0].hyperlinks?.['0:0']?.target).toBe('https://example.org');
    engine.destroy();
  });

  it('moves a note and a link with the rows inserted above them', () => {
    const engine = opened([['a'], ['b']]);
    engine.setCellComment(0, 1, 0, { text: 'on b' });
    engine.setCellHyperlink(0, 1, 0, { target: 'https://example.org' });
    engine.insertRows(0, 0, 2);
    expect(engine.getSheets()[0].comments?.['3:0']?.text).toBe('on b');
    expect(engine.getSheets()[0].hyperlinks?.['3:0']?.target).toBe('https://example.org');
    engine.undo();
    expect(Object.keys(engine.getSheets()[0].comments ?? {})).toEqual(['1:0']);
    engine.destroy();
  });

  it('lets a copy bring a link, and a cut bring the note too', () => {
    const engine = opened([['x']]);
    engine.setCellComment(0, 0, 0, { text: 'travels only with a move' });
    engine.setCellHyperlink(0, 0, 0, { target: 'https://example.org' });
    const payload = engine.copyPayload(0, at(0, 0));

    engine.pastePayload(0, place(2, 2), payload);
    expect(engine.getSheets()[0].hyperlinks?.['2:2']?.target).toBe('https://example.org');
    expect(engine.getSheets()[0].comments?.['2:2']).toBeUndefined();
    expect(engine.getSheets()[0].comments?.['0:0']?.text).toBe('travels only with a move');

    engine.movePayload(0, place(2, 5), payload, 0, at(0, 0));
    const sheet = engine.getSheets()[0];
    expect(sheet.comments?.['2:5']?.text).toBe('travels only with a move');
    expect(sheet.hyperlinks?.['2:5']?.target).toBe('https://example.org');
    expect(sheet.comments?.['0:0']).toBeUndefined();
    expect(sheet.hyperlinks?.['0:0']).toBeUndefined();
    engine.undo();
    expect(engine.getSheets()[0].comments?.['0:0']?.text).toBe('travels only with a move');
    engine.destroy();
  });

  it('sorts a note with its row', () => {
    const engine = opened([['b', 1], ['a', 2]]);
    engine.setCellComment(0, 0, 0, { text: 'on b' });
    engine.setCellHyperlink(0, 0, 0, { target: 'https://example.org' });
    engine.sortRange(0, rect(0, 0, 1, 1), [{ by: 0, direction: 'asc' }], false);
    const sheet = engine.getSheets()[0];
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe('a');
    expect(sheet.comments?.['0:0']).toBeUndefined();
    expect(sheet.comments?.['1:0']?.text).toBe('on b');
    expect(sheet.hyperlinks?.['1:0']?.target).toBe('https://example.org');
    engine.destroy();
  });

  it('lets a jump and a rule follow the sheet they name when it is renamed', () => {
    const engine = opened([['Red'], ['Green']], ['List', 'Entry']);
    engine.setCellHyperlink(1, 0, 0, { target: '#List!A2' });
    engine.setValidations(1, [listRule('=List!A1:A2', 1, 3)]);
    engine.renameSheet(0, 'Codes');
    expect(engine.getSheets()[1].hyperlinks?.['0:0']?.target).toBe('#Codes!A2');
    expect(engine.getSheets()[1].validations?.[0].formula1).toBe('=Codes!A1:A2');
    engine.destroy();
  });

  it('shifts a rule with the rows inserted above the cells it covers', () => {
    const engine = opened([['a'], ['b'], ['c']]);
    engine.setValidations(0, [listRule('"a,b"', 1, 2)]);
    engine.insertRows(0, 0, 1);
    expect(engine.getSheets()[0].validations?.[0]).toMatchObject({ minRow: 2, maxRow: 3 });
    engine.undo();
    engine.undo();
    expect(engine.getSheets()[0].validations).toBeUndefined();
    engine.redo();
    expect(engine.getSheets()[0].validations?.[0]).toMatchObject({ minRow: 1, maxRow: 2 });
    engine.destroy();
  });

  it('brings the notes, the links, the rules and the lock back from a saved session', () => {
    const engine = opened([['a']]);
    engine.setCellComment(0, 0, 0, { text: 'a note', author: 'Ada' });
    engine.setCellHyperlink(0, 0, 0, { target: 'https://example.org' });
    engine.setValidations(0, [listRule('"a,b"', 0, 0)]);
    engine.setSheetProtection(0, { enabled: true });
    const reopened = new WorkbookEngine();
    const sheet = restoreSnapshot(reopened, snapshotOfWorkbook(engine, cursor)).sheets[0];
    expect(sheet.comments?.['0:0']).toEqual({ text: 'a note', author: 'Ada' });
    expect(sheet.hyperlinks?.['0:0']?.target).toBe('https://example.org');
    expect(sheet.validations?.[0].formula1).toBe('"a,b"');
    expect(sheet.protection).toEqual({ enabled: true });
    expect(() => reopened.setCellInput(0, 0, 0, 'b')).toThrow(ProtectedSheetError);
    engine.destroy();
    reopened.destroy();
  });
});

describe('a locked sheet', () => {
  function locked(): WorkbookEngine {
    const engine = opened([['North', 120], ['South', 80]]);
    engine.setSheetProtection(0, { enabled: true });
    return engine;
  }

  it('refuses every write that moves a value or a line, and leaves the sheet as it was', () => {
    const engine = locked();
    const refused = [
      () => engine.setCellInput(0, 0, 0, 'x'),
      () => engine.setCells(0, [{ row: 0, col: 0, raw: 'x' }]),
      () => engine.clearRange(0, at(0, 0)),
      () => engine.pasteBlock(0, 0, 0, 'x'),
      () => engine.insertRows(0, 0, 1),
      () => engine.deleteColumns(0, 0, 1),
      () => engine.mergeRange(0, rect(0, 0, 0, 1)),
      () => engine.fillRange(0, at(0, 0), rect(0, 0, 1, 0)),
      () =>
        engine.pastePayload(0, place(0, 0), {
          rows: 1,
          cols: 1,
          origin: { row: 0, col: 0 },
          cells: [[{ raw: 'x' }]],
        }),
      () =>
        engine.movePayload(
          0,
          place(1, 1),
          { rows: 1, cols: 1, origin: { row: 0, col: 0 }, cells: [[{ raw: 'x' }]] },
          0,
          at(0, 0)
        ),
    ];
    for (const write of refused) expect(write).toThrow(ProtectedSheetError);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe('North');
    expect(engine.getSheets()[0].merges).toHaveLength(0);
    // The lock itself is the only step the history holds: one undo takes the sheet back to open.
    engine.undo();
    expect(engine.getSheets()[0].protection).toBeUndefined();
    expect(engine.canUndo()).toBe(false);
    engine.destroy();
  });

  it('lets a cell whose style opened it take a value, and only that cell', () => {
    const engine = locked();
    engine.updateRangeStyle(0, at(1, 1), { locked: false });
    engine.setCellInput(0, 1, 1, '90');
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe(90);
    expect(() => engine.setCellInput(0, 0, 0, 'x')).toThrow(ProtectedSheetError);
    engine.destroy();
  });

  it('still takes a note, a link and a rule, and opens again', () => {
    const engine = locked();
    engine.setCellComment(0, 0, 0, { text: 'a note' });
    engine.setCellHyperlink(0, 0, 0, { target: 'https://example.org' });
    engine.setValidations(0, [listRule('"North,South"', 0, 1)]);
    engine.setSheetProtection(0);
    expect(engine.getSheets()[0].protection).toBeUndefined();
    engine.setCellInput(0, 0, 0, 'East');
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe('East');
    engine.destroy();
  });
});

describe('the gate that holds what a user types', () => {
  it('holds a value that is not on a list another sheet spells out', () => {
    const engine = opened([['Red'], ['Green'], ['Blue']], ['Choices', 'Entry']);
    engine.setValidations(1, [listRule('=Choices!A1:A3', 1, 4)]);
    expect(engine.gate.checkInput(1, 1, 0, ' red ')).toEqual({ ok: true });
    const verdict = engine.gate.checkInput(1, 2, 0, 'Pink');
    expect(verdict.ok).toBe(false);
    expect(engine.gate.checkInput(1, 0, 0, 'Pink')).toEqual({ ok: true });
    expect(engine.gate.listFor(1, (verdict as { rule: ValidationRule }).rule)).toEqual([
      'Red',
      'Green',
      'Blue',
    ]);
    engine.destroy();
  });

  it('reads a whole number against its bounds, and lets a blank and a formula through', () => {
    const engine = opened([['5'], ['20']]);
    engine.setValidations(0, [
      { ...listRule('1', 0, 1), type: 'whole', operator: 'between', formula2: '10', errorStyle: 'stop' },
    ]);
    expect(engine.gate.checkInput(0, 0, 0, '7')).toEqual({ ok: true });
    expect(engine.gate.checkInput(0, 0, 0, '20').ok).toBe(false);
    expect(engine.gate.checkInput(0, 0, 0, '2.5').ok).toBe(false);
    expect(engine.gate.checkInput(0, 0, 0, '')).toEqual({ ok: true });
    expect(engine.gate.checkInput(0, 0, 0, '=A2')).toEqual({ ok: true });
    engine.destroy();
  });

  it('refuses invalid pastes, cut-moves, and data tools when a stop rule holds the target (#5)', () => {
    const engine = opened([
      ['NotInList'],
      ['Beta'],
      [null, null, 10],
      ['=C3*2'],
      ['Alpha,BadToken'],
    ]);
    engine.setValidations(0, [
      { ...listRule('Alpha,Beta,Gamma', 1, 1), minCol: 1, maxCol: 1, errorStyle: 'stop' },
      { ...listRule('1', 2, 2), minCol: 2, maxCol: 2, type: 'whole', operator: 'between', formula2: '15', errorStyle: 'stop' },
    ]);

    // Raw TSV paste into B2 rejects NotInList and leaves B2 empty.
    expect(() => engine.pasteBlock(0, 1, 1, 'NotInList')).toThrow(ValidationRejectedError);
    expect(engine.getEvaluatedValue(0, 1, 1)).toBeNull();

    // Clipboard payload paste into B2 rejects NotInList, allows Beta, and allows format-only pastes.
    const badPayload = engine.copyPayload(0, at(0, 0));
    expect(() => engine.pastePayload(0, place(1, 1), badPayload)).toThrow(ValidationRejectedError);
    expect(() => engine.pastePayload(0, place(1, 1), badPayload, { mode: 'formats', transpose: false })).not.toThrow();

    // Cut-move into B2 rejects NotInList and leaves A1 intact.
    expect(() => engine.movePayload(0, place(1, 1), badPayload, 0, at(0, 0))).toThrow(ValidationRejectedError);
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe('NotInList');

    // Valid paste into B2 succeeds.
    expect(() => engine.pasteBlock(0, 1, 1, 'Beta')).not.toThrow();
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe('Beta');

    // Text to Columns into B5:C5 rejects writing BadToken into C5 (which is outside C3) — test directly on row 2 (B3:C3):
    engine.setCellInput(0, 2, 1, 'Alpha,99');
    expect(() => engine.tools.textToColumns(0, rect(2, 1, 2, 1), 'comma')).toThrow(ValidationRejectedError);

    // Goal Seek targeting C3=20 (outside 1..15) is refused before committing.
    expect(() =>
      engine.tools.goalSeek(0, { row: 3, col: 0 }, 40, { row: 2, col: 2 })
    ).toThrow(ValidationRejectedError);
    expect(engine.getEvaluatedValue(0, 2, 2)).toBe(10);

    engine.destroy();
  });
});

describe('a locked sheet and the writes that reached it', () => {
  const lockedSheet = () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Keep');
    engine.addSheet();
    engine.setCellInput(1, 0, 0, 'open');
    engine.setCellInput(1, 0, 1, 'shut');
    engine.updateRangeStyle(1, at(0, 0), { locked: false, fillColor: 'FF0000' });
    engine.mergeRange(1, rect(0, 2, 0, 3));
    engine.setSheetProtection(1, { enabled: true });
    return engine;
  };

  it('keeps its merged blocks: unmerging is refused the way merging is', () => {
    const engine = lockedSheet();
    expect(() => engine.unmergeRange(1, rect(0, 2, 0, 3))).toThrow(ProtectedSheetError);
    expect(engine.getSheets()[1].merges).toHaveLength(1);
    engine.destroy();
  });

  it('is not taken away', () => {
    const engine = lockedSheet();
    expect(() => engine.deleteSheet(1)).toThrow(ProtectedSheetError);
    expect(engine.getSheets()).toHaveLength(2);
    engine.destroy();
  });

  it('keeps the lock of its cells when a copy lays its look on them, the look itself included', () => {
    const engine = lockedSheet();
    engine.pastePayload(1, place(0, 1), engine.copyPayload(1, at(0, 0)), { mode: 'formats', transpose: false });
    const pasted = engine.getSheets()[1].styles['0:1'];
    expect(pasted?.fillColor).toBe('FF0000');
    expect(pasted).not.toHaveProperty('locked', false);
    expect(() => engine.setCellInput(1, 0, 1, 'BYPASSED')).toThrow(ProtectedSheetError);
    expect(engine.getRawInput(1, 0, 1)).toBe('shut');
    engine.destroy();
  });
});

describe('a replacement over many cells', () => {
  it('is held to the text format and the rule of its cells, the way a write into one cell is', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('S');
    engine.updateRangeStyle(0, at(0, 0), { formatCode: '@' });
    engine.setValidations(0, [
      { type: 'list', formula1: 'Red,Green', minRow: 1, maxRow: 1, minCol: 0, maxCol: 0, errorStyle: 'stop' },
    ]);
    engine.setCells(0, [{ row: 0, col: 0, raw: '=1+1' }]);
    expect(engine.isFormulaCell(0, 0, 0)).toBe(false);
    expect(engine.cellDisplay(0, 0, 0)).toBe('=1+1');
    // A value the rule of the cell refuses is written nowhere.
    expect(() => engine.setCells(0, [{ row: 1, col: 0, raw: 'Blue' }, { row: 2, col: 0, raw: 'Kept' }])).toThrow(
      ValidationRejectedError
    );
    expect(engine.getRawInput(0, 1, 0)).toBe('');
    expect(engine.getRawInput(0, 2, 0)).toBe('');
    engine.destroy();
  });

  it('keeps a text literal text when it is filled or replaced', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'S', data: [["'=1+1", null], ["'00123", null], [null, "'=foo"]] } as never]);
    engine.fillRange(0, { start: { row: 0, col: 0 }, end: { row: 1, col: 0 } }, { start: { row: 2, col: 0 }, end: { row: 3, col: 0 } });
    expect(engine.isFormulaCell(0, 2, 0)).toBe(false);
    expect(engine.cellDisplay(0, 2, 0)).toBe('=1+1');
    expect(engine.cellDisplay(0, 3, 0)).toBe('00123');
    expect(engine.isTextLiteralCell(0, 3, 0)).toBe(true);

    expect(replaceAllInSheet(engine, 0, 'foo', 'bar')).toBe(1);
    expect(engine.isFormulaCell(0, 2, 1)).toBe(false);
    expect(engine.cellDisplay(0, 2, 1)).toBe('=bar');
    expect(replaceCellMatch(engine, 0, { row: 2, col: 1 }, 'bar', 'baz')).toBe(true);
    expect(engine.isFormulaCell(0, 2, 1)).toBe(false);
    expect(engine.cellDisplay(0, 2, 1)).toBe('=baz');
    engine.destroy();
  });
});
