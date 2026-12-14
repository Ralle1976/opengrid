import React from 'react';
import type { ChartSurface } from '../../extensions/chart';
import type { ChartData } from '../../engine/chartData';
import { valueText } from './text';
import { GRID_COLOR, LABEL_ON_MARK, seriesColor } from './theme';

const FULL_TURN = Math.PI * 2;
const LABEL_SIZE = 8;
/** A thinner slice leaves its share out: the number would not be read beside the slices around it, and stands in the legend. */
export const LABEL_FROM_SHARE = 0.08;

export interface PieSlice {
  category: string;
  value: number;
  /** The share of the whole, from 0 to 1. */
  share: number;
  /** The same in whole percent, as the legend and the label write it. */
  percent: number;
}

/** What every category has of the first series, counted by amount. */
export function pieSlices(data: ChartData): PieSlice[] {
  const points = data.series[0]?.points ?? [];
  let total = 0;
  for (const point of points) total += Math.abs(point.value);
  return points.map((point, index) => ({
    category: data.categories[index] ?? '',
    value: point.value,
    share: total > 0 ? Math.abs(point.value) / total : 0,
    percent: total > 0 ? Math.round((Math.abs(point.value) / total) * 100) : 0,
  }));
}

/** The point at a distance from the middle, at an angle counted from the right and clockwise. */
export function pointAt(x: number, y: number, radius: number, angle: number): [number, number] {
  return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
}

/** The outline of a slice from one angle to the next, counted from the top and clockwise. */
function slicePath(x: number, y: number, radius: number, from: number, to: number): string {
  const at = (angle: number) => pointAt(x, y, radius, angle).map((side) => side.toFixed(2)).join(' ');
  // The whole pie as one slice is two half circles: an arc from an angle back to the same angle draws nothing.
  if (to - from >= FULL_TURN) {
    return `M${at(from)} A${radius} ${radius} 0 0 1 ${at(from + Math.PI)} A${radius} ${radius} 0 0 1 ${at(from)} Z`;
  }
  return `M${x.toFixed(2)} ${y.toFixed(2)} L${at(from)} A${radius} ${radius} 0 ${to - from > Math.PI ? 1 : 0} 1 ${at(to)} Z`;
}

/** A pie of the first series of a chart. Where there is nothing to share, it is an empty ring. */
export const Pie: React.FC<ChartSurface> = ({ data, format, plot, locale }) => {
  const slices = pieSlices(data);
  const x = plot.x + plot.width / 2;
  const y = plot.y + plot.height / 2;
  const radius = Math.max(8, Math.min(plot.width, plot.height) / 2 - 2);
  let turn = -Math.PI / 2;

  return (
    <g>
      {slices.every((slice) => slice.share === 0) ? (
        <circle data-mark="ring" cx={x.toFixed(2)} cy={y.toFixed(2)} r={radius.toFixed(2)} fill="none" stroke={GRID_COLOR} strokeWidth="2" />
      ) : (
        slices.map((slice, index) => {
          const from = turn;
          turn += slice.share * FULL_TURN;
          const middle = from + slice.share * Math.PI;
          const label = pointAt(x, y, radius * 0.68, middle);
          return (
            <g key={index}>
              <path data-mark="slice" d={slicePath(x, y, radius, from, turn)} fill={seriesColor(format, index)}>
                <title>{`${slice.category}: ${valueText(slice.value, locale)} (${slice.percent} %)`}</title>
              </path>
              {format.dataLabels === true && slice.share >= LABEL_FROM_SHARE && (
                <text
                  data-mark="label"
                  x={label[0].toFixed(2)}
                  y={(label[1] + 3).toFixed(2)}
                  textAnchor="middle"
                  fontSize={LABEL_SIZE}
                  fill={LABEL_ON_MARK}
                >
                  {`${slice.percent}%`}
                </text>
              )}
            </g>
          );
        })
      )}
    </g>
  );
};
