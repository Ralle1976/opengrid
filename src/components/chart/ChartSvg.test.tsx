// A chart as the grid draws it: which marks each kind draws, the name over the
// picture, and the room the marks and the legend share.

import { afterEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import type { ChartKind } from '../../types/chart';
import { extensionRegistry } from '../../extensions/registry';
import { chartOf } from './testFixtures';
import { draw, name, sales } from './ChartSvgFixture';

describe('a chart as the grid draws it', () => {
  afterEach(() => {
    extensionRegistry.chartSeriesRenderers = new Map();
    extensionRegistry.chartFormatters = [];
  });

  it('is a picture named after its title, cut short where the room ends', () => {
    const chart = draw('bar');
    expect(screen.getByRole('img', { name: 'Sales' })).toBeTruthy();
    expect(name(chart)).toBe('Sales');
    const long = name(draw('bar', sales, { title: 'x'.repeat(120) })) ?? '';
    expect(long).toHaveLength(51);
    expect(long.endsWith('…')).toBe(true);
    expect(name(draw('bar', sales, { title: '' }))).toBeUndefined();
  });

  it.each([
    ['bar', { bar: 8, category: 4, axis: 2 }],
    ['stackedBar', { bar: 8 }],
    ['line', { line: 2, point: 8 }],
    ['combo', { bar: 4, line: 1, point: 4 }],
    ['pie', { slice: 4, axis: 0 }],
    ['radar', { polygon: 2, spoke: 4, point: 8, axis: 0 }],
    ['area', { area: 2, line: 2, point: 8 }],
    ['stackedArea', { area: 2, line: 2, point: 8 }],
    ['doughnut', { slice: 4, axis: 0 }],
  ] as const)('draws a %s chart from its own marks', (kind, expected) => {
    const chart = draw(kind);
    for (const [mark, count] of Object.entries(expected)) expect(chart.marks(mark), mark).toHaveLength(count);
  });

  it('draws a scatter from every series and a bubble chart from the first', () => {
    const xy = chartOf(['1', '2', '3', '4'], [10, 20, 15, 25], [12, 18, 22, 19]);
    expect(draw('scatter', xy).marks('point')).toHaveLength(8);
    const sized = draw('bubble', chartOf(['1', '2', '3', '4'], [10, 20, 15, 25], [5, 100, 10, 20]));
    const radii = sized.marks('bubble').map((bubble) => Number(bubble.getAttribute('r')));
    expect(radii).toHaveLength(4);
    expect(Math.max(...radii)).toBe(radii[1]);
    expect(Math.min(...radii)).toBe(radii[0]);
    // A bubble has no series to list, so its legend stays empty.
    expect(sized.marks('legend')).toHaveLength(0);
  });

  it('piles the bars of a group on top of one another', () => {
    const edges = (kind: ChartKind) => new Set(draw(kind).marks('bar').map((bar) => bar.getAttribute('x'))).size;
    expect(edges('stackedBar')).toBe(4);
    expect(edges('bar')).toBe(8);
  });

  it('keeps a combo of one series as bars', () => {
    const lone = draw('combo', chartOf(['a', 'b'], [3, 7]));
    expect(lone.marks('bar')).toHaveLength(2);
    expect(lone.marks('line')).toHaveLength(0);
  });

  it('draws the line of the zero where the scale holds it', () => {
    expect(draw('bar', chartOf(['a', 'b'], [3, -2])).marks('zero')).toHaveLength(1);
    expect(draw('bar').marks('zero')).toHaveLength(1);
    expect(draw('line', chartOf(['a', 'b', 'c'], [3, 7, 5])).marks('zero')).toHaveLength(0);
  });

  it('leaves the gridlines and the legend out where the look says so', () => {
    expect(draw('bar').marks('gridline').length).toBeGreaterThan(0);
    expect(draw('bar').marks('legend')).toHaveLength(2);
    const plain = draw('bar', sales, { format: { gridlines: false, legend: false } });
    expect(plain.marks('gridline')).toHaveLength(0);
    expect(plain.marks('axis')).toHaveLength(2);
    expect(plain.marks('legend')).toHaveLength(0);
  });

  it('gives a long legend only as many rows as the chart has room for', () => {
    const ten = chartOf(['a', 'b'], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11]);
    expect(draw('bar', ten).marks('legend')).toHaveLength(9);
    expect(draw('bar', ten, { height: 120 }).marks('legend')).toHaveLength(6);
  });

  it('gives the picture the room a legend that fits beside itself does not need', () => {
    const axisOf = (series: number[][]) => Number(draw('bar', chartOf(['a', 'b'], ...series)).marks('axis')[1].getAttribute('y1'));
    const few = axisOf([[1, 2], [3, 4]]);
    // Seven series take three lines where two take one: the picture stands two lines higher.
    expect(axisOf([[1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 12], [13, 14]])).toBe(few - 26);
  });

  it('lays the numbers of the scale of a radar over its series, on a rim of the paper', () => {
    const radar = draw('radar');
    const drawn = radar.svg.innerHTML;
    expect(drawn.indexOf('data-mark="tick"')).toBeGreaterThan(drawn.indexOf('data-mark="polygon"'));
    for (const tick of radar.marks('tick')) expect(tick.getAttribute('paint-order')).toBe('stroke');
  });

  it('cases the line of a combo in the paper, with what it writes, and leaves a line of its own bare', () => {
    const rimmed = (kind: ChartKind) =>
      draw(kind, sales, { format: { dataLabels: true } })
        .marks('label')
        .filter((label) => label.getAttribute('paint-order') === 'stroke')
        .map((label) => label.textContent);
    expect(rimmed('combo')).toEqual(['12', '18', '22', '19']);
    expect(rimmed('line')).toEqual([]);
    // The rim is a path of its own before the line, wider than it, and no mark of its own.
    const paths = draw('combo').svg.querySelectorAll('path:not([data-mark])');
    expect(paths).toHaveLength(1);
    expect(Number(paths[0].getAttribute('stroke-width'))).toBeGreaterThan(2);
    expect(draw('line').svg.querySelectorAll('path:not([data-mark])')).toHaveLength(0);
  });

  it('hangs the numbers at both ends of a value axis inward from its ends', () => {
    const anchors = draw('scatter', chartOf(['1', '2000', '4000000'], [3, 5, 7]))
      .marks('tick')
      .map((tick) => tick.getAttribute('text-anchor'));
    expect(anchors.at(-1)).toBe('end');
    expect(anchors.filter((anchor) => anchor === 'start')).toHaveLength(1);
  });
});
