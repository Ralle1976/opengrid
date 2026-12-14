import { describe, expect, it } from 'vitest';
import type { NameRefusal } from '../engine/nameRules';
import { de } from '../i18n/de';
import { en } from '../i18n/en';
import type { Messages } from '../i18n/messages';
import { deleteQuestion, nameRefusal, type NameField, type NameTexts } from './nameMessages';

/** The key of a sentence, and what was put into it. */
const t = (key: string, vars?: Record<string, string | number>): string =>
  vars ? `${key} ${JSON.stringify(vars)}` : key;

const speak = (words: Messages): NameTexts => (key, vars) => {
  let text = words[key];
  for (const [name, value] of Object.entries(vars ?? {})) {
    text = text.replaceAll(`{${name}}`, String(value));
  }
  return text;
};

describe('the sentence of a refused name', () => {
  it('puts every reason at the field it was typed in', () => {
    const cases: [NameRefusal, string, NameField][] = [
      ['name.empty', 'names.refused.empty', 'name'],
      ['name.characters', 'names.refused.characters', 'name'],
      ['name.cell', 'names.refused.cell', 'name'],
      ['name.long', 'names.refused.long', 'name'],
      ['name.taken', 'names.refused.taken', 'name'],
      ['name.missing', 'names.refused.missing', 'name'],
      ['expression.empty', 'names.refused.expressionEmpty', 'refersTo'],
      ['expression.parse', 'names.refused.expressionParse', 'refersTo'],
      ['expression.relative', 'names.refused.relative', 'refersTo'],
      ['expression.columns', 'names.refused.columns', 'refersTo'],
      ['sheet.missing', 'names.refused.sheet', 'scope'],
    ];
    for (const [refused, key, field] of cases) {
      expect(nameRefusal(refused, t, 'Net')).toEqual({
        field,
        text: `${key} {"name":"Net","max":255}`,
      });
    }
  });

  it('has words for every reason in both languages, with no slot left open', () => {
    const reasons = Object.keys(en).filter((key) => key.startsWith('names.refused.'));
    for (const words of [en, de]) {
      for (const key of reasons) {
        const text = speak(words)(key as keyof Messages, { name: 'Net', max: 255 });
        expect(text).not.toBe(key);
        expect(text).not.toContain('{');
      }
    }
    // What was typed is spoken of where the sentence speaks of it.
    expect(speak(de)('names.refused.taken', { name: 'Net' })).toBe('„Net“ ist in dieser Gültigkeit bereits vergeben.');
    expect(speak(en)('names.refused.long', { name: 'Net', max: 255 })).toBe(
      'A name cannot be longer than 255 characters.'
    );
  });
});

describe('the question before a name is deleted', () => {
  it('counts the formulas that break, as none, as one and as many', () => {
    expect(deleteQuestion(0, t, 'Net')).toBe('names.deleteAskNone {"name":"Net"}');
    expect(deleteQuestion(1, t, 'Net')).toBe('names.deleteAskOne {"name":"Net"}');
    expect(deleteQuestion(3, t, 'Net')).toBe('names.deleteAskMany {"name":"Net","n":3}');
  });
});
