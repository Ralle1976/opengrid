import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { conditionalStyleOf } from '../engine/conditionalFormat';
import { createStripFiller, type FillSourceCell } from '../engine/fillSeries';
import type { ConditionalFormatRule } from '../types/grid';
import type { AutoFillStrategy } from './fill';
import type { EditEvent } from './collaboration';
import { extensionRegistry } from './registry';
import { WorkbookEngine } from '../engine/workbookEngine';

const folder = join(process.cwd(), 'src', 'extensions');

/** Doubles at every step, where the built-in pattern of "2, 4" goes on in steps of two. */
const doubling: AutoFillStrategy = {
  matches: (cells) => cells.length === 2 && cells[0].value === 2 && cells[1].value === 4,
  create: () => ({ valueAt: (distance) => 4 * 2 ** distance, phaseAt: () => 0 }),
};

const strip = (numbers: number[]): FillSourceCell[] =>
  numbers.map((number) => ({ raw: String(number), value: number }));

const rule = (kind: ConditionalFormatRule['kind']): ConditionalFormatRule => ({
  id: `cf-${kind}`,
  minRow: 0,
  maxRow: 2,
  minCol: 0,
  maxCol: 2,
  kind,
  operator: 'greaterThan',
  value: '100',
  fillColor: 'FF0000',
});

describe('the registry of the extensions', () => {
  afterEach(() => {
    extensionRegistry.autoFillStrategies = [];
    extensionRegistry.conditionalFormatEvaluators = new Map();
    extensionRegistry.pivotEngine = null;
  });

  it('starts empty, or as the stand-in that does nothing', () => {
    expect(extensionRegistry.chartSeriesRenderers.size).toBe(0);
    expect(extensionRegistry.chartFormatters).toEqual([]);
    expect(extensionRegistry.namedRangeProviders).toEqual([]);
    expect(extensionRegistry.autoFillStrategies).toEqual([]);
    expect(extensionRegistry.printLayoutEngine).toBeNull();
    expect(extensionRegistry.pivotEngine).toBeNull();
    expect(extensionRegistry.conditionalFormatEvaluators.size).toBe(0);
    expect(
      extensionRegistry.dataValidationEngine.validate('anything', { kind: 'whole', value: '10' }, { row: 0, col: 0 })
    ).toEqual({ ok: true });
    expect(extensionRegistry.protectionManager.protect('Sheet1')).toBe(false);
    expect(extensionRegistry.protectionManager.isProtected('Sheet1')).toBe(false);
  });

  it('registers the pivot engine when a workbook is created', () => {
    expect(extensionRegistry.pivotEngine).toBeNull();
    const engine = new WorkbookEngine();
    expect(extensionRegistry.pivotEngine).not.toBeNull();
    engine.destroy();
  });

  it('brings nothing of the grid in while it runs, so the grid can bring the registry in', () => {
    const files = readdirSync(folder).filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'));
    for (const file of files) {
      const withoutTypes = readFileSync(join(folder, file), 'utf8').replace(
        /import type [\s\S]*?from '[^']+';/g,
        ''
      );
      const running = [...withoutTypes.matchAll(/from '([^']+)'/g)].map((match) => match[1]);
      expect(running.filter((spec) => !spec.startsWith('./')), `${file} imports`).toEqual([]);
    }
  });

  it('leaves a strip to the built-in patterns until a strategy takes it', () => {
    expect(createStripFiller(strip([2, 4]), 'row', true).valueAt(1)).toBe(6);
    extensionRegistry.autoFillStrategies = [doubling];
    expect(createStripFiller(strip([2, 4]), 'row', true).valueAt(1)).toBe(8);
    // A strip the strategy does not take goes on the way the grid knows it.
    expect(createStripFiller(strip([1, 3]), 'row', true).valueAt(1)).toBe(5);
  });

  it('lets an evaluator take one kind of rule and leaves the other to the grid', () => {
    extensionRegistry.conditionalFormatEvaluators.set('cellValue', () => true);
    // 1 is not above 100; the evaluator says the rule holds all the same.
    expect(conditionalStyleOf([rule('cellValue')], 0, 0, 1, '1')).toEqual({
      fontColor: undefined,
      fillColor: 'FF0000',
      bold: undefined,
    });
    // The word "100" is not in "abc", and no evaluator took this kind of rule.
    expect(conditionalStyleOf([rule('textContains')], 0, 0, 'abc', 'abc')).toBeUndefined();
  });

  it('carries an edit to its listeners, and a listener that left hears no more', () => {
    const heard: EditEvent[] = [];
    const leave = extensionRegistry.collaboration.onEdit((edit) => heard.push(edit));
    const edit: EditEvent = {
      sheet: 'Sheet1',
      bounds: { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0 },
      cells: [[1]],
    };
    extensionRegistry.collaboration.broadcast(edit);
    leave();
    extensionRegistry.collaboration.broadcast(edit);
    expect(heard).toEqual([edit]);
  });
});
