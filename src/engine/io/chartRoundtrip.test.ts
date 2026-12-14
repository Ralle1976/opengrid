import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setKeepEnabled } from '../../core/keepSetting';
import { createWorkbookSessionStore } from '../../core/sessionStore';
import { ORIGIN, openAtStart, restoreSnapshot, snapshotOfWorkbook } from '../../hooks/sessionRestore';
import { CHART_KINDS } from '../chartFormat';
import type { SheetChart } from '../../types/chart';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, buildXlsxBytes } from './export';
import { parseWorkbookBuffer } from './workbookImport';

function engineWithChart(): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.initEmpty('Charts');
  engine.setCellInput(0, 0, 0, 'Item');
  engine.setCellInput(0, 0, 1, 'Planned');
  engine.setCellInput(0, 0, 2, 'Actual');
  engine.setCellInput(0, 1, 0, 'Hardware');
  engine.setCellInput(0, 1, 1, '120');
  engine.setCellInput(0, 1, 2, '95');
  engine.setCellInput(0, 2, 0, 'Software');
  engine.setCellInput(0, 2, 1, '80');
  engine.setCellInput(0, 2, 2, '64');
  engine.addChart(0, {
    kind: 'bar',
    title: 'A1:C3',
    minRow: 0,
    maxRow: 2,
    minCol: 0,
    maxCol: 2,
  });
  return engine;
}

/**
 * The sheet of `engineWithChart`, and under its bar chart the three kinds the grid learned
 * last, each with a range and a look of its own.
 */
function engineWithTheThree(): WorkbookEngine {
  const engine = engineWithChart();
  engine.addChart(0, {
    kind: 'area',
    title: 'Planned & actual',
    minRow: 0,
    maxRow: 2,
    minCol: 0,
    maxCol: 2,
    format: { dataLabels: true, yAxisTitle: 'Units', colors: ['1B5E3F'] },
  });
  engine.addChart(0, { kind: 'stackedArea', title: 'Stacked', minRow: 0, maxRow: 2, minCol: 1, maxCol: 2 });
  engine.addChart(0, {
    kind: 'doughnut',
    title: 'Ring',
    minRow: 1,
    maxRow: 2,
    minCol: 0,
    maxCol: 1,
    format: { legend: false, dataLabels: true },
  });
  return engine;
}

/** What a file or a saved copy must say of a chart: its kind, its range and its look. */
const say = (charts: SheetChart[]) =>
  charts.map(({ kind, title, minRow, maxRow, minCol, maxCol, format }) => ({
    kind,
    title,
    minRow,
    maxRow,
    minCol,
    maxCol,
    format,
  }));

const cursor = { activeSheetIndex: 0, activeCell: ORIGIN, selection: { start: ORIGIN, end: ORIGIN } };

