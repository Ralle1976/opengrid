// The kinds of chart the grid knows: eleven, each drawn by the grid, each named in both
// languages of the interface, and each kept whole wherever a chart is kept.

import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  CHART_KINDS,
  KINDS_WITH_AXES,
  KINDS_WITH_SLICES,
  sanitizeChartFormat,
  sanitizeCharts,
} from '../../engine/chartFormat';
import { I18nProvider, useI18n } from '../../i18n/I18nContext';
import type { Locale } from '../../i18n/messages';
import type { ChartFormat, ChartKind, SheetChart } from '../../types/chart';
import { BUILT_IN } from './builtinRenderers';
import { chartKindLabel, chartKindOptions } from './kindLabel';

/** `t` as the sheet gets it where the interface speaks `locale`. */
const speakIn = (locale: Locale) => {
  window.localStorage.setItem('opengrid:locale', locale);
  try {
    return renderHook(() => useI18n().t, { wrapper: I18nProvider }).result.current;
  } finally {
    window.localStorage.clear();
  }
};

const chart = (kind: ChartKind): SheetChart => ({
  id: kind,
  kind,
  title: kind,
  minRow: 0,
  maxRow: 2,
  minCol: 0,
  maxCol: 2,
});

const sheet = { rows: 4, cols: 4 };

describe('the kinds of chart the grid knows', () => {
  it('are eleven: the eight from before, then an area, a stacked area and a doughnut', () => {
    expect(CHART_KINDS).toEqual([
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
    ]);
    expect(new Set(CHART_KINDS).size).toBe(11);
  });

  it.each([
    [
      'en',
      [
        'Bar chart',
        'Stacked bar chart',
        'Line chart',
        'Combo chart',
        'Pie chart',
        'Radar chart',
        'Scatter chart',
        'Bubble chart',
        'Area chart',
        'Stacked area chart',
        'Doughnut chart',
      ],
    ],
    [
      'de',
      [
        'Balkendiagramm',
        'Gestapelte Balken',
        'Liniendiagramm',
        'Kombidiagramm',
        'Kreisdiagramm',
        'Netzdiagramm',
        'Punktdiagramm (XY)',
        'Blasendiagramm',
        'Flächendiagramm',
        'Gestapelte Flächen',
        'Ringdiagramm',
      ],
    ],
  ] as const)('name every kind in %s, and no two kinds alike', (locale, names) => {
    const labels = CHART_KINDS.map((kind) => chartKindLabel(kind, speakIn(locale)));
    expect(labels).toEqual(names);
    expect(new Set(labels).size).toBe(names.length);
  });

  it('offer every kind under its name, in the order the grid lists them', () => {
    const t = speakIn('en');
    expect(chartKindOptions(t)).toEqual(CHART_KINDS.map((kind) => ({ kind, label: chartKindLabel(kind, t) })));
  });

  it('are drawn by the grid, each by a renderer of its own', () => {
    expect(Object.keys(BUILT_IN).sort()).toEqual([...CHART_KINDS].sort());
    expect(new Set(Object.values(BUILT_IN)).size).toBe(CHART_KINDS.length);
  });

  it('give the two area kinds axes, as a line has them, and the doughnut none, as a pie has none', () => {
    expect(KINDS_WITH_AXES).toEqual(['bar', 'stackedBar', 'line', 'combo', 'scatter', 'bubble', 'area', 'stackedArea']);
    expect(KINDS_WITH_SLICES).toEqual(['pie', 'doughnut']);
  });

  it('keep a stacked area a kind of its own, not an area with a flag', () => {
    expect(BUILT_IN.stackedArea).not.toBe(BUILT_IN.area);
    expect(sanitizeCharts([chart('stackedArea')], sheet)).toEqual([chart('stackedArea')]);
    // No look of a chart says "stacked": such a part is not kept.
    expect(sanitizeChartFormat({ stacked: true })).toBeUndefined();
    expect(sanitizeChartFormat({ legend: true, stacked: true })).toEqual({ legend: true });
  });

  it("give a doughnut no hole in its look: the hole is the grid's own", () => {
    expect(sanitizeChartFormat({ holeSize: 60 })).toBeUndefined();
    expect(sanitizeChartFormat({ holeSize: 'wide', dataLabels: true })).toEqual({ dataLabels: true });
    // The look of a chart has six parts, and none of them is a hole or a stack.
    const look: ChartFormat = {
      legend: true,
      dataLabels: true,
      gridlines: true,
      xAxisTitle: 'Month',
      yAxisTitle: 'Units',
      colors: ['1B5E3F'],
    };
    expect(Object.keys(sanitizeChartFormat(look) ?? {})).toEqual([
      'legend',
      'dataLabels',
      'gridlines',
      'xAxisTitle',
      'yAxisTitle',
      'colors',
    ]);
    // The compiler holds the same: the lines below are no look of a chart the day one of the two is.
    const noHole: 'holeSize' extends keyof ChartFormat ? never : true = true;
    const noStack: 'stacked' extends keyof ChartFormat ? never : true = true;
    expect([noHole, noStack]).toEqual([true, true]);
  });

  it('keep all three where a chart is kept, with their look', () => {
    const format: ChartFormat = { legend: false, dataLabels: true, colors: ['1B5E3F'] };
    const kept = (['area', 'stackedArea', 'doughnut'] as const).map((kind) => ({ ...chart(kind), format }));
    expect(sanitizeCharts(kept, sheet)).toEqual(kept);
  });
});
