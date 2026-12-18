import { describe, expect, it } from 'vitest';
import { createOpenGridCommands, type OpenGridCommandActions } from '../core/commands';
import { de } from '../i18n/de';
import { en } from '../i18n/en';
import { toLocalizedFormula } from '../engine/formulaLocale';
import type { HelpLocale } from './helpTypes';
import { featureById } from './helpContent';
import { buildHelpHits, foldHelpText, isHelpQuery, matchesHelp, tabOfHit, type HelpHitSource } from './helpSearch';

const actions = new Proxy({}, { get: (_target, key) => (key === 'activeSheetIndex' ? 0 : () => false) }) as OpenGridCommandActions;
const commands = createOpenGridCommands(actions);
const dictionaries: Record<HelpLocale, Record<string, string>> = { en, de };

const sourceOf = (locale: HelpLocale): HelpHitSource => ({
  locale,
  commands,
  t: (key) => dictionaries[locale][key] ?? dictionaries.en[key] ?? key,
});
const search = (query: string, locale: HelpLocale = 'en') => buildHelpHits(query, sourceOf(locale));

describe('the search of the help', () => {
  it('folds a text for comparing: one case, no accents, single spaces', () => {
    expect(foldHelpText('  Büro   BAR ')).toBe('buro bar');
    expect(foldHelpText('SUMMEWENNS')).toBe('summewenns');
  });

  it('waits for a query that names something', () => {
    expect(isHelpQuery('')).toBe(false);
    expect(isHelpQuery('a')).toBe(false);
    expect(isHelpQuery(' ü ')).toBe(false);
    expect(isHelpQuery('ab')).toBe(true);
    expect(search('a')).toEqual([]);
  });

  it('matches every word of a query, in any order and any case', () => {
    expect(matchesHelp('seek goal', 'Goal Seek', undefined)).toBe(true);
    expect(matchesHelp('GOAL', 'Goal Seek')).toBe(true);
    expect(matchesHelp('goal find', 'Goal Seek')).toBe(false);
    // An empty query finds everything, so the pages can list without a filter.
    expect(matchesHelp('', 'anything')).toBe(true);
  });

  it('finds every kind of thing, and says which page it lies in', () => {
    const kinds = new Set(search('sort').map((hit) => hit.kind));
    expect(kinds).toEqual(new Set(['command', 'video', 'feature', 'glossary', 'faq']));
    expect(search('pmt').map((hit) => hit.kind)).toContain('formula');
    expect(search('page up').map((hit) => hit.kind)).toContain('grid-key');

    expect(tabOfHit('grid-key')).toBe('shortcuts');
    expect(tabOfHit('command')).toBe('shortcuts');
    expect(tabOfHit('formula')).toBe('formulas');
    expect(tabOfHit('video')).toBe('videos');
    expect(tabOfHit('feature')).toBe('glossary');
    expect(tabOfHit('glossary')).toBe('glossary');
    expect(tabOfHit('faq')).toBe('glossary');
  });

  it('puts what a query names before what it only describes', () => {
    const titles = search('data bar').map((hit) => hit.title);
    expect(titles[0]).toBe('Data bar');
    // "Charts" mentions a bar chart in its summary; it stays behind the term that is named.
    expect(titles.indexOf('Data bar')).toBeLessThan(titles.indexOf('Charts'));
    expect(titles).toContain('Conditional formatting: scales, bars and cross-sheet rules');

    // A chord finds its command, and the chord is the second line of the result.
    const fill = search('ctrl+d').find((hit) => hit.id === 'data.fill.down');
    expect(fill?.kind).toBe('command');
    expect(fill?.detail).toMatch(/Ctrl\+D$/);
  });

  it('finds Wave G4 functions in search with their live summary', () => {
    const hit = search('goal seek').find((entry) => entry.kind === 'feature' && entry.id === 'goal-seek');
    expect(hit?.detail).toBe(featureById('goal-seek')?.summary.en);
  });

  it('speaks the language of the interface', () => {
    const hits = search('bedingte formatierung', 'de');
    // The walkthrough and the function carry the same name; the term they name comes first.
    expect(hits[0].title).toBe('Bedingte Formatierung');
    expect(hits.find((hit) => hit.kind === 'feature')).toMatchObject({ id: 'conditional-formatting', title: 'Bedingte Formatierung' });

    // The German names of the functions find their formulas, under their German names.
    for (const [index, query] of ['summewenns', 'stabw'].entries()) {
      const hit = search(query, 'de').find((entry) => entry.kind === 'formula');
      expect(hit?.detail).toBe(toLocalizedFormula(['=SUMIFS(E3:E14,A3:A14,"IT & Cloud",B3:B14,"Q1")', '=STDEV(B3:B14)'][index], 'de'));
    }
    // A term is found by its English name only in English.
    expect(search('fill handle', 'de').some((hit) => hit.kind === 'glossary')).toBe(false);
    expect(search('fill handle', 'en').some((hit) => hit.kind === 'glossary')).toBe(true);
  });

  it('finds nothing for a word nothing says', () => {
    expect(search('quokka')).toEqual([]);
  });
});
