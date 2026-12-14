// The words the rule builder and its list share, so both read the same condition the
// same way.

import type { Messages } from '../i18n/messages';
import type {
  ConditionalFormatOperator,
  ConditionalFormatRule,
} from '../types/grid';

type Translate = (key: keyof Messages, vars?: Record<string, string | number>) => string;

/** The condition a rule asks for, in the language of the interface. */
export function operatorLabel(op: ConditionalFormatOperator, t: Translate): string {
  switch (op) {
    case 'greaterThan':
      return t('cond.opGreater');
    case 'lessThan':
      return t('cond.opLess');
    case 'greaterOrEqual':
      return t('cond.opGreaterEqual');
    case 'lessOrEqual':
      return t('cond.opLessEqual');
    case 'equal':
      return t('cond.opEqual');
    case 'between':
      return t('cond.opBetween');
    default:
      return t('cond.opNotEqual');
  }
}

/** Human-readable condition label for a rule in the rule manager list. */
export function ruleConditionLabel(rule: ConditionalFormatRule, t: Translate): string {
  switch (rule.kind) {
    case 'textContains':
      return `${t('cond.kindText')} "${rule.value}"`;
    case 'textStartsWith':
      return t('cond.labelStartsWith', { value: rule.value });
    case 'textEndsWith':
      return t('cond.labelEndsWith', { value: rule.value });
    case 'duplicateValues':
      return t('cond.labelDuplicate');
    case 'uniqueValues':
      return t('cond.labelUnique');
    case 'colorScale':
      return t('cond.labelColorScale');
    case 'dataBar':
      return t('cond.labelDataBar');
    case 'cellValue':
    default:
      if (rule.operator === 'between') {
        return t('cond.labelBetween', { min: rule.value, max: rule.value2 ?? '' });
      }
      return `${operatorLabel(rule.operator, t)} ${rule.value}`;
  }
}

/** The parts of the look a rule paints; the parts it leaves open are not named. */
export function lookLabel(rule: ConditionalFormatRule, t: Translate): string {
  if (rule.kind === 'colorScale') {
    return `#${rule.minColor ?? 'FCE4D6'} → #${rule.maxColor ?? 'C6E0B4'}`;
  }
  if (rule.kind === 'dataBar') {
    return `${t('cond.barColor')} #${rule.barColor ?? '1B5E3F'}`;
  }
  return [
    rule.fillColor ? t('cond.fill') : '',
    rule.fontColor ? t('cond.font') : '',
    rule.bold ? t('cond.bold') : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
