// A chart as the grid draws it: what the look names - the colours of the series,
// the titles of the axes, the language of the numbers, and the values at the marks.

import { afterEach, describe, expect, it } from 'vitest';
import { extensionRegistry } from '../../extensions/registry';
import { chartOf } from './testFixtures';
import { roomFor } from './text';
import { draw, sales } from './ChartSvgFixture';

describe('a chart and its look', () => {
  afterEach(() => {
    extensionRegistry.chartSeriesRenderers = new Map();
    extensionRegistry.chartFormatters = [];
  });
  it('paints a series in the colour its look names, and the rest from the grid', () => {
    const colors = draw('bar', sales, { format: { colors: ['ff0000', '00ff00'] } })
      .marks('bar')
      .map((bar) => bar.getAttribute('fill'));
    expect(colors).toEqual(Array.from({ length: 4 }, () => '#FF0000').concat(Array.from({ length: 4 }, () => '#00FF00')));
    // A colour that is no colour ends the list: the series behind it wear the grid's.
    expect(draw('bar', sales, { format: { colors: ['ff0000', 'no colour'] } }).marks('bar')[4].getAttribute('fill')).toBe(
      '#3d6b8c',
    );
  });

  it('names the axes of a chart that has them', () => {
    const named = draw('bar', sales, { format: { xAxisTitle: 'Quarter', yAxisTitle: 'Units' } });
    expect(named.texts('axisTitle')).toEqual(['Quarter', 'Units']);
    expect(named.marks('category')).toHaveLength(4);
    expect(draw('radar', sales, { format: { xAxisTitle: 'Quarter' } }).marks('axisTitle')).toHaveLength(0);
  });

  it('cuts the name of an axis short where the room of its axis ends', () => {
    const named = draw('bar', sales, { format: { xAxisTitle: 'x'.repeat(120), yAxisTitle: 'y'.repeat(120) } });
    const [up, across] = named.marks('axis');
    const [x, y] = named.texts('axisTitle');
    expect(x).toHaveLength(roomFor(Number(across.getAttribute('x2')) - Number(across.getAttribute('x1'))));
    expect(y).toHaveLength(roomFor(Number(up.getAttribute('y2')) - Number(up.getAttribute('y1'))));
    expect(x.endsWith('…') && y.endsWith('…')).toBe(true);
  });

  it('writes the numbers of the axes in the language of the chart', () => {
    const small = chartOf(['a', 'b', 'c'], [0.25, 0.5, 1]);
    expect(draw('bar', small, { locale: 'de-DE' }).texts('tick')).toContain('0,2');
    expect(draw('bar', small).texts('tick')).toContain('0.2');
  });

  it('writes the value on a bar where there is room for it, and leaves it out where there is none', () => {
    expect(draw('bar', chartOf(['a', 'b'], [3, 7]), { format: { dataLabels: true } }).texts('label')).toEqual(['3', '7']);
    const narrow = chartOf(
      Array.from({ length: 40 }, (_, index) => `r${index}`),
      Array.from({ length: 40 }, (_, index) => index + 10),
    );
    expect(draw('bar', narrow, { format: { dataLabels: true } }).marks('label')).toHaveLength(0);
  });

  it('writes the value inside a bar that reaches the top of the plot, where it would not fit over it', () => {
    const topped = draw('bar', chartOf(['a', 'b'], [10, 20]), { format: { dataLabels: true } });
    expect(topped.texts('label')).toEqual(['10', '20']);
    expect(topped.marks('label').map((label) => label.getAttribute('fill'))).toEqual(['#71706a', '#ffffff']);
    const [over, inside] = topped.marks('label').map((label) => Number(label.getAttribute('y')));
    const tops = topped.marks('bar').map((bar) => Number(bar.getAttribute('y')));
    expect(over).toBeLessThan(tops[0]);
    expect(inside).toBeGreaterThan(tops[1]);
  });

  it('writes the value inside a piled bar, in the colour of what lies behind it', () => {
    const piled = draw('stackedBar', chartOf(['a'], [3], [4]), { format: { dataLabels: true } });
    expect(piled.texts('label')).toEqual(['3', '4']);
    expect(piled.marks('label').map((label) => label.getAttribute('fill'))).toEqual(['#ffffff', '#ffffff']);
  });

  it('shares a pie by amount and lists its categories with their value and share', () => {
    const pie = draw('pie');
    expect(pie.texts('legend')).toEqual(['Q110 (14 %)', 'Q220 (29 %)', 'Q315 (21 %)', 'Q425 (36 %)']);
    expect(draw('pie', sales, { format: { dataLabels: true } }).texts('label')).toEqual(['14%', '29%', '21%', '36%']);
    // The whole pie as one slice is two half circles: an arc back to its own angle draws nothing.
    const whole = draw('pie', chartOf(['only'], [5])).marks('slice')[0].getAttribute('d') ?? '';
    expect(whole.match(/A/g)).toHaveLength(2);
  });
});
