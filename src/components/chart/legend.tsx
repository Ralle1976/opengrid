import React from 'react';
import { roomFor, shorten, textWidth } from './text';
import { TEXT_COLOR } from './theme';

export interface LegendEntry {
  name: string;
  color: string;
  /** What stands behind the name, kept whole: a value with its share. */
  note?: string;
}

/** The room one line of the legend takes. */
export const LEGEND_ROW = 13;
/** The room one entry asks for: a series, or a category with its value behind it. */
const SERIES_ENTRY_ROOM = 84;
const NOTED_ENTRY_ROOM = 112;

/** How the legend lays its entries out in this width: how many stand beside one another, and in how many lines. */
export function legendLayout(entries: LegendEntry[], width: number): { perRow: number; lines: number } {
  const noted = entries.some((entry) => entry.note);
  const perRow = Math.max(1, Math.floor(width / (noted ? NOTED_ENTRY_ROOM : SERIES_ENTRY_ROOM)));
  return { perRow, lines: Math.ceil(entries.length / perRow) };
}

/** The legend under a chart: as many entries in a row as fit, in as many rows as the chart has room for. */
export const ChartLegend: React.FC<{
  entries: LegendEntry[];
  width: number;
  top: number;
  bottom: number;
}> = ({ entries, width, top, bottom }) => {
  const { perRow, lines } = legendLayout(entries, width);
  const rows = Math.min(Math.max(0, Math.floor((bottom - top) / LEGEND_ROW)), lines);
  const room = width / perRow;
  // The names of a legend with notes all end at one line, as wide as the longest of them,
  // so that the notes stand behind the name they belong to and under one another.
  const noteRoom = Math.max(0, ...entries.map((entry) => textWidth(entry.note ?? '')));
  const nameRoom = Math.min(
    Math.max(0, ...entries.map((entry) => textWidth(entry.name))),
    Math.max(0, room - 18 - noteRoom)
  );

  return (
    <g>
      {entries.slice(0, rows * perRow).map((entry, index) => (
        <g
          key={index}
          data-mark="legend"
          transform={`translate(${((index % perRow) * room).toFixed(1)} ${(top + Math.floor(index / perRow) * LEGEND_ROW).toFixed(1)})`}
        >
          <rect width="8" height="8" y="2" rx="1" fill={entry.color} />
          <text x="12" y="9" fontSize="9" fill={TEXT_COLOR}>
            {shorten(entry.name, Math.max(1, roomFor(entry.note ? nameRoom : room - 12, 9)))}
          </text>
          {entry.note && (
            <text x={(18 + nameRoom).toFixed(1)} y="9" fontSize="9" fill={TEXT_COLOR}>
              {entry.note}
            </text>
          )}
        </g>
      ))}
    </g>
  );
};
