import { useState } from 'react';
import { normalizeRange } from '../engine/address';
import type { ValidationRule } from '../types/validation';
import type { CellRange, SheetMeta } from '../types/grid';

function ruleTouchesRange(
  rule: ValidationRule,
  bounds: { minRow: number; maxRow: number; minCol: number; maxCol: number }
): boolean {
  return (
    rule.minRow <= bounds.maxRow &&
    rule.maxRow >= bounds.minRow &&
    rule.minCol <= bounds.maxCol &&
    rule.maxCol >= bounds.minCol
  );
}

export interface ValidationDialogState {
  isOpen: boolean;
  range: CellRange | null;
  rangeLabel: string;
  rules: ValidationRule[];
}

export interface ValidationDialogActions {
  openValidationDialog: (range: CellRange, rangeLabel: string) => void;
  closeValidationDialog: () => void;
  addValidationRule: (rule: ValidationRule) => void;
  updateValidationRule: (oldRule: ValidationRule, newRule: ValidationRule) => void;
  removeValidationRule: (rule: ValidationRule) => void;
}

export function useValidationDialog(
  getRules: () => ValidationRule[],
  setRules: (rules: ValidationRule[]) => SheetMeta[],
  commit: (next: SheetMeta[]) => SheetMeta[]
): [ValidationDialogState, ValidationDialogActions] {
  const [isOpen, setIsOpen] = useState(false);
  const [range, setRange] = useState<CellRange | null>(null);
  const [rangeLabel, setRangeLabel] = useState('');

  const bounds = isOpen && range ? normalizeRange(range) : null;
  const state: ValidationDialogState = {
    isOpen,
    range,
    rangeLabel,
    rules: bounds ? getRules().filter((rule) => ruleTouchesRange(rule, bounds)) : [],
  };

  const actions: ValidationDialogActions = {
    openValidationDialog: (nextRange, nextLabel) => {
      setRange(nextRange);
      setRangeLabel(nextLabel);
      setIsOpen(true);
    },
    closeValidationDialog: () => setIsOpen(false),
    addValidationRule: (rule) => {
      const next = [...getRules(), rule];
      commit(setRules(next));
    },
    updateValidationRule: (oldRule, newRule) => {
      const current = getRules();
      const idx = current.indexOf(oldRule);
      const next =
        idx >= 0
          ? current.map((r, i) => (i === idx ? newRule : r))
          : [...current, newRule];
      commit(setRules(next));
    },
    removeValidationRule: (rule) => {
      const current = getRules();
      const idx = current.indexOf(rule);
      const next = idx >= 0 ? current.filter((_, i) => i !== idx) : current.filter((r) => r !== rule);
      commit(setRules(next));
    },
  };

  return [state, actions];
}