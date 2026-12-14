// The conditional formatting of the grid: the look a rule paints, the vocabulary a
// rule speaks, and the surgery on rule lists. The work lives in the parts beside
// this file (conditionalFormatStyle.ts and conditionalFormatRules.ts, the number
// helpers of the matching in conditionalStats.ts); this file keeps the shared
// surface under one path.

export type { ConditionalDataBar, ConditionalRangeContext } from './conditionalStats';
export { prepareConditionalContext } from './conditionalStats';

export {
  effectiveStyle,
  isNumberText,
  compareNumbers,
  ruleMatches,
  conditionalStyleOf,
} from './conditionalFormatStyle';
export type { ConditionalStyle } from './conditionalFormatStyle';

export {
  newRuleId,
  CONDITIONAL_KINDS,
  sanitizeConditionalRules,
  shiftConditionalRules,
} from './conditionalFormatRules';
