// The name of a kind of chart in the language of the interface: the same one in the list
// that adds a chart, under a chart, and in its form.

import { CHART_KINDS } from '../../engine/chartFormat';
import type { Messages } from '../../i18n/messages';
import type { ChartKind } from '../../types/chart';

type Translate = (key: keyof Messages, vars?: Record<string, string | number>) => string;

const KIND_KEY = {
  bar: 'chart.kindBar',
  stackedBar: 'chart.kindStackedBar',
  line: 'chart.kindLine',
  combo: 'chart.kindCombo',
  pie: 'chart.kindPie',
  radar: 'chart.kindRadar',
  scatter: 'chart.kindScatter',
  bubble: 'chart.kindBubble',
  area: 'chart.kindArea',
  stackedArea: 'chart.kindStackedArea',
  doughnut: 'chart.kindDoughnut',
} as const satisfies Record<ChartKind, keyof Messages>;

export function chartKindLabel(kind: ChartKind, t: Translate): string {
  return t(KIND_KEY[kind]);
}

/** Every kind with its name, in the order the interface offers them. */
export function chartKindOptions(t: Translate): { kind: ChartKind; label: string }[] {
  return CHART_KINDS.map((kind) => ({ kind, label: chartKindLabel(kind, t) }));
}
