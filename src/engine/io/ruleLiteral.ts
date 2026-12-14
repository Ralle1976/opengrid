import { isNumberText } from '../conditionalFormat';
import { rewriteSheetReferences } from '../sheetNames';
import { inspectFormula } from './formulaSafety';
import { unquoteText } from './xml';

/**
 * The value of a conditional format rule as the file formats write it down. Both put
 * the value into a formula, and a formula writes a number bare and a text in quotes.
 */

/** The value of a rule as a formula writes it: 4000, "open", or a safe cross-sheet formula. */
export function ruleFormula(value: string, renames?: Map<string, string>): string {
  const text = value.trim();
  if (text.startsWith('=')) {
    const verdict = inspectFormula(text);
    if (verdict.safe) {
      const expr = text.slice(1).trim();
      return renames && renames.size > 0 ? rewriteSheetReferences(expr, renames) : expr;
    }
    return `"${text.replace(/"/g, '""')}"`;
  }
  if (isNumberText(text)) return String(Number(text));
  return `"${text.replace(/"/g, '""')}"`;
}

/**
 * The value behind the formula of a file, or undefined when the formula names something
 * the rules of the grid do not hold: a single-sheet cell ref, a function without a sheet,
 * or an unsafe construct blocked by C2.
 */
export function ruleValueOfFormula(formula: string): string | undefined {
  const text = formula.trim();
  if (isNumberText(text)) return text;
  // A text comes back without its quotes; whatever unquoteText leaves alone names no text.
  const value = unquoteText(text);
  if (value !== text) return value;
  // Cross-sheet threshold formula (e.g. Sheet2!$A$1 or SUM('Sheet 2'!A1:A10)) must carry
  // a sheet bang and pass the C2 formula safety guard.
  if (text.includes('!') && inspectFormula(`=${text}`).safe) {
    return `=${text}`;
  }
  return undefined;
}
