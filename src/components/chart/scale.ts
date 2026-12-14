// The scales of a chart: which values an axis shows, where it puts its ticks, and where
// a value or a category lies in the plot. The ticks land on steps of one, two and five,
// the way a reader counts.

import type { ChartData } from '../../engine/chartData';
import { KINDS_WITH_AXES } from '../../engine/chartFormat';
import { isNumberText } from '../../engine/conditionalFormat';
import type { ChartKind } from '../../types/chart';
import type { BandScale, ChartPlot, ChartScale, ValueScale } from '../../extensions/chart';
import { textWidth, tickText } from './text';

/** One point of a scatter or a bubble: a number of the first column against a value, and what sizes it. */
export interface XyPoint {
  /** The text of the first cell of the row, as the sheet shows it. */
  label: string;
  x: number;
  y: number;
  size: number;
}

/** The room one tick gets, in the units of the SVG. */
const TICK_ROOM_Y = 28;
const TICK_ROOM_X = 44;

function niceStep(span: number, ticks: number): number {
  const raw = span / Math.max(1, ticks);
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / magnitude;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * magnitude;
}

function lowestAndHighest(numbers: number[]): [number, number] {
  let low = Infinity;
  let high = -Infinity;
  for (const number of numbers) {
    if (number < low) low = number;
    if (number > high) high = number;
  }
  return [low, high];
}

/** Lowest and highest value with a little air on both sides, so no point lies on the frame. */
function padded(numbers: number[]): [number, number] {
  const [low, high] = lowestAndHighest(numbers);
  const air = (high - low || Math.abs(high) || 1) * 0.05;
  return [low - air, high + air];
}

/** A value axis from a lowest to a highest value: its range grows to whole steps of the ticks. */
export function niceScale([low, high]: [number, number], length: number, tickRoom: number): ValueScale {
  const step = niceStep(high - low || Math.abs(high) || 1, Math.max(2, Math.floor(length / tickRoom)));
  const min = Math.floor(low / step) * step;
  const max = Math.ceil(high / step) * step;
  const ticks: number[] = [];
  for (let index = 0; index <= Math.round((max - min) / step); index++) {
    ticks.push(Number((min + index * step).toPrecision(12)));
  }
  return { min, max, ticks };
}

/** What a group piles up: the sum of its values above zero and the sum of those below. */
function stackedSums(data: ChartData): number[] {
  const sums: number[] = [];
  for (let position = 0; position < data.categories.length; position++) {
    let above = 0;
    let below = 0;
    for (const series of data.series) {
      const value = series.points[position]?.value ?? 0;
      if (value >= 0) above += value;
      else below += value;
    }
    sums.push(above, below);
  }
  return sums;
}

/**
 * What a scatter or a bubble plots: the value of a series against the number in the first
 * cell of its row. A row whose first cell is no number is left out.
 */
export function xyOf(data: ChartData): XyPoint[][] {
  const sizes = data.series[1]?.points;
  return data.series.map((series) =>
    series.points.flatMap((point, position) => {
      const label = data.categories[position] ?? '';
      if (!isNumberText(label)) return [];
      return [{ label, x: Number(label), y: point.value, size: sizes?.[position]?.value ?? 0 }];
    })
  );
}

/**
 * The scales of a chart over its plot. Bars stand on zero, so their axis reaches it, and
 * so does a stacked area, which piles its series from there. A line, an area, a scatter
 * and a bubble are cut to their values. A pie, a doughnut and a radar have no axes.
 */
export function chartScale(kind: ChartKind, data: ChartData, plot: ChartPlot): ChartScale | null {
  if (!KINDS_WITH_AXES.includes(kind)) return null;
  if (kind === 'scatter' || kind === 'bubble') {
    const sets = xyOf(data);
    const points = (kind === 'bubble' ? sets.slice(0, 1) : sets).flat();
    return {
      y: niceScale(padded(points.map((point) => point.y)), plot.height, TICK_ROOM_Y),
      x: niceScale(padded(points.map((point) => point.x)), plot.width, TICK_ROOM_X),
    };
  }
  const band = plot.width / Math.max(1, data.categories.length);
  const values =
    kind === 'stackedBar' || kind === 'stackedArea'
      ? stackedSums(data)
      : data.series.flatMap((series) => series.points.map((point) => point.value));
  const [low, high] = lowestAndHighest(values);
  const reach =
    kind === 'line' || kind === 'area'
      ? padded(values)
      : ([Math.min(0, low), Math.max(0, high)] as [number, number]);
  return {
    y: niceScale(reach, plot.height, TICK_ROOM_Y),
    x: {
      kind: 'band',
      band,
      centers: Array.from({ length: data.categories.length }, (_, index) => plot.x + (index + 0.5) * band),
    },
  };
}

/**
 * The scale from the middle of a radar to its rim. The values are counted from the middle,
 * which stands for the zero as long as no value lies below it.
 */
export function radarScale(data: ChartData, radius: number): ValueScale {
  const values = data.series.flatMap((series) => series.points.map((point) => point.value));
  const [low, high] = lowestAndHighest(values);
  const reach = low < 0 ? ([Math.min(0, low), Math.max(0, high)] as [number, number]) : padded(values);
  return niceScale(reach, radius, TICK_ROOM_Y);
}

/** The room on the left of the plot for the numbers of the value axis, and for its name. */
export function gutterOf(axis: ValueScale, locale: string, titled: boolean): number {
  const step = axis.ticks[1] - axis.ticks[0];
  let widest = 0;
  for (const tick of axis.ticks) widest = Math.max(widest, textWidth(tickText(tick, step, locale)));
  return Math.max(28, Math.ceil(widest) + 10) + (titled ? 12 : 0);
}

export const isBand = (axis: ValueScale | BandScale): axis is BandScale => 'kind' in axis && axis.kind === 'band';

/** Where a value lies on the value axis. */
export function yAt(axis: ValueScale, plot: ChartPlot, value: number): number {
  return plot.y + plot.height - ((value - axis.min) / (axis.max - axis.min || 1)) * plot.height;
}

/** Where a value lies on a value axis that runs from left to right. */
export function xAt(axis: ValueScale, plot: ChartPlot, value: number): number {
  return plot.x + ((value - axis.min) / (axis.max - axis.min || 1)) * plot.width;
}
