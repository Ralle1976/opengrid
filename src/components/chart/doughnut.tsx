// A doughnut: a pie that leaves a hole in its middle. Its slices, its legend and its rule
// for a slice too thin to be named are the pie's; its numbers stand outside the ring.

import React from 'react';
import type { ChartSurface } from '../../extensions/chart';
import { LABEL_FROM_SHARE, pieSlices, pointAt } from './pie';
import { textWidth, valueText } from './text';
import { GRID_COLOR, TEXT_COLOR, seriesColor } from './theme';

const FULL_TURN = Math.PI * 2;
const LABEL_SIZE = 8;
/** The hole of the ring, as a share of its outer radius. It is fixed here: no look of a chart changes it. */
const HOLE_SHARE = 0.4;
/** The air between the ring and a number outside it. */
const LABEL_AIR = 4;
/** The room the numbers outside the ring take: the air, and the widest of them, "100%". */
const LABEL_ROOM = LABEL_AIR + textWidth('100%', LABEL_SIZE);

/** The outline of a slice of the ring from one angle to the next, counted from the top and clockwise. */
function ringPath(x: number, y: number, outer: number, inner: number, from: number, to: number): string {
  const at = (radius: number, angle: number) => pointAt(x, y, radius, angle).map((side) => side.toFixed(2)).join(' ');
  const arc = (radius: number, onward: boolean, far: boolean) =>
    `A${radius.toFixed(2)} ${radius.toFixed(2)} 0 ${far ? 1 : 0} ${onward ? 1 : 0} `;
  const whole = to - from >= FULL_TURN;
  const far = !whole && to - from > Math.PI;
  // The outer rim is run clockwise and the inner one back, so that the slice lies between them.
  // A whole ring as one slice is two half circles: an arc from an angle back to the same angle draws nothing.
  const rim = whole
    ? `${arc(outer, true, false)}${at(outer, from + Math.PI)} ${arc(outer, true, false)}${at(outer, from)} `
    : `${arc(outer, true, far)}${at(outer, to)} `;
  const back = whole
    ? `L${at(inner, from)} ${arc(inner, false, false)}${at(inner, from + Math.PI)} ${arc(inner, false, false)}${at(inner, from)} Z`
    : `L${at(inner, to)} ${arc(inner, false, far)}${at(inner, from)} Z`;
  return `M${at(outer, from)} ${rim}${back}`;
}

/** A doughnut of the first series of a chart. Where there is nothing to share, it is an empty ring. */
export const Doughnut: React.FC<ChartSurface> = ({ data, format, plot, locale }) => {
  const slices = pieSlices(data);
  const x = plot.x + plot.width / 2;
  const y = plot.y + plot.height / 2;
  const labelled = format.dataLabels === true;
  // The ring leaves the room its numbers need outside it.
  const reach = Math.max(8, Math.min(plot.width, plot.height) / 2 - 2 - (labelled ? LABEL_ROOM : 0));
  // The hole is a whole number of units and the rim follows from it: as drawn, the hole is exactly its share of the rim.
  const inner = Math.floor(reach * HOLE_SHARE);
  const outer = inner / HOLE_SHARE;
  let turn = -Math.PI / 2;

  return (
    <g>
      {slices.every((slice) => slice.share === 0) ? (
        <path data-mark="ring" d={ringPath(x, y, outer, inner, 0, FULL_TURN)} fill={GRID_COLOR} />
      ) : (
        slices.map((slice, index) => {
          const from = turn;
          turn += slice.share * FULL_TURN;
          const middle = from + slice.share * Math.PI;
          const [lx, ly] = pointAt(x, y, outer + LABEL_AIR, middle);
          const across = Math.cos(middle);
          const along = Math.sin(middle);
          return (
            <g key={index}>
              <path data-mark="slice" d={ringPath(x, y, outer, inner, from, turn)} fill={seriesColor(format, index)}>
                <title>{`${slice.category}: ${valueText(slice.value, locale)} (${slice.percent} %)`}</title>
              </path>
              {labelled && slice.share >= LABEL_FROM_SHARE && (
                // A number hangs under the ring at its foot and stands over it at its head, as a name does beside a radar.
                <text
                  data-mark="label"
                  x={lx.toFixed(2)}
                  y={(ly + (along > 0.3 ? 9 : along < -0.3 ? -5 : 3)).toFixed(2)}
                  textAnchor={across > 0.3 ? 'start' : across < -0.3 ? 'end' : 'middle'}
                  fontSize={LABEL_SIZE}
                  fill={TEXT_COLOR}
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
