import React from 'react';
import type { ChartPlot, ChartSurface } from '../../extensions/chart';
import { isBand, xAt, xyOf, yAt } from './scale';
import { valueText } from './text';
import { seriesColor } from './theme';

const POINT_RADIUS = 2.6;
const SMALL_BUBBLE_RADIUS = 2.5;

/** The widest bubble of a chart: it takes a share of the picture, so that no bubble hides the others. */
function widestBubble(plot: ChartPlot): number {
  return Math.max(SMALL_BUBBLE_RADIUS, Math.min(13, plot.width / 14, plot.height / 10));
}

/** The value of every series against the number of its row: one point for every series and row. */
export const Scatter: React.FC<ChartSurface> = ({ data, format, plot, scale, locale }) => {
  const valueX = scale && !isBand(scale.x) ? scale.x : null;
  if (!scale || !valueX) return null;
  return (
    <g>
      {xyOf(data).map((points, index) =>
        points.map((point, position) => (
          <circle
            key={`${index}-${position}`}
            data-mark="point"
            cx={xAt(valueX, plot, point.x).toFixed(2)}
            cy={yAt(scale.y, plot, point.y).toFixed(2)}
            r={POINT_RADIUS}
            fill={seriesColor(format, index)}
            fillOpacity="0.85"
            stroke="#ffffff"
            strokeWidth="0.8"
          >
            <title>{`${data.series[index].name} (${point.label}, ${valueText(point.y, locale)})`}</title>
          </circle>
        )),
      )}
    </g>
  );
};

/** The first series against the number of its row, every point as wide as the second series says. */
export const Bubble: React.FC<ChartSurface> = ({ data, format, plot, scale, locale }) => {
  const valueX = scale && !isBand(scale.x) ? scale.x : null;
  if (!scale || !valueX) return null;
  const points = xyOf(data)[0] ?? [];
  const color = seriesColor(format, 0);
  let largest = 0;
  for (const point of points) largest = Math.max(largest, Math.abs(point.size));
  const widest = widestBubble(plot);

  return (
    <g>
      {points.map((point, position) => {
        // As wide as the root of what sizes it, counted by amount: a bubble of twice the area is wider by the root of two.
        const grown = largest > 0 ? Math.sqrt(Math.abs(point.size) / largest) : 0;
        return (
          <circle
            key={position}
            data-mark="bubble"
            cx={xAt(valueX, plot, point.x).toFixed(2)}
            cy={yAt(scale.y, plot, point.y).toFixed(2)}
            r={(SMALL_BUBBLE_RADIUS + (widest - SMALL_BUBBLE_RADIUS) * grown).toFixed(2)}
            fill={color}
            fillOpacity="0.55"
            stroke={color}
            strokeWidth="1"
          >
            <title>{`${point.label}: (${point.x}, ${valueText(point.y, locale)}) · ${valueText(point.size, locale)}`}</title>
          </circle>
        );
      })}
    </g>
  );
};
