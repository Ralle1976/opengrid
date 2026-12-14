// An area chart: the line of every series, and the room between it and the zero filled in
// the colour of the series — down to the value axis where the zero lies outside the picture.
// The stacked kind piles those areas on one another the way a stacked bar piles its bars:
// what lies above zero upwards, what lies below it downwards.

import React from 'react';
import type { ChartSurface } from '../../extensions/chart';
import type { ChartData } from '../../engine/chartData';
import { LineMarks } from './line';
import { isBand, yAt } from './scale';
import { seriesColor } from './theme';

/** How much of what lies under an area stays seen through it: the gridlines, and a series drawn before it. */
const FILL_OPACITY = '0.3';

/**
 * What every point of every series stands on where the series are piled on one another:
 * what the series before it pile up to above zero, or below it for a point of its own
 * below zero.
 */
function piledUnder(data: ChartData): number[][] {
  const under = data.series.map((series) => series.points.map(() => 0));
  for (let position = 0; position < data.categories.length; position++) {
    let above = 0;
    let below = 0;
    data.series.forEach((series, offset) => {
      const value = series.points[position]?.value ?? 0;
      under[offset][position] = value >= 0 ? above : below;
      if (value >= 0) above += value;
      else below += value;
    });
  }
  return under;
}

/** The outline of an area: along the line of its series, and back along what the line stands on. */
function areaPath(along: number[], top: number[], foot: number[]): string {
  const to = (position: number, y: number, start: boolean) =>
    `${start ? 'M' : 'L'}${along[position].toFixed(2)} ${y.toFixed(2)}`;
  return [
    ...top.map((y, position) => to(position, y, position === 0)),
    ...foot.map((y, position) => to(position, y, false)).reverse(),
    'Z',
  ].join('');
}

/** The area of one series, filled from its line down to what the line stands on. */
const AreaUnder: React.FC<ChartSurface & { seriesIndex: number; upon?: number[] }> = ({
  data,
  format,
  plot,
  scale,
  seriesIndex,
  upon,
}) => {
  const band = scale && isBand(scale.x) ? scale.x : null;
  const series = data.series[seriesIndex];
  if (!scale || !band || !series || series.points.length < 2) return null;
  const top = series.points.map((point, position) => yAt(scale.y, plot, point.value + (upon?.[position] ?? 0)));
  // An area that is not piled on another stands on the zero, so that a value below it takes no
  // room above it; where the values leave the zero no room in the picture, it stands on the edge
  // of the plot nearest to it.
  const zero = Math.min(Math.max(yAt(scale.y, plot, 0), plot.y), plot.y + plot.height);
  const foot = top.map((_, position) => (upon ? yAt(scale.y, plot, upon[position] ?? 0) : zero));
  return (
    <path
      data-mark="area"
      d={areaPath(band.centers, top, foot)}
      fill={seriesColor(format, seriesIndex)}
      fillOpacity={FILL_OPACITY}
    >
      <title>{series.name}</title>
    </path>
  );
};

/**
 * The areas of every series first, so that no line, point or letter lies under the fill of
 * another, and then the line of every series over them.
 */
const Areas: React.FC<ChartSurface & { piled: boolean }> = ({ piled, ...surface }) => {
  const under = piled ? piledUnder(surface.data) : undefined;
  const series = surface.data.series;
  return (
    <>
      {series.map((one, index) => (
        <AreaUnder key={`${index}-${one.name}`} {...surface} seriesIndex={index} upon={under?.[index]} />
      ))}
      {series.map((one, index) => (
        <LineMarks key={`${index}-${one.name}`} {...surface} seriesIndex={index} upon={under?.[index]} />
      ))}
    </>
  );
};

/** One line for every series, and under each the room down to the value axis. */
export const Area: React.FC<ChartSurface> = (surface) => <Areas {...surface} piled={false} />;

/** The areas of one group piled on one another, bottom to top in the order of the series. */
export const StackedArea: React.FC<ChartSurface> = (surface) => <Areas {...surface} piled />;
