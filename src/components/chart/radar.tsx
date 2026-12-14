import React from 'react';
import type { ChartSurface } from '../../extensions/chart';
import { radarScale } from './scale';
import { shorten, tickText, valueText } from './text';
import { AXIS_COLOR, GRID_COLOR, LETTER_RIM, TEXT_COLOR, seriesColor } from './theme';

const TURN = Math.PI * 2;
const LABEL_SIZE = 8;
/** How many letters of the name of a category stand beside its spoke, and the room they take. */
const NAME_LETTERS = 8;
const NAME_WIDTH = 40;

/** A radar: a spoke for every category, a ring for every step of the values, a polygon for every series. */
export const Radar: React.FC<ChartSurface> = ({ data, format, plot, locale }) => {
  const count = data.categories.length;
  if (count === 0) return null;
  const x = plot.x + plot.width / 2;
  const y = plot.y + plot.height / 2;
  // The rim keeps clear of the names around it, and of the edge of the picture above and below.
  const radius = Math.max(12, Math.min(plot.width / 2 - NAME_WIDTH - 8, plot.height / 2 - 14));
  const axis = radarScale(data, radius);
  const reachOf = (value: number) => radius * ((value - axis.min) / (axis.max - axis.min || 1));
  const pointAt = (index: number, value: number): [number, number] => {
    const angle = -Math.PI / 2 + (index / count) * TURN;
    const reach = reachOf(value);
    return [x + reach * Math.cos(angle), y + reach * Math.sin(angle)];
  };
  const rings = axis.ticks.slice(1);

  return (
    <g>
      {rings.map((tick, index) => (
        <circle
          key={tick}
          data-mark="ring"
          cx={x.toFixed(2)}
          cy={y.toFixed(2)}
          r={reachOf(tick).toFixed(2)}
          fill="none"
          stroke={index === rings.length - 1 ? AXIS_COLOR : GRID_COLOR}
        />
      ))}
      {data.categories.map((category, index) => {
        const angle = -Math.PI / 2 + (index / count) * TURN;
        const across = Math.cos(angle);
        const along = Math.sin(angle);
        const [sx, sy] = pointAt(index, axis.max);
        return (
          <g key={index}>
            <line data-mark="spoke" x1={x.toFixed(2)} y1={y.toFixed(2)} x2={sx.toFixed(2)} y2={sy.toFixed(2)} stroke={AXIS_COLOR} strokeWidth="1" />
            <text
              data-mark="category"
              x={(x + (radius + 4) * across).toFixed(2)}
              y={(y + (radius + 4) * along + (along > 0.3 ? 9 : along < -0.3 ? -5 : 3)).toFixed(2)}
              textAnchor={across > 0.3 ? 'start' : across < -0.3 ? 'end' : 'middle'}
              fontSize={LABEL_SIZE}
              fill={TEXT_COLOR}
            >
              {shorten(category, NAME_LETTERS)}
            </text>
          </g>
        );
      })}
      {data.series.map((series, offset) => {
        const color = seriesColor(format, offset);
        const corners = series.points.slice(0, count).map((point, index) => pointAt(index, point.value));
        if (corners.length === 0) return null;
        return (
          <g key={`${offset}-${series.name}`}>
            <polygon
              data-mark="polygon"
              points={corners.map(([cx, cy]) => `${cx.toFixed(2)},${cy.toFixed(2)}`).join(' ')}
              fill={color}
              fillOpacity="0.14"
              stroke={color}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {corners.map(([cx, cy], index) => (
              <circle key={index} data-mark="point" cx={cx.toFixed(2)} cy={cy.toFixed(2)} r="1.8" fill={color}>
                <title>{`${series.name}: ${data.categories[index]} ${valueText(series.points[index].value, locale)}`}</title>
              </circle>
            ))}
          </g>
        );
      })}
      {/* The numbers of the scale lie over the picture, where a series crosses them. */}
      {rings.map((tick) => (
        <text key={tick} data-mark="tick" x={(x - 4).toFixed(2)} y={(y - reachOf(tick) + 3).toFixed(2)} textAnchor="end" fontSize={LABEL_SIZE} fill={TEXT_COLOR} {...LETTER_RIM}>
          {tickText(tick, axis.ticks[1] - axis.ticks[0], locale)}
        </text>
      ))}
    </g>
  );
};
