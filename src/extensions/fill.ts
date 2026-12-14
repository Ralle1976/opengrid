// The seam of a fill: a strip of cells the built-in patterns do not know - dates,
// weekdays, a list of the user's own - is continued by a strategy that knows it.

import type { FillSourceCell, StripFiller } from '../engine/fillSeries';

/** Continues a strip of cells the built-in fill patterns do not know. */
export interface AutoFillStrategy {
  /** Whether the strip is one this strategy continues; the built-in patterns only see a strip no strategy takes. */
  matches(cells: readonly FillSourceCell[]): boolean;
  /** The continuation of a strip this strategy took; `axis` and `forward` are those of the fill. */
  create(cells: readonly FillSourceCell[], axis: 'row' | 'col', forward: boolean): StripFiller;
}
