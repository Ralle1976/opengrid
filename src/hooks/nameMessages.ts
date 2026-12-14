import { NAME_MAX_LENGTH, type NameRefusal } from '../engine/nameRules';
import type { Messages } from '../i18n/messages';

/** Turns the keys of the interface into its words. */
export type NameTexts = (key: keyof Messages, vars?: Record<string, string | number>) => string;

/** The field a refusal belongs to, so that it is marked where it was typed. */
export type NameField = 'name' | 'refersTo' | 'scope';

export interface NameRefused {
  field: NameField;
  text: string;
}

// Every reason a name was refused, with the field it belongs to; a reason that is not
// listed here does not compile, and so is never shown without a sentence.
const REFUSALS: Record<NameRefusal, readonly [keyof Messages, NameField]> = {
  'name.empty': ['names.refused.empty', 'name'],
  'name.characters': ['names.refused.characters', 'name'],
  'name.cell': ['names.refused.cell', 'name'],
  'name.long': ['names.refused.long', 'name'],
  'name.taken': ['names.refused.taken', 'name'],
  'name.missing': ['names.refused.missing', 'name'],
  'expression.empty': ['names.refused.expressionEmpty', 'refersTo'],
  'expression.parse': ['names.refused.expressionParse', 'refersTo'],
  'expression.relative': ['names.refused.relative', 'refersTo'],
  'expression.columns': ['names.refused.columns', 'refersTo'],
  'sheet.missing': ['names.refused.sheet', 'scope'],
};

/** The sentence of a refusal, in the language of the interface; `name` is what was typed. */
export function nameRefusal(refused: NameRefusal, t: NameTexts, name: string): NameRefused {
  const [key, field] = REFUSALS[refused];
  return { field, text: t(key, { name, max: NAME_MAX_LENGTH }) };
}

/** The question put before a name is taken away, which says how many formulas break from then on. */
export function deleteQuestion(count: number, t: NameTexts, name: string): string {
  if (count === 0) return t('names.deleteAskNone', { name });
  if (count === 1) return t('names.deleteAskOne', { name });
  return t('names.deleteAskMany', { name, n: count });
}
