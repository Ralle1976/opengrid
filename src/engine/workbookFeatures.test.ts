import { describe, expect, it } from 'vitest';
import { findCells, replaceAllInSheet } from './findReplace';
import { snapshotOfWorkbook, restoreSnapshot, ORIGIN } from '../hooks/sessionRestore';
import { WorkbookEngine } from './workbookEngine';
import type { CellRange } from '../types/grid';

const cursor = { activeSheetIndex: 0, activeCell: ORIGIN, selection: { start: ORIGIN, end: ORIGIN } as CellRange };

function engineWithTable(): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.loadSheets([
    {
      name: 'Data',
      data: [['Region', 'Amount'], ['North', '120'], ['South', '80'], ['East', '200']],
    },
  ]);
  return engine;
}

describe('the sheet features survive a saved session', () => {
  it('round-trips the filter and the rules through a snapshot', () => {
    const engine = engineWithTable();
    engine.setAutoFilter(0, { minRow: 0, maxRow: 3, minCol: 0, maxCol: 1 });
    engine.setColumnFilterValues(0, 0, ['North', 'East']);
    engine.addConditionalRule(0, {
      id: 'r1',
      minRow: 1,
      maxRow: 3,
      minCol: 1,
      maxCol: 1,
      kind: 'cellValue',
      operator: 'greaterThan',
      value: '100',
      fillColor: 'FFC7CE',
    });
    const snapshot = snapshotOfWorkbook(engine, cursor);

    const reopened = new WorkbookEngine();
    const sheet = restoreSnapshot(reopened, snapshot).sheets[0];
    expect(sheet.filter).toEqual({
      minRow: 0,
      maxRow: 3,
      minCol: 0,
      maxCol: 1,
      columns: [{ col: 0, values: ['North', 'East'] }],
    });
    expect(sheet.conditionalFormats).toHaveLength(1);
    expect(sheet.conditionalFormats?.[0]).toMatchObject({
      kind: 'cellValue',
      operator: 'greaterThan',
      value: '100',
      fillColor: 'FFC7CE',
    });
    engine.destroy();
    reopened.destroy();
  });

  it('opens a session saved before the features existed without them', () => {
    const engine = engineWithTable();
    const snapshot = snapshotOfWorkbook(engine, cursor);
    for (const sheet of snapshot.sheets) {
      delete (sheet as { filter?: unknown }).filter;
      delete (sheet as { conditionalFormats?: unknown }).conditionalFormats;
    }

    const reopened = new WorkbookEngine();
    const sheet = restoreSnapshot(reopened, snapshot).sheets[0];
    expect(sheet.filter).toBeUndefined();
    expect(sheet.conditionalFormats ?? []).toEqual([]);
    engine.destroy();
    reopened.destroy();
  });

  it('drops a filter a tampered session claims is wider than the sheet', () => {
    const engine = engineWithTable();
    engine.setAutoFilter(0, { minRow: 0, maxRow: 3, minCol: 0, maxCol: 1 });
    const snapshot = snapshotOfWorkbook(engine, cursor);
    snapshot.sheets[0].filter = { minRow: 0, maxRow: 9999, minCol: 0, maxCol: 9999, columns: [] };

    const reopened = new WorkbookEngine();
    const sheet = restoreSnapshot(reopened, snapshot).sheets[0];
    expect(sheet.filter?.maxRow).toBeLessThan(9999);
    expect(sheet.filter?.maxCol).toBeLessThan(9999);
    engine.destroy();
    reopened.destroy();
  });
});

describe('a filter that hides rows keeps them out of the way of an edit', () => {
  const whole: CellRange = { start: { row: 0, col: 0 }, end: { row: 3, col: 1 } };

  function filteredEngine(): WorkbookEngine {
    const engine = engineWithTable();
    engine.setAutoFilter(0, { minRow: 0, maxRow: 3, minCol: 0, maxCol: 1 });
    engine.setColumnFilterValues(0, 0, ['North', 'East']);
    expect([...engine.filterHiddenRows(0)]).toEqual([2]);
    return engine;
  }

  it('clears only the rows it shows, as one step of the undo history', () => {
    const plain = engineWithTable();
    const engine = filteredEngine();
    engine.clearRange(0, whole);
    expect(engine.getEvaluatedValue(0, 1, 0)).toBeNull();
    expect(engine.getEvaluatedValue(0, 3, 0)).toBeNull();
    // The hidden row keeps its cells.
    expect(engine.cellDisplay(0, 2, 0)).toBe('South');
    expect(engine.cellDisplay(0, 2, 1)).toBe('80');

    // Two stretches were cleared, which is still a single step.
    engine.undo();
    expect(engine.cellDisplay(0, 1, 0)).toBe('North');
    expect(engine.cellDisplay(0, 3, 1)).toBe('200');
    // The narrowing of the filter is a step of the history as well.
    expect(engine.canUndo()).toBe(true);
    engine.undo();
    expect([...engine.filterHiddenRows(0)]).toEqual([]);
    engine.destroy();
    plain.destroy();
  });

  it('leaves a hidden row at the edge of a cleared range alone', () => {
    // The hidden row stands at the bottom of the range: one stretch is left to clear.
    const bottom = filteredEngine();
    bottom.clearRange(0, { start: { row: 1, col: 0 }, end: { row: 2, col: 1 } });
    expect(bottom.getEvaluatedValue(0, 1, 0)).toBeNull();
    expect(bottom.cellDisplay(0, 2, 0)).toBe('South');

    // The hidden row stands at the top of the range.
    const top = filteredEngine();
    top.clearRange(0, { start: { row: 2, col: 0 }, end: { row: 3, col: 1 } });
    expect(top.cellDisplay(0, 2, 0)).toBe('South');
    expect(top.getEvaluatedValue(0, 3, 0)).toBeNull();
    bottom.destroy();
    top.destroy();
  });

  it('copies only the rows it shows', () => {
    const engine = filteredEngine();
    expect(engine.copyRangeAsTsv(0, whole)).toBe('Region\tAmount\nNorth\t120\nEast\t200');
    engine.destroy();
  });

  it('leaves the copy of a sheet without hidden rows alone', () => {
    const engine = engineWithTable();
    expect([...engine.filterHiddenRows(0)]).toEqual([]);
    expect(engine.copyRangeAsTsv(0, whole)).toBe('Region\tAmount\nNorth\t120\nSouth\t80\nEast\t200');
    engine.destroy();
  });

  it('finds and replaces only in the rows it shows', () => {
    const engine = filteredEngine();
    const hidden = engine.filterHiddenRows(0);

    // "South" sits in the hidden row alone, so the search finds nothing.
    expect(findCells(engine, 0, 'South', false, hidden)).toEqual([]);
    // Left to itself, the search still reads the whole sheet.
    expect(findCells(engine, 0, 'South', false)).toEqual([{ row: 2, col: 0 }]);

    expect(replaceAllInSheet(engine, 0, '0', '9', true, hidden)).toBe(2);
    // Every zero of a shown cell is replaced; the hidden row keeps its cells.
    expect(engine.cellDisplay(0, 1, 1)).toBe('129');
    expect(engine.cellDisplay(0, 3, 1)).toBe('299');
    expect(engine.cellDisplay(0, 2, 1)).toBe('80');
    engine.destroy();
  });
});

