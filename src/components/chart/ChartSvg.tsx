// A chart as the grid draws it: its title, its axes, what draws the data, its legend. All
// of it is SVG, so the page shows the same picture that goes into a file.

import React, { useMemo } from 'react';
import { extensionRegistry } from '../../extensions/registry';
import type { ChartData } from '../../engine/chartData';
import type { ChartFormat, ChartKind } from '../../types/chart';
import { AXIS_TITLE_ROW, CATEGORY_ROW, ChartAxes } from './axes';
import { BUILT_IN } from './builtinRenderers';
import { ChartLegend } from './legend';
import { EDGE, framed, legendEntriesOf, rowsUnderPlot } from './layout';
import { ROOM_HEIGHT, ROOM_WIDTH } from './room';
import { roomFor, shorten } from './text';
import { GRID_COLOR, TEXT_COLOR, TITLE_COLOR } from './theme';

export interface ChartSvgProps {
  kind: ChartKind;
  data: ChartData;
  title: string;
  format?: ChartFormat;
  /** The room of the chart in the units of the page; its picture keeps these proportions wherever it is shown. */
  width?: number;
  height?: number;
  locale?: string;
}

/** A letter of the title is larger than one of the axis; the title is cut short where its room ends, never wrapped. */
const TITLE_LETTER = 6.2;

export const ChartSvg: React.FC<ChartSvgProps> = ({
  kind,
  data,
  title,
  format,
  width = ROOM_WIDTH,
  height = ROOM_HEIGHT,
  locale = 'en-US',
}) => {
  const surface = useMemo(
    () => framed({ kind, data, title, format: format ?? {}, width, height, locale }),
    [kind, data, title, format, width, height, locale],
  );
  const Renderer = extensionRegistry.chartSeriesRenderers.get(surface.kind) ?? BUILT_IN[surface.kind];
  const { plot, scale } = surface;
  const bottom = plot.y + plot.height;
  const middle = plot.x + plot.width / 2;
  const beside = plot.y + plot.height / 2;
  const named = title.trim();
  const bare = surface.data.series.length === 0 || surface.data.categories.length === 0;
  const axisTitle = { fontSize: '9', fill: TEXT_COLOR } as const;

  return (
    <svg className="og-chart-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
      {named && (
        <text x={width / 2} y="13" textAnchor="middle" fontSize="10.5" fontWeight="600" fill={TITLE_COLOR}>
          {shorten(named, Math.floor(width / TITLE_LETTER))}
        </text>
      )}
      {bare ? (
        <rect
          data-mark="empty"
          x={plot.x}
          y={plot.y}
          width={plot.width}
          height={plot.height}
          rx="4"
          fill="none"
          stroke={GRID_COLOR}
          strokeDasharray="3 3"
        />
      ) : (
        <>
          {scale && <ChartAxes surface={surface} />}
          <Renderer {...surface} />
          {scale && surface.format.xAxisTitle && (
            <text data-mark="axisTitle" x={middle} y={bottom + CATEGORY_ROW + AXIS_TITLE_ROW - 4} textAnchor="middle" {...axisTitle}>
              {shorten(surface.format.xAxisTitle, roomFor(surface.plot.width, 9))}
            </text>
          )}
          {scale && surface.format.yAxisTitle && (
            <text data-mark="axisTitle" x={9} y={beside} textAnchor="middle" transform={`rotate(-90 9 ${beside})`} {...axisTitle}>
              {shorten(surface.format.yAxisTitle, roomFor(surface.plot.height, 9))}
            </text>
          )}
          {surface.format.legend !== false && (
            <g transform={`translate(${EDGE} 0)`}>
              <ChartLegend
                entries={legendEntriesOf(surface)}
                width={width - 2 * EDGE}
                top={bottom + rowsUnderPlot(surface.kind, surface.format)}
                bottom={height - 2}
              />
            </g>
          )}
        </>
      )}
    </svg>
  );
};
