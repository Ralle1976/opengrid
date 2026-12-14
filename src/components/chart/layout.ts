// The room of a chart: where its title stands, how much the legend takes, how much the
// axes take on the left and below, and what is left for the picture. An extension may
// change what a chart is drawn from before it is laid out for good.

import type { ChartPlot, ChartSurface } from '../../extensions/chart';
import { extensionRegistry } from '../../extensions/registry';
import { KINDS_WITH_AXES, KINDS_WITH_SLICES } from '../../engine/chartFormat';
import type { ChartData } from '../../engine/chartData';
import type { ChartFormat, ChartKind } from '../../types/chart';
import { AXIS_TITLE_ROW, CATEGORY_ROW } from './axes';
import { LEGEND_ROW, legendLayout } from './legend';
import type { LegendEntry } from './legend';
import { pieSlices } from './pie';
import { chartScale, gutterOf } from './scale';
import { valueText } from './text';
import { seriesColor } from './theme';

export interface ChartInput {
  kind: ChartKind;
  data: ChartData;
  title: string;
  format: ChartFormat;
  /** The room of the chart, in the units of its SVG. */
  width: number;
  height: number;
  locale: string;
}

const TITLE_ROW = 18;
export const EDGE = 8;
const MIN_PLOT = 24;
/** One line of the legend for every this much of the height of the chart, so that a long legend never eats the picture. */
const HEIGHT_PER_LEGEND_ROW = 60;

/** What the legend of a chart lists: its series, or for a pie or a doughnut its categories with their value and share. A bubble has nothing to list. */
export function legendEntriesOf(surface: Pick<ChartSurface, 'kind' | 'data' | 'format' | 'locale'>): LegendEntry[] {
  if (surface.kind === 'bubble') return [];
  if (KINDS_WITH_SLICES.includes(surface.kind)) {
    return pieSlices(surface.data).map((slice, index) => ({
      name: slice.category,
      color: seriesColor(surface.format, index),
      note: `${valueText(slice.value, surface.locale)} (${slice.percent} %)`,
    }));
  }
  return surface.data.series.map((series, index) => ({ name: series.name, color: seriesColor(surface.format, index) }));
}

/**
 * The room under the picture for the names of the categories and, where the look names
 * them, of the axes. They hang right under the axis that counts them; the legend comes
 * after them at the bottom of the chart.
 */
export function rowsUnderPlot(kind: ChartKind, look: ChartFormat): number {
  if (!KINDS_WITH_AXES.includes(kind)) return 0;
  return CATEGORY_ROW + (look.xAxisTitle || look.yAxisTitle ? AXIS_TITLE_ROW : 0);
}

/** The room on the left of the picture for the numbers of the value axis of the given data. */
function gutterFor(kind: ChartKind, data: ChartData, plotHeight: number, locale: string, titled: boolean): number {
  const scale = chartScale(kind, data, { x: 0, y: 0, width: 1, height: plotHeight });
  return scale ? gutterOf(scale.y, locale, titled) : EDGE;
}

function plotOf(input: ChartInput, kind: ChartKind, look: ChartFormat, entries: LegendEntry[]): ChartPlot {
  const top = input.title.trim() ? TITLE_ROW + 4 : 6;
  // The legend takes the lines its entries need beside one another, never one per entry.
  const { lines } = legendLayout(entries, input.width - 2 * EDGE);
  const legend = look.legend === false ? 0 : Math.min(lines, Math.max(1, Math.floor(input.height / HEIGHT_PER_LEGEND_ROW))) * LEGEND_ROW;
  const height = Math.max(MIN_PLOT, input.height - 2 - rowsUnderPlot(kind, look) - legend - top);
  const left = KINDS_WITH_AXES.includes(kind) ? gutterFor(kind, input.data, height, input.locale, !!look.yAxisTitle) : EDGE;
  return { x: left, y: top, width: Math.max(MIN_PLOT, input.width - left - EDGE), height };
}

/**
 * What a chart is drawn from and into, once every formatter of the registry had its say:
 * laid out, with the axes fitted to what they left. A formatter keeps the room it chose
 * for the picture. The frame only widens the gutter where the numbers it is handed need
 * more, and gives a chart of another kind the rows that kind needs under its picture.
 */
export function framed(input: ChartInput): ChartSurface {
  const plot = plotOf(input, input.kind, input.format, legendEntriesOf(input));
  const first: ChartSurface = { ...input, plot, scale: chartScale(input.kind, input.data, plot) };
  const handed = extensionRegistry.chartFormatters.reduce((surface, change) => change(surface), first);
  const axes = KINDS_WITH_AXES.includes(handed.kind);
  const kept = axes === KINDS_WITH_AXES.includes(input.kind)
    ? handed.plot
    : plotOf(input, handed.kind, handed.format, legendEntriesOf(handed));
  const left = axes ? gutterFor(handed.kind, handed.data, kept.height, handed.locale, !!handed.format.yAxisTitle) : EDGE;
  const room = kept.x >= left ? kept : { ...kept, x: left, width: kept.width - (left - kept.x) };
  return { ...handed, plot: room, scale: chartScale(handed.kind, handed.data, room) };
}
