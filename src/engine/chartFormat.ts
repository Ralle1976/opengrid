// The kinds a chart can have, the look it can wear, and the charts of a sheet as the
// grid can hold them: what comes out of a file or a saved session is cut to that.

import type { ChartFormat, ChartKind, ChartPatch, SheetChart } from '../types/chart';
import type { SheetMeta } from '../types/grid';

/** Every kind of chart the grid knows, in the order the interface offers them. */
export const CHART_KINDS: readonly ChartKind[] = [
  'bar',
  'stackedBar',
  'line',
  'combo',
  'pie',
  'radar',
  'scatter',
  'bubble',
  'area',
  'stackedArea',
  'doughnut',
];

/** The kinds drawn over a category axis and a value axis; a pie, a doughnut and a radar have no axis to name. */
export const KINDS_WITH_AXES: readonly ChartKind[] = [
  'bar',
  'stackedBar',
  'line',
  'combo',
  'scatter',
  'bubble',
  'area',
  'stackedArea',
];

/**
 * The kinds that share a whole among the categories of their first series, one slice for
 * each: a slice wears the colour, so the legend and the colours name the categories, not
 * the series.
 */
export const KINDS_WITH_SLICES: readonly ChartKind[] = ['pie', 'doughnut'];

/** The longest title a chart keeps; a form lets no more be typed. */
export const CHART_TITLE_MAX = 200;
export const AXIS_TITLE_MAX = 100;
/** The most series, or slices of a pie or a doughnut, that can wear a colour of their own. */
export const MAX_CHART_COLORS = 16;

/** A colour as a chart can wear it: six hex digits and nothing else. */
export function chartColorOf(value: unknown): string | undefined {
  return typeof value === 'string' && /^[0-9A-Fa-f]{6}$/.test(value) ? value.toUpperCase() : undefined;
}

function textOf(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value.trim().slice(0, max) || undefined;
}

/**
 * The look of a chart out of a file or a saved session. A part that is not what it
 * should be is left out and the chart wears the default there. The colours belong to
 * their series by place, so the list ends at the first entry that is no colour instead
 * of moving the ones behind it onto other series.
 */
export function sanitizeChartFormat(value: unknown): ChartFormat | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const source = value as Record<string, unknown>;
  const format: ChartFormat = {};
  if (typeof source.legend === 'boolean') format.legend = source.legend;
  if (typeof source.dataLabels === 'boolean') format.dataLabels = source.dataLabels;
  if (typeof source.gridlines === 'boolean') format.gridlines = source.gridlines;
  const xAxisTitle = textOf(source.xAxisTitle, AXIS_TITLE_MAX);
  if (xAxisTitle) format.xAxisTitle = xAxisTitle;
  const yAxisTitle = textOf(source.yAxisTitle, AXIS_TITLE_MAX);
  if (yAxisTitle) format.yAxisTitle = yAxisTitle;
  if (Array.isArray(source.colors)) {
    const colors: string[] = [];
    for (const entry of source.colors.slice(0, MAX_CHART_COLORS)) {
      const color = chartColorOf(entry);
      if (!color) break;
      colors.push(color);
    }
    if (colors.length > 0) format.colors = colors;
  }
  return Object.keys(format).length > 0 ? format : undefined;
}

/**
 * The charts of a sheet out of a file or a saved session: their ranges are cut to the
 * sheet, and a chart without a kind the grid knows is left out. Two charts that came
 * with the same name get different ones, because the name is what an edit addresses.
 */
export function sanitizeCharts(charts: unknown, sheet: { rows: number; cols: number }): SheetChart[] {
  if (!Array.isArray(charts)) return [];
  const seen = new Set<string>();
  const clean: SheetChart[] = [];
  for (const entry of charts as unknown[]) {
    if (!entry || typeof entry !== 'object') continue;
    const chart = entry as SheetChart;
    if (typeof chart.id !== 'string' || !chart.id || !CHART_KINDS.includes(chart.kind)) continue;
    if (![chart.minRow, chart.maxRow, chart.minCol, chart.maxCol].every((edge) => Number.isInteger(edge))) {
      continue;
    }
    const minRow = Math.max(0, Math.min(chart.minRow, sheet.rows - 1));
    const maxRow = Math.min(sheet.rows - 1, Math.max(chart.maxRow, minRow));
    const minCol = Math.max(0, Math.min(chart.minCol, sheet.cols - 1));
    const maxCol = Math.min(sheet.cols - 1, Math.max(chart.maxCol, minCol));
    let id = chart.id;
    while (seen.has(id)) id = `${id}-${clean.length + 1}`;
    seen.add(id);
    const format = sanitizeChartFormat(chart.format);
    clean.push({
      id,
      kind: chart.kind,
      title: textOf(chart.title, CHART_TITLE_MAX) ?? '',
      minRow,
      maxRow,
      minCol,
      maxCol,
      ...(format ? { format } : {}),
    });
  }
  return clean;
}

/**
 * Changes a chart of the sheet where it stands. The parts of the look a patch names are
 * laid over the ones the chart wears; the rest stays. The changed chart goes through the
 * same check as one that comes out of a file, and one that would not be whole any more
 * stays as it was.
 */
export function applyChartPatch(sheet: SheetMeta, id: string, patch: ChartPatch): void {
  if (!sheet.charts) return;
  sheet.charts = sheet.charts.map((chart) => {
    if (chart.id !== id) return chart;
    return (
      sanitizeCharts(
        [
          {
            ...chart,
            title: patch.title ?? chart.title,
            kind: patch.kind ?? chart.kind,
            format: { ...chart.format, ...patch.format },
          },
        ],
        sheet
      )[0] ?? chart
    );
  });
}

/** A chart as it is handed out: a copy, down to the colours of its series. */
export function copyChart(chart: SheetChart): SheetChart {
  const format = chart.format;
  if (!format) return { ...chart };
  return {
    ...chart,
    format: format.colors ? { ...format, colors: [...format.colors] } : { ...format },
  };
}
