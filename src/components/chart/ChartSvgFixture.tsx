// The fixtures the chart-svg tests share: the chart of a small quarter table, the
// drawing of a chart into a test render, and the geometry of what a path, a slice
// and a label take on the paper.

import { render } from '@testing-library/react';
import type { ChartFormat, ChartKind } from '../../types/chart';
import { ChartSvg } from './ChartSvg';
import { chartOf } from './testFixtures';
import { textWidth } from './text';

export const sales = chartOf(['Q1', 'Q2', 'Q3', 'Q4'], [10, 20, 15, 25], [12, 18, 22, 19]);

export const draw = (
  kind: ChartKind,
  chart = sales,
  look: { format?: ChartFormat; title?: string; locale?: string; width?: number; height?: number } = {},
) => {
  const { container } = render(<ChartSvg kind={kind} data={chart} title="Sales" {...look} />);
  const svg = container.querySelector('svg') as SVGSVGElement;
  const marks = (mark: string) => Array.from(svg.querySelectorAll<SVGElement>(`[data-mark="${mark}"]`));
  return { svg, marks, texts: (mark: string) => marks(mark).map((element) => element.textContent) };
};

export const name = (chart: ReturnType<typeof draw>) => chart.svg.querySelector(':scope > text:not([data-mark])')?.textContent;

/** The points a path names, in the order it runs through them: after an M or an L, or at the end of an arc. */
export const pointsOf = (path: Element): [number, number][] =>
  Array.from(
    (path.getAttribute('d') ?? '').matchAll(/(?:[ML]|A[\d.]+ [\d.]+ 0 [01] [01] )(-?[\d.]+) (-?[\d.]+)/g),
    ([, x, y]) => [Number(x), Number(y)],
  );

/** The radii of the arcs a path runs along, from the narrowest to the widest, each once. */
export const radiiOf = (path: Element): number[] =>
  [...new Set(Array.from((path.getAttribute('d') ?? '').matchAll(/A([\d.]+) /g), ([, radius]) => Number(radius)))].sort(
    (one, other) => one - other,
  );

/** The room a label takes: its text from where it starts to where it ends, a letter over its line and a descender under it. */
export const boxOf = (label: Element) => {
  const x = Number(label.getAttribute('x'));
  const width = textWidth(label.textContent ?? '', Number(label.getAttribute('font-size')));
  const anchor = label.getAttribute('text-anchor');
  const left = anchor === 'end' ? x - width : anchor === 'middle' ? x - width / 2 : x;
  return { left, right: left + width, top: Number(label.getAttribute('y')) - 8, bottom: Number(label.getAttribute('y')) + 2 };
};

/** How far the nearest point of a box lies from a point that is outside it. */
export const gapOf = (box: { left: number; right: number; top: number; bottom: number }, x: number, y: number) =>
  Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));

