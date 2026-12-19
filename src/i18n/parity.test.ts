import { describe, expect, it } from 'vitest';
import { dataEn } from './catalogues/en/data';
import { printEn } from './catalogues/en/print';
import { shellEn } from './catalogues/en/shell';
import { sortingEn } from './catalogues/en/sorting';
import { workbenchEn } from './catalogues/en/workbench';
import { commentsEn } from './catalogues/en/comments';
import { dataToolsEn } from './catalogues/en/dataTools';
import { hyperlinksEn } from './catalogues/en/hyperlinks';
import { protectionEn } from './catalogues/en/protection';
import { validationEn } from './catalogues/en/validation';
import { helpEn } from './catalogues/en/help';
import { formulaAuditEn } from './catalogues/en/formulaAudit';
import { de } from './de';
import { en } from './en';
import type { Messages } from './messages';

// The compiler holds the two dictionaries together through the Messages type;
// this test pins down the parts a type cannot see: value types and the {var}
// placeholders an interpolation must find at runtime.
const placeholdersOf = (text: string) => (text.match(/\{(\w+)\}/g) ?? []).sort();

const keys = Object.keys(en) as (keyof Messages)[];

describe('locale dictionaries', () => {
  it('carry the same key set', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(de).sort());
  });

  it('holds only string values in both languages', () => {
    for (const [key, value] of Object.entries(en)) {
      expect(typeof value, `en["${key}"]`).toBe('string');
    }
    for (const [key, value] of Object.entries(de)) {
      expect(typeof value, `de["${key}"]`).toBe('string');
    }
  });

  // The dictionary is the spread of eleven catalogues: a key that two of them carry would
  // be heard from the last one only, and the compiler would not say a word.
  it('keeps every key in one catalogue', () => {
    const catalogues = [
      shellEn,
      workbenchEn,
      dataEn,
      sortingEn,
      printEn,
      validationEn,
      commentsEn,
      hyperlinksEn,
      dataToolsEn,
      protectionEn,
      helpEn,
      formulaAuditEn,
    ];
    const seen = new Map<string, number>();
    catalogues.forEach((catalogue, index) => {
      for (const key of Object.keys(catalogue)) {
        expect(seen.has(key), `"${key}" is in two catalogues`).toBe(false);
        seen.set(key, index);
      }
    });
    expect(seen.size).toEqual(Object.keys(en).length);
  });

  it('uses the same {var} placeholders in both languages', () => {
    for (const key of keys) {
      expect(placeholdersOf((de as Record<string, string>)[key] ?? ''), `placeholders of "${key}"`).toEqual(
        placeholdersOf((en as Record<string, string>)[key] ?? '')
      );
    }
  });
});
