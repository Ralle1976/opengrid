// A chart for the tests of the charts: the first column names the rows, every other one
// is a series.

import type { ChartData } from '../../engine/chartData';

export function chartOf(categories: string[], ...columns: number[][]): ChartData {
  return {
    categories,
    series: columns.map((values, index) => ({
      name: `Series ${index + 1}`,
      points: values.map((value, position) => ({ label: categories[position], value })),
    })),
  };
}
