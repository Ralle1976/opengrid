import React from 'react';
import type { ChartPlot, ChartSurface } from '../../extensions/chart';
import { isBand, yAt } from './scale';
import { textWidth, valueText } from './text';
import { LABEL_ON_MARK, TEXT_COLOR, seriesColor } from './theme';

/** The gap between two groups of bars, as a share of the band of a category and at most in the units of the SVG. */
const GROUP_GAP_SHARE = 0.3;
const MAX_GAP = 6;
/** A bar piled up from series grows no wider, so a few groups do not stand as blocks. */
const MAX_PILED_WIDTH = 44;
const LABEL_SIZE = 8;

/**
 * Where the value of a bar is written: over a bar that stands up, under one that hangs down,
 * and inside it where that would leave the picture. A label over a bar that reaches the top of
 * the plot would run into the title, one under a bar that ends at its floor into the names of
 * the categories; inside, a bar too short for the label gets none.
 */
function labelPlace(
  top: number,
  edge: number,
  plot: ChartPlot,
  upward: boolean
): { y: number; onMark: boolean } | null {
  const beside = upward ? top - 2 : edge + 8;
  if (upward ? beside >= plot.y : beside <= plot.y + plot.height) return { y: beside, onMark: false };
  if (edge - top < 12) return null;
  return { y: upward ? top + 8.5 : edge - 3.5, onMark: true };
}

/** Bars side by side, one group per category, for the series from `from` up to `to`. */
export const GroupedBars: React.FC<ChartSurface & { from: number; to: number }> = ({
  data,
  format,
  plot,
  scale,
  locale,
  from,
  to,
}) => {
  const band = scale && isBand(scale.x) ? scale.x : null;
  if (!scale || !band) return null;
  const count = Math.max(1, to - from);
  const gap = Math.min(MAX_GAP, band.band * GROUP_GAP_SHARE);
  const barWidth = Math.max(0.75, (band.band - gap) / count);
  const groupWidth = barWidth * count;
  const bars = data.series.slice(from, to).flatMap((series, offset) =>
    series.points.map((point, position) => {
      const value = point.value;
      const top = yAt(scale.y, plot, Math.max(value, 0));
      const edge = yAt(scale.y, plot, Math.min(value, 0));
      const label = valueText(value, locale);
      return {
        key: `${from + offset}-${position}`,
        x: band.centers[position] - groupWidth / 2 + offset * barWidth,
        y: top,
        height: Math.max(0.75, edge - top),
        color: seriesColor(format, from + offset),
        title: `${series.name}: ${point.label} ${label}`,
        label,
        place: labelPlace(top, edge, plot, value >= 0),
      };
    }),
  );

  return (
    <g>
      {bars.map((bar) => (
        <rect
          key={bar.key}
          data-mark="bar"
          x={bar.x.toFixed(2)}
          y={bar.y.toFixed(2)}
          width={barWidth.toFixed(2)}
          height={bar.height.toFixed(2)}
          fill={bar.color}
          rx="1"
        >
          <title>{bar.title}</title>
        </rect>
      ))}
      {format.dataLabels === true &&
        bars
          .filter((bar) => bar.place && textWidth(bar.label, LABEL_SIZE) <= barWidth)
          .map((bar) => (
            <text
              key={`label-${bar.key}`}
              data-mark="label"
              x={(bar.x + barWidth / 2).toFixed(2)}
              y={bar.place?.y.toFixed(2)}
              textAnchor="middle"
              fontSize={LABEL_SIZE}
              fill={bar.place?.onMark ? LABEL_ON_MARK : TEXT_COLOR}
            >
              {bar.label}
            </text>
          ))}
    </g>
  );
};

export const Bars: React.FC<ChartSurface> = (surface) => (
  <GroupedBars {...surface} from={0} to={surface.data.series.length} />
);

/** The bars of one group piled on top of one another: what is above zero upwards, what is below downwards. */
export const StackedBars: React.FC<ChartSurface> = ({ data, format, plot, scale, locale }) => {
  const band = scale && isBand(scale.x) ? scale.x : null;
  if (!scale || !band) return null;
  const width = Math.max(0.75, Math.min(MAX_PILED_WIDTH, band.band - Math.min(MAX_GAP, band.band * GROUP_GAP_SHARE)));
  const segments = data.categories.flatMap((_, position) => {
    let above = 0;
    let below = 0;
    return data.series.map((series, offset) => {
      const value = series.points[position]?.value ?? 0;
      const from = value >= 0 ? above : below;
      if (value >= 0) above += value;
      else below += value;
      const top = yAt(scale.y, plot, Math.max(from, from + value));
      const edge = yAt(scale.y, plot, Math.min(from, from + value));
      const label = valueText(value, locale);
      return {
        key: `${offset}-${position}`,
        x: band.centers[position] - width / 2,
        y: top,
        height: Math.max(0.75, edge - top),
        color: seriesColor(format, offset),
        title: `${series.name}: ${data.categories[position]} ${label}`,
        label,
        // A label goes inside its part, and only where it is read: on a part tall and wide enough for it.
        inside: edge - top >= 10 && textWidth(label, LABEL_SIZE) + 4 <= width,
      };
    });
  });

  return (
    <g>
      {segments.map((segment) => (
        <rect
          key={segment.key}
          data-mark="bar"
          x={segment.x.toFixed(2)}
          y={segment.y.toFixed(2)}
          width={width.toFixed(2)}
          height={segment.height.toFixed(2)}
          fill={segment.color}
        >
          <title>{segment.title}</title>
        </rect>
      ))}
      {format.dataLabels === true &&
        segments
          .filter((segment) => segment.inside)
          .map((segment) => (
            <text
              key={`label-${segment.key}`}
              data-mark="label"
              x={(segment.x + width / 2).toFixed(2)}
              y={(segment.y + 8.5).toFixed(2)}
              textAnchor="middle"
              fontSize={LABEL_SIZE}
              fill={LABEL_ON_MARK}
            >
              {segment.label}
            </text>
          ))}
    </g>
  );
};
