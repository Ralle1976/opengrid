// The seam of the conditional format: when a rule holds for a cell. The grid
// knows two kinds of rule, a value compared and a word contained. An evaluator
// registered for a kind decides it in the place of the built-in comparison.

import type { ConditionalFormatRule } from '../types/grid';

/** The cell a rule is asked about: where it lies and what it holds. */
export interface ConditionalCell {
  row: number;
  col: number;
  /** The value the cell evaluates to. */
  value: unknown;
  /** The text the grid shows for the cell. */
  text: string;
}

/** Says whether a rule of the kind it is registered for holds for a cell. */
export type ConditionalFormatEvaluator = (rule: ConditionalFormatRule, cell: ConditionalCell) => boolean;
