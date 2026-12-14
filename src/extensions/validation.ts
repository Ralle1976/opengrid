// The seam of the validation: what a cell may hold. The grid stores no rule yet
// and lets every value through; an engine that knows rules says no to a value
// that breaks one.

import type { CellAddress } from '../types/grid';

/** The kinds of rule a cell can be held to; a custom rule asks a formula. */
export type ValidationRuleKind = 'list' | 'whole' | 'decimal' | 'date' | 'time' | 'textLength' | 'formula';

/** One rule over a cell, spelled the way the rules of the conditional format are. */
export interface ValidationRule {
  kind: ValidationRuleKind;
  /** What the rule holds a value against, as the user typed it: the entries of a list, a bound, a length, a formula. */
  value: string;
}

/** The verdict of a rule: the value passes, or it does not and the message says why. */
export type ValidationResult = { ok: true } | { ok: false; message: string };

/** Decides whether a value breaks a rule; the grid asks it at the cell the value is about to enter. */
export interface DataValidationEngine {
  validate(value: unknown, rule: ValidationRule, cell: CellAddress): ValidationResult;
}

/** The engine the grid starts with: no value breaks a rule, because there is no rule. */
export const neverInvalid: DataValidationEngine = { validate: () => ({ ok: true }) };
