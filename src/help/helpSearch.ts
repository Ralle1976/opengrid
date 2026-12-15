import type { SuiteCommand } from '../core/commands';
import { toLocalizedFormula } from '../engine/formulaLocale';
import { commandCategoryLabel, commandLabel } from '../i18n/commandLabels';
import { FAQ } from './helpFaq';
import { FORMULA_RECIPES } from './helpFormulas';
import { FEATURES, type HelpTabId } from './helpContent';
import { GRID_KEYS } from './helpGridKeys';
import { GLOSSARY } from './helpGlossary';
import { HELP_VIDEOS } from './helpVideos';
import type { HelpLocale } from './helpTypes';

/** What the search found, and by which kind of thing it was found. */
export type HelpHitKind = 'grid-key' | 'command' | 'formula' | 'video' | 'feature' | 'glossary' | 'faq';

export interface HelpHit {
  kind: HelpHitKind;
  /** The id of the thing found: a key, a command, a video, a term. */
  id: string;
  /** What the line of the result says. */
  title: string;
  /** A second line, where there is one. */
  detail?: string;
}

export interface HelpHitSource {
  locale: HelpLocale;
  t: (key: string, vars?: Record<string, string | number>) => string;
  commands: readonly SuiteCommand[];
}

/** The tab a hit lies in; choosing a hit opens that tab on the thing. */
export function tabOfHit(kind: HelpHitKind): HelpTabId {
  if (kind === 'grid-key' || kind === 'command') return 'shortcuts';
  if (kind === 'formula') return 'formulas';
  if (kind === 'video') return 'videos';
  return 'glossary';
}

/** A query has to name something: one letter alone finds too much to be a help. */
export const isHelpQuery = (query: string): boolean => foldHelpText(query).length >= 2;

/** Folds a text for comparing: one case, no accents, single spaces. */
export function foldHelpText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Whether a query finds a thing. Every word of the query has to be in one of the texts; an
 * empty query finds everything.
 */
export function matchesHelp(query: string, ...texts: (string | undefined)[]): boolean {
  const words = foldHelpText(query).split(' ').filter(Boolean);
  if (words.length === 0) return true;
  const haystack = foldHelpText(
    texts.filter((text): text is string => typeof text === 'string').join(' ')
  );
  return words.every((word) => haystack.includes(word));
}

/**
 * Everything the query finds: first what it names, then what it describes, then what only
 * mentions it in a step or a keyword. Nothing for a query that is too short.
 */
export function buildHelpHits(query: string, source: HelpHitSource): HelpHit[] {
  const { locale, t, commands } = source;
  if (!isHelpQuery(query)) return [];
  const found: (HelpHit & { rank: number })[] = [];
  const seek = (kind: HelpHitKind, id: string, title: string, texts: string[], detail?: string) => {
    if (!matchesHelp(query, ...texts)) return;
    const rank = matchesHelp(query, title) ? 3 : matchesHelp(query, texts[1]) ? 2 : 1;
    found.push({ kind, id, title, detail, rank });
  };
  for (const key of GRID_KEYS) {
    seek('grid-key', key.id, key.label[locale], [key.label[locale], key.keys[locale]], key.keys[locale]);
  }
  for (const cmd of commands) {
    if (!cmd.shortcut) continue;
    const title = commandLabel(cmd, t);
    const category = commandCategoryLabel(cmd.category, t);
    seek('command', cmd.id, title, [title, cmd.label, cmd.shortcut, cmd.keywords?.join(' ') ?? '', category], `${category} · ${cmd.shortcut}`);
  }
  for (const recipe of FORMULA_RECIPES) {
    const formula = toLocalizedFormula(recipe.canonical, locale);
    seek('formula', recipe.canonical, recipe.label[locale], [recipe.label[locale], formula, recipe.canonical], formula);
  }
  for (const video of HELP_VIDEOS) {
    seek('video', video.id, video.title[locale], [video.title[locale], video.summary[locale]], video.summary[locale]);
  }
  // A function that is not openable yet is found too, and says so: a search that finds
  // nothing would leave the question open.
  for (const feature of FEATURES) {
    seek(
      'feature',
      feature.id,
      feature.title[locale],
      [feature.title[locale], feature.summary[locale], feature.where[locale], ...(feature.steps ?? []).map((step) => step[locale])],
      feature.status === 'live' ? feature.summary[locale] : t('help.ref.pendingTitle')
    );
  }
  for (const term of GLOSSARY) {
    seek('glossary', term.id, term.term[locale], [term.term[locale], term.text[locale]], term.text[locale]);
  }
  for (const item of FAQ) {
    seek('faq', item.id, item.question[locale], [item.question[locale], item.answer[locale]]);
  }
  return found.sort((a, b) => b.rank - a.rank).map(({ rank: _rank, ...hit }) => hit);
}
