// How a validation rule spells its list and its bounds in an .ods. The format carries
// a rule as a condition of the OpenFormula namespace on a named element, and marks
// every cell the rule holds with that name; this file translates between that
// spelling and the one the grid keeps a rule in.

import type { ValidationOperator, ValidationRule, ValidationType } from '../../types/validation';
import { listSource } from '../validation';
import { inspectFormula } from './formulaSafety';
import {
  a1ToOdfFormula,
  a1ToOdfRange,
  odfFormulaToA1,
  odfReferenceToA1,
  sheetInAddress,
} from './odsFormula';
import { boundFromFile, listFromFile, listToFile } from './validationFormat';

const CHECK: Record<ValidationType, string> = {
  list: '',
  whole: 'cell-content-is-whole-number()',
  decimal: 'cell-content-is-decimal-number()',
  date: 'cell-content-is-date()',
  textLength: 'cell-content-is-text-length()',
};

const COMPARISON: Record<ValidationOperator, string> = {
  between: 'cell-content-is-between',
  notBetween: 'cell-content-is-not-between',
  equal: 'cell-content-is-equal-to',
  notEqual: 'cell-content-is-not-equal-to',
  greaterThan: 'cell-content-is-greater-than',
  lessThan: 'cell-content-is-less-than',
  greaterOrEqual: 'cell-content-is-greater-than-or-equal-to',
  lessOrEqual: 'cell-content-is-less-than-or-equal-to',
};

const OPERATOR_OF = new Map<string, ValidationOperator>(
  (Object.entries(COMPARISON) as [ValidationOperator, string][]).map(([key, spelled]) => [spelled, key])
);
const TYPE_OF = new Map<string, ValidationType>(
  (Object.entries(CHECK) as [ValidationType, string][])
    .filter(([type]) => type !== 'list')
    .map(([type, spelled]) => [spelled.replace(/\(\)$/, ''), type])
);
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** What a rule needs to know about the file it goes into. */
export interface OdsRuleContext {
  /** The sheet the rule lives on. */
  sheet: string;
  /** The names the file gives the sheets; a sheet that is not in it keeps its name. */
  renames: ReadonlyMap<string, string>;
  /** The words that are names of the workbook. */
  isName: (word: string) => boolean;
}

