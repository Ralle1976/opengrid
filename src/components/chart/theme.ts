// What the charts are painted with. The first colour of the series is the accent of
// the grid; the others are muted and print apart from one another, so a chart stays
// readable on the screen and on the paper. The lines and letters around the picture
// take the gridline of the sheet for their tone.

import { chartColorOf } from '../../engine/chartFormat';
import type { ChartFormat } from '../../types/chart';

export const SERIES_COLORS = [
  '#1b5e3f',
  '#3d6b8c',
  '#a15c2e',
  '#5f6b3a',
  '#7a4b52',
  '#3f6f74',
  '#7d6a9a',
  '#9a8a4a',
];

export const GRID_COLOR = '#e8e6df';
export const AXIS_COLOR = '#cfccc2';
export const ZERO_COLOR = '#b3b0a6';
export const TEXT_COLOR = '#71706a';
export const TITLE_COLOR = '#18181b';
export const LABEL_ON_MARK = '#ffffff';
/** The canvas of the sheet, which the card of a chart shows behind its picture. */
export const PAPER_COLOR = '#fafaf8';
/** The rim of the paper under a line that lies over bars, and the one around letters that lie over a picture. */
export const LINE_RIM = { stroke: PAPER_COLOR, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
export const LETTER_RIM = { paintOrder: 'stroke', stroke: PAPER_COLOR, strokeWidth: 3, strokeLinejoin: 'round' } as const;

/** The colour of a series by its place: the one its look names, else the next of the grid. */
export function seriesColor(format: ChartFormat | undefined, index: number): string {
  const own = format?.colors?.[index];
  const color = own ? chartColorOf(own) : undefined;
  return color ? `#${color}` : SERIES_COLORS[index % SERIES_COLORS.length];
}
