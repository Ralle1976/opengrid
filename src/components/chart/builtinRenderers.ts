// What draws every kind of chart the grid knows. The registry is asked first; these stand
// in only where no extension draws the kind.

import type { ChartSeriesRenderer } from '../../extensions/chart';
import type { ChartKind } from '../../types/chart';
import { Area, StackedArea } from './area';
import { Bars, StackedBars } from './bars';
import { Doughnut } from './doughnut';
import { Combo, Line } from './line';
import { Pie } from './pie';
import { Radar } from './radar';
import { Bubble, Scatter } from './scatter';

export const BUILT_IN: Record<ChartKind, ChartSeriesRenderer> = {
  bar: Bars,
  stackedBar: StackedBars,
  line: Line,
  combo: Combo,
  pie: Pie,
  radar: Radar,
  scatter: Scatter,
  bubble: Bubble,
  area: Area,
  stackedArea: StackedArea,
  doughnut: Doughnut,
};
