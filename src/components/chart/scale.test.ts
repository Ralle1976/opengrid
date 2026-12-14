// The scales of a chart: which values an axis reaches, where its ticks lie, and where a
// value or a category lies in the plot.

import { describe, expect, it } from 'vitest';
import type { ChartPlot } from '../../extensions/chart';
import { chartOf } from './testFixtures';
import { chartScale, gutterOf, isBand, radarScale, xAt, xyOf, yAt } from './scale';

const plot: ChartPlot = { x: 40, y: 22, width: 240, height: 130 };

describe('the scales of a chart', () => {
  it('counts a bar chart from zero, in steps of two, with a band for every category', () => {
    const scale = chartScale('bar', chartOf(['a', 'b', 'c'], [3, 7, 5]), plot);
    expect(scale?.y).toEqual({ min: 0, max: 8, ticks: [0, 2, 4, 6, 8] });
    expect(scale?.x).toEqual({ kind: 'band', band: 80, centers: [80, 160, 240] });
    expect(scale && isBand(scale.x) ? scale.x.centers : []).toHaveLength(3);
  });

  it('reaches below zero where a value lies below it', () => {
    expect(chartScale('bar', chartOf(['a', 'b'], [-3, 7]), plot)?.y).toEqual({
      min: -5,
      max: 10,
      ticks: [-5, 0, 5, 10],
    });
  });

  it('cuts a line to its values, with air on both sides', () => {
    expect(chartScale('line', chartOf(['a', 'b', 'c'], [3, 7, 5]), plot)?.y).toEqual({
      min: 2,
      max: 8,
      ticks: [2, 4, 6, 8],
    });
  });

  it('lets a stacked bar reach the sum of what is piled up in its group', () => {
    const piled = chartOf(['a', 'b'], [3, -2], [4, 5]);
    expect(chartScale('bar', piled, plot)?.y.max).toBe(6);
    expect(chartScale('stackedBar', piled, plot)?.y).toEqual({ min: -5, max: 10, ticks: [-5, 0, 5, 10] });
  });

  it('cuts an area to its values as a line is cut, and lets a stacked area reach the sum of its group as a stacked bar does', () => {
    const line = chartOf(['a', 'b', 'c'], [3, 7, 5]);
    expect(chartScale('area', line, plot)?.y).toEqual(chartScale('line', line, plot)?.y);

    const piled = chartOf(['a', 'b'], [3, -2], [4, 5]);
    expect(chartScale('area', piled, plot)?.y).toEqual({ min: -4, max: 6, ticks: [-4, -2, 0, 2, 4, 6] });
    expect(chartScale('stackedArea', piled, plot)?.y).toEqual({ min: -5, max: 10, ticks: [-5, 0, 5, 10] });
  });

  it('gives a pie, a doughnut and a radar no axes', () => {
    const shared = chartOf(['a', 'b'], [3, 7]);
    expect(chartScale('pie', shared, plot)).toBeNull();
    expect(chartScale('doughnut', shared, plot)).toBeNull();
    expect(chartScale('radar', shared, plot)).toBeNull();
  });

  it('counts a scatter along two value axes and leaves out a row whose first cell is no number', () => {
    const points = xyOf(chartOf(['1', '2', 'x'], [10, 20, 30], [5, 6, 7]));
    expect(points[0].map((point) => point.x)).toEqual([1, 2]);
    expect(points[0].map((point) => point.size)).toEqual([5, 6]);
    expect(points[1].map((point) => point.y)).toEqual([5, 6]);

    const scale = chartScale('scatter', chartOf(['1', '2', '3'], [10, 20, 30], [5, 6, 7]), plot);
    const along = scale && !isBand(scale.x) ? scale.x : null;
    expect(along).toEqual({ min: 0.5, max: 3.5, ticks: [0.5, 1, 1.5, 2, 2.5, 3, 3.5] });
    expect(scale?.y).toEqual({ min: 0, max: 40, ticks: [0, 10, 20, 30, 40] });
  });

  it('fits a bubble chart to its first series alone', () => {
    const sized = chartOf(['1', '2'], [10, 20], [90, 6]);
    expect(chartScale('bubble', sized, plot)?.y.max).toBe(25);
    expect(chartScale('scatter', sized, plot)?.y.max).toBe(100);
  });

  it('counts a radar from its middle', () => {
    expect(radarScale(chartOf(['a', 'b', 'c'], [2, 4, 6]), 80)).toEqual({ min: 0, max: 10, ticks: [0, 5, 10] });
    expect(radarScale(chartOf(['a', 'b'], [-4, 6]), 80)).toEqual({ min: -5, max: 10, ticks: [-5, 0, 5, 10] });
  });

  it('gives the value axis the room its numbers need, and more for its name', () => {
    const whole = { min: 0, max: 10, ticks: [0, 5, 10] };
    const quarter = { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1] };
    expect(gutterOf(whole, 'en-US', false)).toBe(28);
    expect(gutterOf(quarter, 'en-US', false)).toBe(31);
    expect(gutterOf(quarter, 'en-US', true)).toBe(43);
  });

  it('places a value on its axis', () => {
    const axis = { min: 0, max: 10, ticks: [0, 10] };
    expect(yAt(axis, plot, 0)).toBe(152);
    expect(yAt(axis, plot, 10)).toBe(22);
    expect(xAt(axis, plot, 5)).toBe(160);
  });
});
