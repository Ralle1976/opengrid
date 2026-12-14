import React from 'react';
import type { ChartSurface } from '../../extensions/chart';
import { GroupedBars } from './bars';
import { isBand, yAt } from './scale';
import { textWidth, valueText } from './text';
import { LABEL_ON_MARK, LETTER_RIM, LINE_RIM, TEXT_COLOR, seriesColor } from './theme';

const LABEL_SIZE = 8;
/** On a band narrower than this a point is a dot: a ring would run into the ring of its neighbour. */
const RING_FROM_BAND = 9;

/**
 * The line through the points of one series, each over the middle of the band of its
 * category. A line that lies over bars is cased: a rim of the paper under it and around
 * what it writes keeps both readable on the bars. The line of a stacked area is drawn
 * over the areas of the series before it, at what they pile up to (`upon`), and its points
 * and labels keep telling the value of their own series.
 */
export const LineMarks: React.FC<ChartSurface & { seriesIndex: number; cased?: boolean; upon?: number[] }> = ({
  data,
  format,
  plot,
  scale,
  locale,
  seriesIndex,
  cased = false,
  upon,
}) => {
  const band = scale && isBand(scale.x) ? scale.x : null;
  if (!scale || !band) return null;
  const series = data.series[seriesIndex];
  if (!series) return null;
  const color = seriesColor(format, seriesIndex);
  const ring = band.band >= RING_FROM_BAND;
  const points = series.points.map((point, position) => {
    const label = valueText(point.value, locale);
    return {
      key: position,
      x: band.centers[position],
      y: yAt(scale.y, plot, point.value + (upon?.[position] ?? 0)),
      label,
      // A label wider than its band would run into the label next to it.
      labelled: textWidth(label, LABEL_SIZE) <= band.band - 4,
    };
  });
  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join('');

  return (
    <g>
      {points.length > 1 && (
        <>
          {cased && <path d={path} fill="none" {...LINE_RIM} strokeWidth="5" />}
          <path
            data-mark="line"
            d={path}
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {points.map((point) => (
        <circle
          key={point.key}
          data-mark="point"
          cx={point.x.toFixed(2)}
          cy={point.y.toFixed(2)}
          r={ring ? 2.4 : 1.2}
          fill={ring ? LABEL_ON_MARK : color}
          stroke={ring ? color : 'none'}
          strokeWidth={ring ? 1.5 : 0}
        >
          <title>{`${series.name}: ${data.categories[point.key]} ${point.label}`}</title>
        </circle>
      ))}
      {format.dataLabels === true &&
        points
          // A label stays inside the picture: over a point at the top it would run into the title.
          .filter((point) => point.labelled && point.y - 7 >= plot.y)
          .map((point) => (
            <text
              key={`label-${point.key}`}
              data-mark="label"
              x={point.x.toFixed(2)}
              y={(point.y - 7).toFixed(2)}
              textAnchor="middle"
              fontSize={LABEL_SIZE}
              fill={TEXT_COLOR}
              {...(cased ? LETTER_RIM : {})}
            >
              {point.label}
            </text>
          ))}
    </g>
  );
};

/** One line for every series. */
export const Line: React.FC<ChartSurface> = (surface) => (
  <>
    {surface.data.series.map((series, index) => (
      <LineMarks key={`${index}-${series.name}`} {...surface} seriesIndex={index} />
    ))}
  </>
);

/** Bars for every series but the last, which runs above them as a line. A chart of one series stands as bars. */
export const Combo: React.FC<ChartSurface> = (surface) => {
  const last = surface.data.series.length - 1;
  return (
    <>
      <GroupedBars {...surface} from={0} to={Math.max(1, last)} />
      {last > 0 && <LineMarks {...surface} seriesIndex={last} cased />}
    </>
  );
};
