// What the grid holds ready for the extensions of the waves to come. Every entry
// starts empty, or as the stand-in that does nothing: the grid asks here first
// and stays on its own path when nothing is registered. Nothing under this
// folder imports the rest of the grid while it runs, so the grid can import the
// registry without a cycle.

import type { ChartFormatter, ChartSeriesRenderer } from './chart';
import type { ConditionalFormatEvaluator } from './conditionalFormat';
import type { AutoFillStrategy } from './fill';
import type { NamedRangeProvider } from './namedRanges';
import type { PivotEngine } from './pivot';
import type { PrintLayoutEngine } from './print';
import type { ConditionalFormatKind } from '../types/grid';
import type { ChartKind } from '../types/chart';
import { createLocalOnlyHooks } from './collaboration';
import { neverProtects } from './protection';
import { neverInvalid } from './validation';

export const extensionRegistry = {
  /** By the kind of chart they draw, in the place of the drawing the grid knows. */
  chartSeriesRenderers: new Map<ChartKind, ChartSeriesRenderer>(),
  /** In the order they change a chart, before its renderer runs. */
  chartFormatters: [] as ChartFormatter[],
  /** In the order they are asked; the first answer wins. */
  namedRangeProviders: [] as NamedRangeProvider[],
  /** In the order they are asked; the first that takes a strip continues it. */
  autoFillStrategies: [] as AutoFillStrategy[],
  /** null: the grid sets the page through CSS and leaves the layout to the browser. */
  printLayoutEngine: null as PrintLayoutEngine | null,
  dataValidationEngine: neverInvalid,
  /** null: no engine builds a pivot table until a workbook registers one. */
  pivotEngine: null as PivotEngine | null,
  /** By the kind of rule, in the place of the comparison the grid knows. */
  conditionalFormatEvaluators: new Map<ConditionalFormatKind, ConditionalFormatEvaluator>(),
  protectionManager: neverProtects,
  collaboration: createLocalOnlyHooks(),
};
