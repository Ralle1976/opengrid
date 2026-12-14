// What a chart of a sheet is made of: the kind it is drawn in, the look it wears,
// the range it reads, and what an edit of it changes.

/**
 * The kind of a chart. Every kind reads the first row of its range as the names of the
 * series and the first column as the categories. A stacked bar piles the series of a
 * group on top of one another. A combo draws every series but the last as bars and the
 * last as a line over them. A radar draws one polygon per series, one spoke per category.
 * A scatter plots each series against the numbers in the first column; a bubble does the
 * same and takes the size of its points from the second series. An area fills the room
 * between the line of each series and the zero in the colour of the series; a stacked
 * area piles those areas on one another instead, the way a stacked bar piles its bars. A
 * doughnut is a pie that leaves a hole in its middle.
 */
export type ChartKind =
  | 'bar'
  | 'stackedBar'
  | 'line'
  | 'combo'
  | 'pie'
  | 'radar'
  | 'scatter'
  | 'bubble'
  | 'area'
  | 'stackedArea'
  | 'doughnut';

/** The look of a chart; a part it leaves open is drawn the way the grid draws it by default. */
export interface ChartFormat {
  /** Whether the legend names the series under the chart. */
  legend?: boolean;
  /** Whether every point shows its value. */
  dataLabels?: boolean;
  /** Whether the plot carries its gridlines. */
  gridlines?: boolean;
  /** The names of the category axis and of the value axis. */
  xAxisTitle?: string;
  yAxisTitle?: string;
  /** The colours of the series as 6-digit RGB without the leading '#'; a series without one wears the default. */
  colors?: string[];
}

/**
 * A chart that belongs to a sheet: it reads its series from a range of the sheet and
 * stays with it, so it survives a reload and a file round trip.
 */
export interface SheetChart {
  id: string;
  kind: ChartKind;
  title: string;
  /** The range the chart reads; its first row holds the series names, its first column the categories. */
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
  /** The look of the chart; absent while every part of it wears the default. */
  format?: ChartFormat;
}

/** What an edit changes about a chart: its title, its kind, or parts of its look. */
export interface ChartPatch {
  title?: string;
  kind?: ChartKind;
  format?: ChartFormat;
}