describe('a structure change moves the features of the sheet along', () => {
  it('moves the filter and the rules with the rows', () => {
    const engine = engineWithTable();
    engine.setAutoFilter(0, { minRow: 0, maxRow: 3, minCol: 0, maxCol: 1 });
    engine.setColumnFilterValues(0, 0, ['North']);
    engine.addConditionalRule(0, {
      id: 'r1',
      minRow: 1,
      maxRow: 2,
      minCol: 1,
      maxCol: 1,
      kind: 'cellValue',
      operator: 'greaterThan',
      value: '100',
    });

    engine.insertRows(0, 0, 1);
    const sheet = engine.getSheets()[0];
    expect(sheet.filter?.minRow).toBe(1);
    expect(sheet.filter?.maxRow).toBe(4);
    expect(sheet.conditionalFormats?.[0]).toMatchObject({ minRow: 2, maxRow: 3 });
    engine.destroy();
  });
});

describe('a rule of the sheet can be rewritten and moved', () => {
  const rule = (id: string, value: string) => ({
    id,
    minRow: 1,
    maxRow: 3,
    minCol: 1,
    maxCol: 1,
    kind: 'cellValue' as const,
    operator: 'greaterThan' as const,
    value,
    fillColor: 'FFC7CE',
  });

  it('rewrites a rule where it stands and keeps its priority place', () => {
    const engine = engineWithTable();
    engine.addConditionalRule(0, rule('r1', '100'));
    engine.addConditionalRule(0, rule('r2', '50'));
    // The newest rule stands first, so r2 paints before r1.

    engine.updateConditionalRule(0, { ...rule('r2', '60'), operator: 'lessThan' });
    const rules = engine.getSheets()[0].conditionalFormats ?? [];
    expect(rules.map((entry) => entry.id)).toEqual(['r2', 'r1']);
    expect(rules[0]).toMatchObject({ value: '60', operator: 'lessThan' });
    engine.destroy();
  });

  it('updates nothing when the rule is not there', () => {
    const engine = engineWithTable();
    engine.addConditionalRule(0, rule('r1', '100'));
    engine.updateConditionalRule(0, rule('r9', '7'));

    const rules = engine.getSheets()[0].conditionalFormats ?? [];
    expect(rules.map((entry) => entry.id)).toEqual(['r1']);
    expect(rules[0].value).toBe('100');
    engine.destroy();
  });

  it('swaps a rule with its neighbour and stops at the ends', () => {
    const engine = engineWithTable();
    engine.addConditionalRule(0, rule('r1', '100'));
    engine.addConditionalRule(0, rule('r2', '50'));

    // The newest rule stands first, so the list reads [r2, r1].
    engine.moveConditionalRule(0, 'r2', 'down'); // the swap
    expect((engine.getSheets()[0].conditionalFormats ?? []).map((r) => r.id)).toEqual(['r1', 'r2']);

    engine.moveConditionalRule(0, 'r1', 'down'); // the way back
    expect((engine.getSheets()[0].conditionalFormats ?? []).map((r) => r.id)).toEqual(['r2', 'r1']);

    engine.moveConditionalRule(0, 'r1', 'down'); // r1 is at the bottom: nothing moves
    expect((engine.getSheets()[0].conditionalFormats ?? []).map((r) => r.id)).toEqual(['r2', 'r1']);

    engine.moveConditionalRule(0, 'r2', 'up'); // r2 is at the top: nothing moves
    expect((engine.getSheets()[0].conditionalFormats ?? []).map((r) => r.id)).toEqual(['r2', 'r1']);
    engine.destroy();
  });
});
