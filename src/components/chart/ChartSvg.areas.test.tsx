// A chart as the grid draws it: the areas under the lines, the doughnut as a ring,
// and the empty frames where nothing plots.

import { afterEach, describe, expect, it } from 'vitest';
import { extensionRegistry } from '../../extensions/registry';
import { ROOM_HEIGHT, ROOM_WIDTH } from './room';
import { chartOf } from './testFixtures';
import { boxOf, draw, gapOf, pointsOf, radiiOf, sales } from './ChartSvgFixture';

describe('a chart of areas, doughnuts and empty frames', () => {
  afterEach(() => {
    extensionRegistry.chartSeriesRenderers = new Map();
    extensionRegistry.chartFormatters = [];
  });
  it('leaves a pie of nothing as an empty ring', () => {
    const ring = draw('pie', chartOf(['a', 'b'], [0, 0]));
    expect(ring.marks('ring')).toHaveLength(1);
    expect(ring.marks('slice')).toHaveLength(0);
  });

  it('fills the room under the line of every series down to the value axis, flat and in the colour of its series', () => {
    const chart = draw('area');
    const areas = chart.marks('area');
    expect(areas.map((area) => area.getAttribute('fill'))).toEqual(['#1b5e3f', '#3d6b8c']);
    expect(chart.svg.querySelector('linearGradient, radialGradient')).toBeNull();
    // The axis across the foot of the plot.
    const foot = Number(chart.marks('axis')[1].getAttribute('y1')).toFixed(2);
    areas.forEach((area, series) => {
      const corners = pointsOf(area);
      // A closed outline: along the line to the right, and back along the axis to the left.
      expect((area.getAttribute('d') ?? '').endsWith('Z')).toBe(true);
      const along = corners.map(([x]) => x);
      expect(along.slice(4)).toEqual(along.slice(0, 4).reverse());
      expect(along[0]).toBeLessThan(along[3]);
      expect(corners.slice(4).map(([, y]) => y.toFixed(2))).toEqual(Array.from({ length: 4 }, () => foot));
      expect(corners.slice(0, 4)).toEqual(pointsOf(chart.marks('line')[series]));
      // The fill lets the paper and what was drawn before it through.
      expect(Number(area.getAttribute('fill-opacity'))).toBeLessThan(1);
    });
    expect(areas.map((area) => area.querySelector('title')?.textContent)).toEqual(['Series 1', 'Series 2']);
  });

  it('piles the areas of a group on one another: the top of one series is the base of the next', () => {
    const data = chartOf(['a', 'b'], [3, 5], [4, 2]);
    const chart = draw('stackedArea', data);
    const [first, second] = chart.marks('area').map(pointsOf);
    const zero = Number(chart.marks('zero')[0].getAttribute('y1')).toFixed(2);
    // The first series stands on the zero; the second stands on the top of the first.
    expect(first.slice(2).map(([, y]) => y.toFixed(2))).toEqual([zero, zero]);
    expect(second.slice(2)).toEqual(first.slice(0, 2).reverse());
    // A series lies over what the ones before it pile up to, not over its own worth.
    const flat = pointsOf(draw('area', data).marks('area')[1]);
    expect(second[0][1]).toBeLessThan(flat[0][1]);
  });

  it('lets what lies below zero hang from the zero downwards in a stacked area', () => {
    const chart = draw('stackedArea', chartOf(['a', 'b'], [3, 5], [-2, -4]));
    const zero = Number(chart.marks('zero')[0].getAttribute('y1'));
    const [above, below] = chart.marks('area').map(pointsOf);
    // Both stand on the line of the zero: one over it, the other under it.
    expect(above.slice(2).map(([, y]) => y.toFixed(2))).toEqual([zero.toFixed(2), zero.toFixed(2)]);
    expect(below.slice(2).map(([, y]) => y.toFixed(2))).toEqual([zero.toFixed(2), zero.toFixed(2)]);
    expect(Math.max(...above.slice(0, 2).map(([, y]) => y))).toBeLessThan(zero);
    expect(Math.min(...below.slice(0, 2).map(([, y]) => y))).toBeGreaterThan(zero);
  });

  it('stands a plain area on the zero where its values cross it, so that no area crosses the zero', () => {
    const chart = draw('area', chartOf(['a', 'b'], [3, 5], [-2, -4]));
    const zero = Number(chart.marks('zero')[0].getAttribute('y1')).toFixed(2);
    const [above, below] = chart.marks('area').map(pointsOf);
    // What lies over the zero fills down to it, and what lies under it up to it.
    expect(above.slice(2).map(([, y]) => y.toFixed(2))).toEqual([zero, zero]);
    expect(below.slice(2).map(([, y]) => y.toFixed(2))).toEqual([zero, zero]);
  });

  it('gives both area kinds the axes, the gridlines and the legend of a line chart', () => {
    for (const kind of ['area', 'stackedArea'] as const) {
      const chart = draw(kind, sales, { format: { xAxisTitle: 'Quarter', yAxisTitle: 'Units' } });
      expect(chart.marks('axis')).toHaveLength(2);
      expect(chart.marks('gridline').length).toBeGreaterThan(0);
      expect(chart.marks('category')).toHaveLength(4);
      expect(chart.texts('axisTitle')).toEqual(['Quarter', 'Units']);
      expect(chart.texts('legend')).toEqual(['Series 1', 'Series 2']);
      // The swatch of a series and its area wear one colour.
      expect(chart.marks('legend').map((entry) => entry.querySelector('rect')?.getAttribute('fill'))).toEqual(
        chart.marks('area').map((area) => area.getAttribute('fill')),
      );
      const bare = draw(kind, sales, { format: { gridlines: false, legend: false } });
      expect(bare.marks('gridline')).toHaveLength(0);
      expect(bare.marks('legend')).toHaveLength(0);
      expect(bare.marks('area')).toHaveLength(2);
    }
  });

  it('writes the value of every point over it, as a line chart does, also where the point lies over a pile', () => {
    const look = { format: { dataLabels: true } };
    const values = ['10', '20', '15', '25', '12', '18', '22', '19'];
    const flat = draw('area', sales, look);
    const piled = draw('stackedArea', sales, look);
    expect(flat.texts('label')).toEqual(values);
    expect(piled.texts('label')).toEqual(values);
    piled.marks('label').forEach((label, index) => {
      const point = piled.marks('point')[index];
      expect(label.getAttribute('x')).toBe(point.getAttribute('cx'));
      expect(Number(label.getAttribute('y')) + 7).toBeCloseTo(Number(point.getAttribute('cy')), 1);
    });
    // A point of the second series lies over what both pile up to, and still tells its own value.
    expect(Number(piled.marks('point')[4].getAttribute('cy'))).toBeLessThan(Number(flat.marks('point')[4].getAttribute('cy')));
    expect(piled.marks('point')[4].querySelector('title')?.textContent).toBe('Series 2: Q1 12');
  });

  it('draws a doughnut as a ring whose hole is two fifths of its rim, and gives it no axes', () => {
    const chart = draw('doughnut', sales, { format: { xAxisTitle: 'Quarter', yAxisTitle: 'Units' } });
    expect(chart.marks('axis')).toHaveLength(0);
    expect(chart.marks('gridline')).toHaveLength(0);
    expect(chart.marks('axisTitle')).toHaveLength(0);
    expect(chart.marks('slice')).toHaveLength(4);
    for (const slice of chart.marks('slice')) {
      // An outer arc and an inner one.
      const radii = radiiOf(slice);
      expect(radii).toHaveLength(2);
      const [hole, rim] = radii;
      expect(hole / rim).toBeGreaterThanOrEqual(0.4);
      expect(hole / rim).toBeCloseTo(0.4, 8);
      // Both ends of a slice step in from the rim to the hole by the width of the ring.
      const [rimFrom, rimTo, holeTo, holeFrom] = pointsOf(slice);
      expect(Math.hypot(rimTo[0] - holeTo[0], rimTo[1] - holeTo[1])).toBeCloseTo(rim - hole, 1);
      expect(Math.hypot(rimFrom[0] - holeFrom[0], rimFrom[1] - holeFrom[1])).toBeCloseTo(rim - hole, 1);
    }
  });

  it('reads a doughnut as a pie does: its legend, its colours, its shares, and its rule for a thin slice', () => {
    const doughnut = draw('doughnut');
    const pie = draw('pie');
    expect(doughnut.texts('legend')).toEqual(['Q110 (14 %)', 'Q220 (29 %)', 'Q315 (21 %)', 'Q425 (36 %)']);
    expect(doughnut.marks('legend').map((entry) => entry.innerHTML)).toEqual(pie.marks('legend').map((entry) => entry.innerHTML));
    expect(doughnut.marks('slice').map((slice) => slice.getAttribute('fill'))).toEqual(['#1b5e3f', '#3d6b8c', '#a15c2e', '#5f6b3a']);
    const tips = (chart: ReturnType<typeof draw>) => chart.marks('slice').map((slice) => slice.querySelector('title')?.textContent);
    expect(tips(doughnut)).toEqual(tips(pie));
    // A slice too thin to be named leaves its share to the legend.
    const look = { format: { dataLabels: true } };
    const thin = chartOf(['a', 'b', 'c', 'd'], [1, 30, 30, 39]);
    expect(draw('doughnut', thin, look).texts('label')).toEqual(['30%', '30%', '39%']);
    expect(draw('pie', thin, look).texts('label')).toEqual(['30%', '30%', '39%']);
  });

  it('writes the share of a doughnut outside its ring, where no letter of it touches the ring', () => {
    // The room of a card, and the least room a chart is laid out in.
    for (const room of [
      { width: ROOM_WIDTH, height: ROOM_HEIGHT },
      { width: 200, height: 134 },
    ]) {
      const chart = draw('doughnut', sales, { format: { dataLabels: true }, ...room });
      expect(chart.texts('label')).toEqual(['14%', '29%', '21%', '36%']);
      // A pie of the same chart sits where the doughnut sits, and its first slice names the middle.
      const [cx, cy] = pointsOf(draw('pie', sales, room).marks('slice')[0])[0];
      const [, rim] = radiiOf(chart.marks('slice')[0]);
      for (const box of chart.marks('label').map(boxOf)) {
        expect(gapOf(box, cx, cy)).toBeGreaterThan(rim);
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.top).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(room.width);
        expect(box.bottom).toBeLessThanOrEqual(room.height);
      }
    }
  });

  it('leaves the ring of a doughnut less room while its numbers stand outside it', () => {
    const rimOf = (chart: ReturnType<typeof draw>) => radiiOf(chart.marks('slice')[0])[1];
    expect(rimOf(draw('doughnut', sales, { format: { dataLabels: true } }))).toBeLessThan(rimOf(draw('doughnut')));
  });

  it('draws the whole doughnut as one slice in half circles, and a doughnut of nothing as an empty ring with its hole', () => {
    const whole = draw('doughnut', chartOf(['only'], [5])).marks('slice')[0];
    expect(pointsOf(whole)).toHaveLength(6);
    expect(radiiOf(whole)).toHaveLength(2);
    const ring = draw('doughnut', chartOf(['a', 'b'], [0, 0]));
    expect(ring.marks('ring')).toHaveLength(1);
    expect(ring.marks('slice')).toHaveLength(0);
    expect(radiiOf(ring.marks('ring')[0])).toHaveLength(2);
  });

  it('shows an empty frame where there is nothing to plot', () => {
    for (const bare of [{ categories: [], series: [] }, { categories: ['a'], series: [] }]) {
      const chart = draw('bar', bare);
      expect(chart.marks('empty')).toHaveLength(1);
      expect(chart.marks('legend')).toHaveLength(0);
      expect(chart.marks('axis')).toHaveLength(0);
    }
  });
});
