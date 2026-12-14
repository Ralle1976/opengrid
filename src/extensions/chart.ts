// The seams of a chart: what draws a kind of chart, and what may change a chart
// before it is drawn. Both work on the SVG the grid draws its charts into; no
// chart of the grid has a canvas.

import type { ComponentType } from 'react';
import type { ChartData } from '../engine/chartData';
import type { ChartFormat, ChartKind } from '../types/chart';

/** The room for the picture of the data, in the units of the SVG. */
export interface ChartPlot {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A value axis: the range it shows and the values it puts a tick on. */
export interface ValueScale {
  min: number;
  max: number;
  ticks: number[];
}

/** A category axis: the middle of the band of every category, in the units of the SVG. */
export interface BandScale {
  kind: 'band';
  centers: number[];
  band: number;
}

export interface ChartScale {
  y: ValueScale;
  x: ValueScale | BandScale;
}

/**
 * What a chart is drawn from and into: its data, its look, the room of its picture
 * in the units of the SVG, the scales the frame drew its axes from, and the language
 * of its numbers. A pie and a radar have no axes, so their scale is null.
 */
export interface ChartSurface {
  kind: ChartKind;
  data: ChartData;
  format: ChartFormat;
  plot: ChartPlot;
  scale: ChartScale | null;
  width: number;
  height: number;
  locale: string;
}

/** Draws one kind of chart into the SVG of its chart; its elements lie in the units of the surface, inside its plot. */
export type ChartSeriesRenderer = ComponentType<ChartSurface>;

/**
 * Changes what a chart is drawn from, before its renderer runs: a trend line adds
 * a series to the data, a second axis gives series a scale of their own. The frame
 * keeps the plot a formatter leaves and fits the scale to the data it leaves.
 */
export type ChartFormatter = (surface: ChartSurface) => ChartSurface;
