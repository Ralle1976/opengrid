// The registry of extensions in front of the drawing of a chart: the renderer a
// kind can bring and the formatters that reshape a chart before it is drawn.

import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ChartFormatter, ChartSurface } from '../../extensions/chart';
import { extensionRegistry } from '../../extensions/registry';
import { chartOf } from './testFixtures';
import { draw, sales } from './ChartSvgFixture';

describe('what the registry holds', () => {
  afterEach(() => {
    extensionRegistry.chartSeriesRenderers = new Map();
    extensionRegistry.chartFormatters = [];
  });

  it('draws a kind through the renderer the registry holds for it', () => {
    const Own: React.FC<ChartSurface> = () => <rect data-mark="own" x="1" y="1" width="4" height="4" />;
    extensionRegistry.chartSeriesRenderers.set('bar', Own);
    const chart = draw('bar');
    expect(chart.marks('own')).toHaveLength(1);
    expect(chart.marks('bar')).toHaveLength(0);
    // A kind nobody took keeps the drawing of the grid.
    expect(draw('line').marks('line')).toHaveLength(2);
  });

  it('hands a chart to every formatter first and fits the axes to what they leave', () => {
    const huge = { name: 'Huge', points: sales.categories.map((label) => ({ label, value: 100 })) };
    const adds: ChartFormatter = (surface) => ({ ...surface, data: { ...surface.data, series: [...surface.data.series, huge] } });
    const greys: ChartFormatter = (surface) => ({ ...surface, format: { ...surface.format, colors: ['808080'] } });
    extensionRegistry.chartFormatters.push(adds, greys);
    const chart = draw('bar');
    expect(chart.marks('bar')).toHaveLength(12);
    expect(chart.marks('legend')).toHaveLength(3);
    expect(chart.texts('tick')).toContain('100');
    expect(chart.marks('bar')[0].getAttribute('fill')).toBe('#808080');
  });

  it('lets a formatter keep the room it chose for the picture', () => {
    const moves = (x: number, width: number): ChartFormatter => (surface) => ({ ...surface, plot: { ...surface.plot, x, width } });
    extensionRegistry.chartFormatters.push(moves(60, 180));
    expect(draw('bar').marks('axis')[0].getAttribute('x1')).toBe('60');
    // Numbers wider than the room the formatter left push the picture to the right.
    extensionRegistry.chartFormatters = [moves(4, 236)];
    expect(draw('bar', chartOf(['a', 'b'], [100000, 250000])).marks('axis')[0].getAttribute('x1')).toBe('31');
  });

  it('gives a chart of another kind what that kind needs under its picture', () => {
    extensionRegistry.chartFormatters.push((surface) => ({ ...surface, kind: 'bar' }));
    const turned = draw('pie');
    expect(turned.marks('axis')).toHaveLength(2);
    expect(turned.marks('bar')).toHaveLength(8);
    expect(turned.marks('slice')).toHaveLength(0);
  });
});