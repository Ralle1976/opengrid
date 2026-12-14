import React from 'react';
import type { ChartSurface } from '../../extensions/chart';
import { isBand, xAt, yAt } from './scale';
import { roomFor, shorten, tickText } from './text';
import { AXIS_COLOR, GRID_COLOR, TEXT_COLOR, ZERO_COLOR } from './theme';

/** The room under the plot for the numbers or the names of the category axis. */
export const CATEGORY_ROW = 14;
/** The room under those for the name of the axis. */
export const AXIS_TITLE_ROW = 13;

/**
 * The axes around the picture of a chart: the ticks and their numbers, the names of the
 * categories, the gridlines, and the line the values are counted from where the scale
 * holds the zero.
 */
export const ChartAxes: React.FC<{ surface: ChartSurface }> = ({ surface }) => {
  const { scale, plot, data, format, locale } = surface;
  if (!scale) return null;
  const band = isBand(scale.x) ? scale.x : null;
  const valueX = isBand(scale.x) ? null : scale.x;
  const { x, width, height } = plot;
  const bottom = plot.y + height;
  const step = scale.y.ticks[1] - scale.y.ticks[0];
  const gridlines = format.gridlines !== false;
  const line = { stroke: AXIS_COLOR, strokeWidth: 1, shapeRendering: 'crispEdges' } as const;
  // Names that would run into one another are shown every so often, each with the room of all it stands for.
  const every = band ? Math.max(1, Math.ceil(CATEGORY_ROW / band.band)) : 1;

  return (
    <g>
      {gridlines &&
        scale.y.ticks.map((tick) => (
          <line
            key={tick}
            data-mark="gridline"
            x1={x}
            x2={x + width}
            y1={yAt(scale.y, plot, tick)}
            y2={yAt(scale.y, plot, tick)}
            stroke={GRID_COLOR}
            strokeWidth="1"
            shapeRendering="crispEdges"
          />
        ))}
      {valueX &&
        gridlines &&
        valueX.ticks.map((tick) => (
          <line
            key={tick}
            data-mark="gridline"
            x1={xAt(valueX, plot, tick)}
            x2={xAt(valueX, plot, tick)}
            y1={plot.y}
            y2={bottom}
            stroke={GRID_COLOR}
            strokeWidth="1"
            shapeRendering="crispEdges"
          />
        ))}
      <line data-mark="axis" x1={x} x2={x} y1={plot.y} y2={bottom} {...line} />
      <line data-mark="axis" x1={x} x2={x + width} y1={bottom} y2={bottom} {...line} />
      {scale.y.min <= 0 && scale.y.max >= 0 && (
        <line data-mark="zero" x1={x} x2={x + width} y1={yAt(scale.y, plot, 0)} y2={yAt(scale.y, plot, 0)} stroke={ZERO_COLOR} strokeWidth="1" shapeRendering="crispEdges" />
      )}
      {scale.y.ticks.map((tick) => (
        <text key={tick} data-mark="tick" x={x - 4} y={yAt(scale.y, plot, tick) + 3} textAnchor="end" fontSize="9" fill={TEXT_COLOR}>
          {tickText(tick, step, locale)}
        </text>
      ))}
      {valueX &&
        valueX.ticks.map((tick, index) => (
          // The numbers at both ends hang inward from their end of the axis, so that a wide one stays inside the picture.
          <text
            key={tick}
            data-mark="tick"
            x={xAt(valueX, plot, tick)}
            y={bottom + 10}
            textAnchor={index === 0 ? 'start' : index === valueX.ticks.length - 1 ? 'end' : 'middle'}
            fontSize="9"
            fill={TEXT_COLOR}
          >
            {tickText(tick, valueX.ticks[1] - valueX.ticks[0], locale)}
          </text>
        ))}
      {band &&
        data.categories.map((category, index) =>
          index % every === 0 ? (
            <text key={index} data-mark="category" x={band.centers[index]} y={bottom + 10} textAnchor="middle" fontSize="8" fill={TEXT_COLOR}>
              {shorten(category, Math.max(1, roomFor(band.band * every, 8)))}
            </text>
          ) : null,
        )}
    </g>
  );
};