describe('the charts of a sheet in a file', () => {
  it('travels through an .xlsx', () => {
    const engine = engineWithChart();
    const bytes = buildXlsxBytes(engine, ['Charts']);
    const parsed = parseWorkbookBuffer(new Uint8Array(bytes).buffer, 'charts.xlsx');
    expect(parsed[0].charts).toHaveLength(1);
    expect(parsed[0].charts?.[0].kind).toBe('bar');
    expect(parsed[0].charts?.[0].title).toBe('A1:C3');
    expect(parsed[0].charts?.[0].maxRow).toBe(2);
    expect(parsed[0].charts?.[0].maxCol).toBe(2);
    engine.destroy();
  });

  it('travels through an .ods', () => {
    const engine = engineWithChart();
    const bytes = buildOdsBytes(engine, ['Charts']);
    const parsed = parseWorkbookBuffer(new Uint8Array(bytes).buffer, 'charts.ods');
    expect(parsed[0].charts).toHaveLength(1);
    expect(parsed[0].charts?.[0].kind).toBe('bar');
    expect(parsed[0].charts?.[0].title).toBe('A1:C3');
    engine.destroy();
  });

  it('comes back into a sheet that reads its numbers', () => {
    const engine = engineWithChart();
    const bytes = buildXlsxBytes(engine, ['Charts']);
    const parsed = parseWorkbookBuffer(new Uint8Array(bytes).buffer, 'charts.xlsx');
    const fromFile = new WorkbookEngine();
    fromFile.loadSheets(parsed);
    expect(fromFile.chartsOf(0)).toHaveLength(1);
    expect(fromFile.chartsOf(0)[0].kind).toBe('bar');
    engine.destroy();
    fromFile.destroy();
  });

  it('carries an area, a stacked area and a doughnut through both files, each as its own kind, with its range and its look', () => {
    const engine = engineWithTheThree();
    const [bar, area, stacked, doughnut] = engine.chartsOf(0);
    for (const [file, build] of [
      ['charts.xlsx', buildXlsxBytes],
      ['charts.ods', buildOdsBytes],
    ] as const) {
      const parsed = parseWorkbookBuffer(new Uint8Array(build(engine, ['Charts'])).buffer, file);

      expect(parsed[0].charts?.slice(1).map((entry) => entry.kind)).toEqual(['area', 'stackedArea', 'doughnut']);
      expect(say(parsed[0].charts ?? [])).toEqual(say([bar, area, stacked, doughnut]));

      const fromFile = new WorkbookEngine();
      fromFile.loadSheets(parsed);
      expect(fromFile.chartsOf(0)).toEqual([bar, area, stacked, doughnut]);
      fromFile.destroy();
    }
    engine.destroy();
  });

  it('leaves out a chart of a kind the grid does not know, wherever it comes from, and makes no other kind of it', () => {
    const engine = engineWithTheThree();
    const known = engine.chartsOf(0);
    // What a later version of the grid may have written: a kind this one does not know.
    const stranger: SheetChart = { ...known[0], id: 'stranger', kind: 'funnel' as SheetChart['kind'], title: 'Stranger' };

    const parsed = parseWorkbookBuffer(new Uint8Array(buildXlsxBytes(engine, ['Charts'])).buffer, 'charts.xlsx');
    parsed[0].charts = [stranger, ...(parsed[0].charts ?? [])];
    const fromFile = new WorkbookEngine();
    expect(fromFile.loadSheets(parsed)[0].charts).toEqual(known);
    expect(fromFile.chartsOf(0).map((entry) => entry.kind)).toEqual(['bar', 'area', 'stackedArea', 'doughnut']);
    fromFile.destroy();

    const snapshot = snapshotOfWorkbook(engine, cursor);
    const kept = { ...snapshot, sheets: [{ ...snapshot.sheets[0], charts: [stranger, ...(snapshot.sheets[0].charts ?? [])] }] };
    const reopened = new WorkbookEngine();
    expect(restoreSnapshot(reopened, kept).sheets[0].charts).toEqual(known);
    reopened.destroy();
    engine.destroy();
  });

  it('carries every kind the grid knows, in both files', () => {
    const engine = engineWithChart();
    for (const kind of CHART_KINDS) {
      engine.addChart(0, { kind, title: kind, minRow: 0, maxRow: 2, minCol: 0, maxCol: 2 });
    }
    for (const [file, build] of [
      ['charts.xlsx', buildXlsxBytes],
      ['charts.ods', buildOdsBytes],
    ] as const) {
      const parsed = parseWorkbookBuffer(new Uint8Array(build(engine, ['Charts'])).buffer, file);
      expect(parsed[0].charts?.map((entry) => entry.kind)).toEqual(['bar', ...CHART_KINDS]);
    }
    engine.destroy();
  });

  it('carries the look a change gave a chart', () => {
    const engine = engineWithChart();
    const id = engine.chartsOf(0)[0].id;
    const look = {
      legend: false,
      dataLabels: true,
      gridlines: false,
      xAxisTitle: 'Planned & "actual"',
      yAxisTitle: 'Units <per month>',
      colors: ['1b5e3f', '3D6B8C'],
    };
    engine.updateChart(0, id, { kind: 'scatter', title: 'Hardware & Software', format: look });
    for (const [file, build] of [
      ['charts.xlsx', buildXlsxBytes],
      ['charts.ods', buildOdsBytes],
    ] as const) {
      const parsed = parseWorkbookBuffer(new Uint8Array(build(engine, ['Charts'])).buffer, file);
      const fromFile = new WorkbookEngine();
      fromFile.loadSheets(parsed);
      expect(fromFile.chartsOf(0)).toEqual([
        {
          id,
          kind: 'scatter',
          title: 'Hardware & Software',
          minRow: 0,
          maxRow: 2,
          minCol: 0,
          maxCol: 2,
          format: { ...look, colors: ['1B5E3F', '3D6B8C'] },
        },
      ]);
      fromFile.destroy();
    }
    engine.destroy();
  });
});

