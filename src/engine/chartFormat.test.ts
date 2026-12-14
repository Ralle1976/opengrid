import { describe, expect, it } from 'vitest';
import type { SheetChart } from '../types/chart';
import type { SheetMeta } from '../types/grid';
import { applyChartPatch, copyChart, sanitizeChartFormat, sanitizeCharts } from './chartFormat';

const size = { rows: 40, cols: 12 };

const chart = (overrides: Partial<SheetChart> = {}): SheetChart => ({
  id: 'chart-1',
  kind: 'bar',
  title: 'A1:C3',
  minRow: 0,
  maxRow: 2,
  minCol: 0,
  maxCol: 2,
  ...overrides,
});

const pageOf = (charts: SheetChart[]): SheetMeta => ({
  id: 'sheet-1',
  name: 'Sheet1',
  ...size,
  colWidths: {},
  styles: {},
  frozenRows: 0,
  frozenCols: 0,
  merges: [],
  charts,
});

const format = {
  legend: false,
  dataLabels: true,
  gridlines: false,
  xAxisTitle: 'Month',
  yAxisTitle: 'Units',
  colors: ['1B5E3F', '3D6B8C'],
};

describe('the charts of a sheet as the grid can hold them', () => {
  it('keeps a chart of a kind the grid knows, with its look', () => {
    expect(sanitizeCharts([chart({ kind: 'scatter', format })], size)).toEqual([
      chart({ kind: 'scatter', format }),
    ]);
  });

  it('leaves out a chart without a kind the grid knows, a name, or whole bounds', () => {
    const unknown = chart({ id: 'unknown', kind: 'funnel' as SheetChart['kind'] });
    const nameless = chart({ id: '' });
    const torn = chart({ id: 'torn', minRow: 0.5 });
    expect(sanitizeCharts([unknown, nameless, torn, chart()], size)).toEqual([chart()]);
  });

  it('cuts the range of a chart to the sheet', () => {
    const [far] = sanitizeCharts([chart({ minRow: -4, maxRow: 900, minCol: -2, maxCol: 99 })], size);
    expect([far.minRow, far.maxRow, far.minCol, far.maxCol]).toEqual([0, 39, 0, 11]);
  });

  it('gives two charts that came with the same name different ones', () => {
    const [first, second] = sanitizeCharts([chart({ id: 'a' }), chart({ id: 'a' })], size);
    expect([first.id, second.id]).toEqual(['a', 'a-2']);
  });

  it('keeps what is a chart among what is not', () => {
    expect(sanitizeCharts(['chart', null, 7, chart()], size)).toEqual([chart()]);
    expect(sanitizeCharts(undefined, size)).toEqual([]);
  });
});

describe('the look of a chart', () => {
  it('takes a part that is not what it should be as not set', () => {
    expect(sanitizeChartFormat({ legend: 'no', dataLabels: true, xAxisTitle: '   ', colors: 'FF0000' })).toEqual(
      { dataLabels: true }
    );
  });

  it('ends the colours at the first entry that is no colour', () => {
    expect(sanitizeChartFormat({ colors: ['ff0000', 'blue', '00FF00'] })).toEqual({ colors: ['FF0000'] });
  });

  it('cuts a title to its length', () => {
    expect(sanitizeChartFormat({ yAxisTitle: 'x'.repeat(150) })?.yAxisTitle).toHaveLength(100);
  });

  it('is absent when nothing of it is left', () => {
    expect(sanitizeChartFormat({ legend: 'true', colors: [] })).toBeUndefined();
    expect(sanitizeChartFormat(undefined)).toBeUndefined();
  });
});

describe('a change of a chart', () => {
  it('changes the title and the kind and leaves the rest', () => {
    const page = pageOf([chart({ format: { legend: false } })]);
    applyChartPatch(page, 'chart-1', { title: 'Planned against actual', kind: 'line' });
    expect(page.charts).toEqual([
      chart({ title: 'Planned against actual', kind: 'line', format: { legend: false } }),
    ]);
  });

  it('lays the parts of the look over the old ones, and a part set to nothing goes', () => {
    const page = pageOf([
      chart({ format: { legend: false, dataLabels: true, xAxisTitle: 'Month', colors: ['1B5E3F'] } }),
    ]);
    applyChartPatch(page, 'chart-1', {
      format: { legend: true, xAxisTitle: undefined, colors: ['3D6B8C', 'A15C2E'] },
    });
    expect(page.charts?.[0].format).toEqual({
      legend: true,
      dataLabels: true,
      colors: ['3D6B8C', 'A15C2E'],
    });
  });

  it('leaves the other charts alone, and the sheet when no chart has the name', () => {
    const other = chart({ id: 'chart-2', kind: 'pie' });
    const page = pageOf([other]);
    applyChartPatch(page, 'chart-1', { title: 'Nowhere' });
    expect(page.charts).toEqual([other]);
  });

  it('leaves a chart as it was when the change would not be whole', () => {
    const page = pageOf([chart()]);
    applyChartPatch(page, 'chart-1', { kind: 'funnel' as SheetChart['kind'], title: 'Gone' });
    expect(page.charts).toEqual([chart()]);
  });
});

describe('a chart as it is handed out', () => {
  it('is a copy, down to its colours', () => {
    const original = chart({ format: { colors: ['1B5E3F'] } });
    const copy = copyChart(original);
    expect(copy).toStrictEqual(original);
    expect(copy.format?.colors).not.toBe(original.format?.colors);
    expect(copyChart(chart())).toStrictEqual(chart());
  });
});