/** Cuts the arguments of a call at their commas, whichever stands outside every bracket and every string. */
function argumentsOf(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quoted = false;
  let start = 0;
  for (let index = 0; index < text.length; index++) {
    const ch = text[index];
    if (quoted) {
      if (ch !== '"') continue;
      if (text[index + 1] === '"') index++;
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (ch === ',' && depth === 0) {
      parts.push(text.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts.filter((part) => part !== '');
}

/** The list of a list rule as the condition spells it: a span in brackets, or the entries as a file quotes them. */
function odsList(rule: ValidationRule, context: OdsRuleContext): string {
  const text = rule.formula1.trim().replace(/^=/, '');
  const source = listSource(rule);
  if (source) {
    // A span without a sheet is read on the sheet the rule lives on, like the base of the definition.
    const sheet = context.renames.get(source.sheet ?? context.sheet) ?? source.sheet ?? context.sheet;
    const span = a1ToOdfRange(`=${sheetInAddress(sheet)}!${text.slice(text.lastIndexOf('!') + 1)}`);
    if (span) return `[${span}]`;
  }
  const spelled = listToFile(rule, context.renames);
  return spelled.startsWith('"') ? spelled : a1ToOdfFormula(spelled, context.isName);
}

/** A bound as the condition spells it: a day spelled out, a formula the way the format writes it, a number or a text as it is. */
function odsBound(text: string, type: ValidationType, context: OdsRuleContext): string {
  const body = text.trim();
  if (body.startsWith('=')) return a1ToOdfFormula(body, context.isName);
  // The format counts a day as it does every number; a day the user typed is spelled out, so no dawn of the file is assumed.
  const day = type === 'date' ? ISO_DATE.exec(body) : null;
  return day ? `date(${Number(day[1])},${Number(day[2])},${Number(day[3])})` : body;
}

/** The condition of a rule as the format spells it. */
export function odsCondition(rule: ValidationRule, context: OdsRuleContext): string {
  if (rule.type === 'list') return `of:cell-content-is-in-list(${odsList(rule, context)})`;
  const bounds = [rule.formula1, rule.formula2]
    .filter((text): text is string => text !== undefined && text.trim() !== '')
    .map((text) => odsBound(text, rule.type, context));
  const parts = [`of:${CHECK[rule.type]}`];
  if (rule.operator) parts.push(`of:${COMPARISON[rule.operator]}(${bounds.join(',')})`);
  return parts.join(' and ');
}

/** One argument of a condition as the grid spells it; `null` for one the grid has no spelling for or that fails C2. */
function argumentToGrid(text: string, type: ValidationType): string | null {
  if (text.startsWith('[')) {
    const reference = odfReferenceToA1(text.slice(1, -1));
    if (reference === null) return null;
    const expr = `=${reference}`;
    return inspectFormula(expr).safe ? expr : null;
  }
  const spelled = boundFromFile(text, type);
  if (!spelled.startsWith('=')) return spelled;
  const formula = odfFormulaToA1(text);
  if (formula === null) return null;
  const expr = `=${formula}`;
  return inspectFormula(expr).safe ? expr : null;
}

/** A rule without its cells, as a condition spells it; `null` for one the grid has no spelling for. */
export function parseOdsCondition(
  condition: string
): Pick<ValidationRule, 'type' | 'operator' | 'formula1' | 'formula2'> | null {
  // The calls of a condition stand one behind the other, each with the sign of its namespace in front.
  const calls = condition.split(/\s+and\s+(?=of:)/).map((part) => {
    const match = /^of:([a-z-]+)(?:\((.*)\))?$/s.exec(part.trim());
    return match ? { name: match[1], args: match[2] ?? '' } : null;
  });
  if (calls.length === 0 || calls.some((call) => call === null)) return null;
  const spelled = calls as { name: string; args: string }[];

  const list = spelled.find((call) => call.name === 'cell-content-is-in-list');
  if (list) {
    const rawEntries = argumentsOf(list.args);
    if (rawEntries.length === 0) return null;
    const entries: string[] = [];
    for (const entry of rawEntries) {
      if (/^"(?:[^"]|"")*"$/.test(entry)) {
        entries.push(entry);
      } else if (entry.startsWith('[')) {
        const ref = odfReferenceToA1(entry.slice(1, -1));
        if (ref === null || !inspectFormula(`=${ref}`).safe) return null;
        entries.push(ref);
      } else {
        const a1 = odfFormulaToA1(entry);
        if (a1 === null || !inspectFormula(`=${a1}`).safe) return null;
        entries.push(a1);
      }
    }
    return { type: 'list', formula1: listFromFile(entries.join(',')) };
  }

  // The office suite writes the length of a text as calls that carry the type in their name.
  const normalized = spelled.map((call) => ({
    ...call,
    name: call.name.replace(/^cell-content-text-length-(?=(?:not-)?between|(?:not-)?equal-to|(?:greater|less)-than)/, 'cell-content-is-'),
  }));
  const type = normalized.map((call) => TYPE_OF.get(call.name)).find((found) => found !== undefined)
    ?? (normalized.some((call) => OPERATOR_OF.has(call.name)) ? 'textLength' : undefined);
  const comparison = normalized.find((call) => OPERATOR_OF.has(call.name));
  if (type === undefined) return null;
  const args = comparison ? argumentsOf(comparison.args) : [];
  const bounds = args.map((arg) => argumentToGrid(arg, type));
  if (bounds.some((bound) => !bound)) return null;
  const [first, second] = bounds as string[];
  return {
    type,
    ...(comparison ? { operator: OPERATOR_OF.get(comparison.name) } : {}),
    formula1: first ?? '',
    ...(second !== undefined ? { formula2: second } : {}),
  };
}