describe('the charts of a sheet in the kept local copy', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setKeepEnabled(true);
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('are back as they were when the grid opens the next time, each as its own kind and with its look', async () => {
    const engine = engineWithTheThree();
    const store = createWorkbookSessionStore();
    await store.save('Charts', snapshotOfWorkbook(engine, cursor));

    const start = openAtStart(store, 'en');

    expect(start.title).toBe('Charts');
    expect(start.notice).toBeNull();
    expect(start.engine.chartsOf(0)).toEqual(engine.chartsOf(0));
    expect(start.engine.chartsOf(0).map((entry) => entry.kind)).toEqual(['bar', 'area', 'stackedArea', 'doughnut']);
    start.engine.destroy();
    engine.destroy();
  });
});

describe('a change of a chart in the workbook', () => {
  it('is one step of the history, and goes back as one', () => {
    const engine = engineWithChart();
    const before = engine.chartsOf(0);
    engine.updateChart(0, before[0].id, {
      title: 'Planned against actual',
      kind: 'combo',
      format: { legend: false },
    });
    expect(engine.chartsOf(0)[0]).toMatchObject({
      title: 'Planned against actual',
      kind: 'combo',
      format: { legend: false },
    });
    engine.undo();
    expect(engine.chartsOf(0)).toStrictEqual(before);
    engine.redo();
    expect(engine.chartsOf(0)[0].kind).toBe('combo');
    engine.destroy();
  });

  it('is no step of the history when it changes nothing', () => {
    const engine = engineWithChart();
    engine.updateChart(0, engine.chartsOf(0)[0].id, {});
    engine.updateChart(0, 'no-such-chart', { title: 'Nowhere' });
    // The step that goes back is the one that added the chart, so nothing lies on top of it.
    engine.undo();
    expect(engine.chartsOf(0)).toEqual([]);
    engine.destroy();
  });

  it('is not seen through the sheets handed out before', () => {
    const engine = engineWithChart();
    const handed = engine.getSheets();
    engine.updateChart(0, handed[0].charts?.[0].id as string, { format: { colors: ['1B5E3F'] } });
    expect(handed[0].charts?.[0].format).toBeUndefined();
    expect(engine.chartsOf(0)[0].format?.colors).toEqual(['1B5E3F']);
    engine.destroy();
  });

  it('reaches one chart, also when two were added in the moment another went away', () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1);
    const engine = new WorkbookEngine();
    engine.initEmpty('Charts');
    const range = { kind: 'bar' as const, title: 'A1:B2', minRow: 0, maxRow: 1, minCol: 0, maxCol: 1 };
    engine.addChart(0, range);
    engine.addChart(0, range);
    const [first, second] = engine.chartsOf(0);
    engine.removeChart(0, first.id);
    engine.addChart(0, range);
    clock.mockRestore();
    const ids = engine.chartsOf(0).map((entry) => entry.id);
    expect(new Set(ids).size).toBe(2);
    engine.updateChart(0, second.id, { title: 'Only the second' });
    expect(engine.chartsOf(0).map((entry) => entry.title)).toEqual(['Only the second', 'A1:B2']);
    engine.destroy();
  });
});
