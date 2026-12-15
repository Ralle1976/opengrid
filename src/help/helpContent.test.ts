import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createOpenGridCommands, type OpenGridCommandActions } from '../core/commands';
import {
  DEFAULT_HELP_TAB,
  FAQ,
  FEATURES,
  FORMULA_RECIPES,
  GRID_KEYS,
  GLOSSARY,
  HELP_VIDEOS,
  HELP_TABS,
  LIVE_FEATURES,
  MANUAL_PAGES,
  PENDING_FEATURES,
  PROCESS_CRITERIA,
  WIKI_BASE,
  WIKI_PAGES,
  featureById,
  isHelpTab,
} from './helpContent';

/**
 * What the help says has to hold: every entry has both languages, names things that exist,
 * and together the entries cover the workbench. `npm run docs:check-drift` checks the same
 * against the files outside of src; this pins it where a change breaks it.
 */
const actions = new Proxy({}, { get: (_target, key) => (key === 'activeSheetIndex' ? 0 : () => false) }) as OpenGridCommandActions;
const commands = createOpenGridCommands(actions);
const commandIds = new Set(commands.map((command) => command.id));
const root = path.resolve(__dirname, '../..');

const componentExists = (name: string) =>
  ['tsx', 'ts'].some((extension) => fs.existsSync(path.join(root, 'src', 'components', `${name}.${extension}`)));
const localized = (text: { en: string; de: string } | undefined, what: string) => {
  if (!text) throw new Error(`${what} has no text`);
  expect(text.en.trim(), `${what} (English)`).not.toBe('');
  expect(text.de.trim(), `${what} (German)`).not.toBe('');
};

describe('the content of the help', () => {
  it('gives every thing one id in its list', () => {
    // A term of the glossary may carry the name of a function: it explains what the function is.
    const lists: Record<string, string[]> = {
      features: FEATURES.map((feature) => feature.id),
      glossary: GLOSSARY.map((term) => term.id),
      questions: FAQ.map((item) => item.id),
      videos: HELP_VIDEOS.map((video) => video.id),
      formulas: FORMULA_RECIPES.map((recipe) => recipe.canonical),
      keys: GRID_KEYS.map((key) => key.id),
    };
    for (const [list, ids] of Object.entries(lists)) {
      expect(new Set(ids).size, list).toBe(ids.length);
    }
    const kebab = /^[a-z0-9]+(-[a-z0-9]+)*$/;
    expect([...lists.features, ...lists.glossary, ...lists.questions, ...lists.videos, ...lists.keys].every((id) => kebab.test(id))).toBe(true);
  });

  it('speaks both languages, everywhere', () => {
    for (const feature of FEATURES) {
      localized(feature.title, feature.id);
      localized(feature.summary, feature.id);
      localized(feature.where, feature.id);
      for (const step of feature.steps ?? []) localized(step, `${feature.id} step`);
    }
    for (const term of GLOSSARY) {
      localized(term.term, term.id);
      localized(term.text, term.id);
    }
    for (const item of FAQ) {
      localized(item.question, item.id);
      localized(item.answer, item.id);
    }
    for (const video of HELP_VIDEOS) {
      localized(video.title, video.id);
      localized(video.summary, video.id);
    }
    for (const recipe of FORMULA_RECIPES) localized(recipe.label, recipe.canonical);
    for (const key of GRID_KEYS) localized(key.label, key.id);
  });

  it('names components, commands and wiki pages that exist', () => {
    const pages = new Set(WIKI_PAGES.map((page) => page.file));
    for (const feature of FEATURES) {
      for (const component of feature.components ?? []) {
        expect(componentExists(component), `${feature.id} names ${component}`).toBe(true);
      }
      expect(pages.has(feature.doc), `${feature.id} names the page ${feature.doc}`).toBe(true);
      for (const id of feature.commandIds ?? []) {
        expect(commandIds.has(id), `${feature.id} names the command ${id}`).toBe(true);
      }
    }
    expect(WIKI_PAGES[0].file).toBe('Home');
  });

  it('leads to every command that has a key, over a function that is openable', () => {
    const named = new Set(LIVE_FEATURES.flatMap((feature) => feature.commandIds ?? []));
    const missing = commands.filter((command) => command.shortcut && !named.has(command.id));
    expect(missing.map((command) => command.id)).toEqual([]);
    // A function that is not openable yet names no command: nothing runs for it.
    expect(PENDING_FEATURES.flatMap((feature) => feature.commandIds ?? [])).toEqual([]);
  });

  it('names the video of each feature among the six walkthroughs', () => {
    const videoIds = new Set(HELP_VIDEOS.map((video) => video.id));
    expect(HELP_VIDEOS.map((video) => video.number)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const feature of FEATURES) {
      if (feature.video) expect(videoIds.has(feature.video), `${feature.id} names the video ${feature.video}`).toBe(true);
    }
  });

  it('covers every criterion a user can look for, and none that is only a gate', () => {
    const claimed = new Set(FEATURES.flatMap((feature) => feature.acceptance));
    for (const criterion of PROCESS_CRITERIA) {
      expect(claimed.has(criterion), `${criterion} is a gate and belongs to no entry`).toBe(false);
    }
    for (let number = 1; number <= 80; number += 1) {
      const criterion = `AT-${String(number).padStart(2, '0')}`;
      if (PROCESS_CRITERIA.includes(criterion)) continue;
      expect(claimed.has(criterion), `${criterion} is named by no entry`).toBe(true);
    }
  });

  it('has four pages, and finds a feature by its id', () => {
    expect(HELP_TABS.map((tab) => tab.id)).toEqual(['shortcuts', 'formulas', 'videos', 'glossary']);
    expect(featureById('help-center')?.status).toBe('live');
    expect(featureById('goal-seek')?.status).toBe('pending');
    expect(featureById('nothing')).toBeUndefined();
  });

  it('knows the page an address names, and the page the help opens on', () => {
    // ?help=1#formulas opens that page; anything else opens the shortcuts.
    expect(DEFAULT_HELP_TAB).toBe('shortcuts');
    for (const tab of HELP_TABS) expect(isHelpTab(tab.id), tab.id).toBe(true);
    expect(isHelpTab('functions')).toBe(false);
    expect(isHelpTab('')).toBe(false);
    expect(isHelpTab(null)).toBe(false);
    expect(isHelpTab(undefined)).toBe(false);
  });

  it('has a manual in each language, beside the app', () => {
    expect(MANUAL_PAGES.de).toBe('hilfe.html');
    expect(MANUAL_PAGES.en).toBe('help.html');
    expect(WIKI_BASE).toMatch(/^https:\/\/github\.com\//);
  });
});
