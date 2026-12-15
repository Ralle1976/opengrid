// The help as one model in one language. The manual pages and the wiki pages are built from
// it, straight out of the sources of the app, so a page cannot say what the app no longer does.

import { loadModule } from './tsModule.mjs';

// The registry wants an action behind every command; the pages only read names and chords.
const stubActions = new Proxy({}, { get: (_target, key) => (key === 'activeSheetIndex' ? 0 : () => false) });

/** The sources of the help, loaded once. */
export function loadHelp(root) {
  const content = loadModule(root, 'src/help/helpContent.ts');
  const commands = loadModule(root, 'src/core/commands/index.ts').createOpenGridCommands(stubActions);
  return {
    content,
    commands,
    commandLabel: loadModule(root, 'src/i18n/commandLabels.ts').commandLabel,
    commandCategoryLabel: loadModule(root, 'src/i18n/commandLabels.ts').commandCategoryLabel,
    toLocalizedFormula: loadModule(root, 'src/engine/formulaLocale.ts').toLocalizedFormula,
    catalogues: { en: loadModule(root, 'src/i18n/en.ts').en, de: loadModule(root, 'src/i18n/de.ts').de },
    manual: loadModule(root, 'src/help/helpManual.ts').MANUAL_TEXT,
  };
}

/** A text of the catalogue, with its "{var}" slots filled; English stands in for a gap. */
export function translatorOf(catalogues, locale) {
  return (key, vars) => {
    let text = catalogues[locale][key] ?? catalogues.en[key] ?? key;
    for (const [name, value] of Object.entries(vars ?? {})) text = text.replaceAll(`{${name}}`, String(value));
    return text;
  };
}

const duration = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** Everything a page shows, in the language of the interface it names. */
export function helpModel(help, locale, version) {
  const { content, commands, catalogues, manual } = help;
  const t = translatorOf(catalogues, locale);
  const text = (entry) => entry[locale];
  const fill = (entry, vars) => Object.entries(vars ?? {}).reduce((line, [name, value]) => line.replaceAll(`{${name}}`, value), text(entry));
  const commandById = new Map(commands.map((command) => [command.id, command]));
  const keysOf = (ids) =>
    (ids ?? [])
      .map((id) => commandById.get(id))
      .filter((command) => command?.shortcut)
      .map((command) => ({ id: command.id, keys: command.shortcut, label: help.commandLabel(command, t) }));

  return {
    locale,
    version,
    t,
    text,
    fill,
    manual,
    // The formula of the first steps, in the names of the interface.
    exampleFormula: help.toLocalizedFormula('=SUM(A1:A10)', locale),
    gridKeys: content.GRID_KEYS.map((key) => ({ id: key.id, keys: key.keys[locale], label: key.label[locale] })),
    commands: commands
      .filter((command) => command.shortcut)
      .map((command) => ({
        id: command.id,
        keys: command.shortcut,
        label: help.commandLabel(command, t),
        category: help.commandCategoryLabel(command.category, t),
      })),
    recipes: content.FORMULA_RECIPES.map((recipe) => ({
      label: recipe.label[locale],
      formula: help.toLocalizedFormula(recipe.canonical, locale),
    })),
    videos: content.HELP_VIDEOS.map((video) => ({
      id: video.id,
      number: video.number,
      title: video.title[locale],
      summary: video.summary[locale],
      track: content.trackOf(video.id),
    })),
    features: content.FEATURES.map((feature) => ({
      id: feature.id,
      status: feature.status,
      title: feature.title[locale],
      summary: feature.summary[locale],
      where: feature.where[locale],
      steps: (feature.steps ?? []).map(text),
      keys: keysOf(feature.commandIds),
      video: feature.video,
      doc: feature.doc,
    })),
    glossary: content.GLOSSARY.map((term) => ({ id: term.id, term: term.term[locale], text: term.text[locale] })),
    faq: content.FAQ.map((item) => ({ id: item.id, question: item.question[locale], answer: item.answer[locale] })),
    wiki: {
      base: content.WIKI_BASE,
      pages: content.WIKI_PAGES.map((page) => ({ file: page.file, title: page.title[locale] })),
    },
    duration,
  };
}
