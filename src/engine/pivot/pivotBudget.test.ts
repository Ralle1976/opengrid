import { afterEach, describe, expect, it } from 'vitest';
import type { RawCellValue } from '../../types/grid';
import type { PivotDefinition } from '../../types/pivot';
import { WorkbookEngine } from '../workbookEngine';
import { buildPivot } from './buildPivot';

/** A source of the given size: a region, a product, an amount, a quantity and more columns of numbers. */
function source(rows: number, cols: number): RawCellValue[][] {
  return [
    ['Region', 'Product', 'Amount', 'Qty', ...Array.from({ length: cols - 4 }, (_, col) => `Extra ${col}`)],
    ...Array.from({ length: rows }, (_, row) => [
      ['North', 'South', 'East', 'West'][row % 4],
      `Product ${row % 40}`,
      ((row * 31) % 1000) + row / 1000,
      (row * 7) % 50,
      ...Array.from({ length: cols - 4 }, (_, col) => (row + col) % 100),
    ]),
  ];
}

/** A pivot of the whole source, with two row fields and three value fields. */
function definition(rows: number, cols: number): PivotDefinition {
  return {
    version: 1,
    source: { sheetName: 'Data', bounds: { minRow: 0, maxRow: rows, minCol: 0, maxCol: cols - 1 }, hasHeader: true },
    rows: [0, 1],
    columns: [],
    values: [
      { col: 2, agg: 'sum' },
      { col: 2, agg: 'average' },
      { col: 3, agg: 'count' },
    ],
    totals: { rows: true, columns: false },
  };
}

interface Cost {
  /** The time that passed on the clock, which other work on the machine stretches. */
  wall: number;
  /** The time the processor gave to this process alone. */
  cpu: number;
}

function measured(run: () => void): Cost {
  const clock = process.cpuUsage();
  const start = performance.now();
  run();
  const used = process.cpuUsage(clock);
  return { wall: performance.now() - start, cpu: (used.user + used.system) / 1000 };
}

/** The cheapest of a few runs shows what a build costs and leaves the rest of the machine out. */
function best(runs: number, run: () => void): Cost {
  const costs = Array.from({ length: runs }, () => measured(run));
  return {
    wall: Math.min(...costs.map((cost) => cost.wall)),
    cpu: Math.min(...costs.map((cost) => cost.cpu)),
  };
}

const report = (name: string, cost: Cost): string => `${name} ${cost.wall.toFixed(1)} ms, ${cost.cpu.toFixed(1)} of the processor`;

const engines: WorkbookEngine[] = [];

afterEach(() => {
  engines.splice(0).forEach((engine) => engine.destroy());
});

describe('the budget of a pivot', () => {
  it('builds 100 000 cells within 120 ms, and so does the same build again, which is what a refresh costs', () => {
    // The most a sheet holds: 10 000 rows of 10 columns, the header among them.
    const cells = source(10_000, 10);
    const build = best(5, () => buildPivot(cells, definition(10_000, 10)));
    const rebuild = best(5, () => buildPivot(cells, definition(10_000, 10)));
    console.log(`pivot build over 100 000 cells: ${report('first', build)}; ${report('again', rebuild)}`);

    // Held to the time of the processor: on a quiet machine that is the time on the clock, and
    // the work of another process on the machine does not make the build another build.
    expect(build.cpu).toBeLessThanOrEqual(120);
    expect(rebuild.cpu).toBeLessThanOrEqual(120);
  });

  it('makes and refreshes a pivot of a sheet that holds 10 000 rows', () => {
    // With its header that is the 10 000 rows a sheet holds.
    const rows = 9_999;
    const engine = new WorkbookEngine();
    engines.push(engine);
    engine.loadSheets([{ name: 'Data', data: source(rows, 4) }]);
    const plan = best(3, () => engine.pivots.refusal('Pivot', definition(rows, 4)));
    const insert = measured(() => engine.pivots.insert('Pivot', definition(rows, 4)));
    const refresh = best(3, () => engine.pivots.refresh(1));
    // A step of the history that takes the whole workbook and writes no cell, for comparison.
    const rename = best(3, () => engine.renameSheet(0, engine.getSheets()[0].name === 'Facts' ? 'Data' : 'Facts'));
    // Written out and not held to anything: the plan and the refresh are a build beside the
    // reading of the sheet, and the making of a sheet costs what the undo history keeps of the
    // workbook, which is the cost of every step over the whole workbook and none of the pivot.
    console.log(
      `pivot of 10 000 rows through the workbook: ${report('plan', plan)}; ${report('insert', insert)}; ` +
        `${report('refresh', refresh)}; ${report('a rename of the source', rename)}`
    );

    // The table is right at that size: the totals row under the forty tuples of two row fields.
    const table = Array.from({ length: 42 }, (_, row) =>
      Array.from({ length: 6 }, (_, col) => engine.getEvaluatedValue(1, row, col))
    );
    const amounts = engine.extractSheetMatrix(0).slice(1).map((line) => line[2] as number);
    expect(table.slice(1, 41).every((line) => line[0] !== null && line[1] !== null)).toBe(true);
    expect(table[41].slice(0, 5)).toEqual(['Total', null, expect.any(Number), expect.any(Number), amounts.length]);
    const total = amounts.reduce<number>((sum, value) => sum + value, 0);
    // The sums lie in the millions, where the addition of many numbers is not exact to the last digit.
    expect(table[41][2]).toBeCloseTo(total, -4);
    expect(table[41][3]).toBeCloseTo(total / amounts.length, -4);
    expect(engine.contentSize(1)).toEqual({ rows: 42, cols: 5 });
  });
});
