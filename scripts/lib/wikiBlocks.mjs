// The parts of the wiki pages that come out of the app: tables and lists that would go stale
// by hand. A page keeps each one between two markers, and scripts/build-wiki-pages.mjs
// rewrites only what lies between them.

import fs from 'node:fs';
import path from 'node:path';
import { helpModel } from './helpModel.mjs';
import { loadModule } from './tsModule.mjs';

const cell = (text) => String(text).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const line = (cells) => `| ${cells.map(cell).join(' | ')} |`;
const table = (headers, rows) => [line(headers), line(headers.map(() => '---')), ...rows.map((cells) => line(cells))].join('\n');
const list = (items) => items.join('\n');

// Where the wiki lives once it is published, and where the app is served from. A page may
// name both; the drift check maps them back to files of this repository.
const REPO_URL = 'https://github.com/Ralle1976/opengrid';
const LIVE_URL = 'https://opengrid.ralle1976.cloud';

const MARKER = /<!-- opengrid:([a-z-]+):start -->\n?([\s\S]*?)\n?<!-- opengrid:\1:end -->/g;

/** Every block, by the name between its markers. Each takes the file name of its page. */
export function wikiBlocks(help, root, version) {
  const model = helpModel(help, 'en', version);
  const limits = loadModule(root, 'src/engine/limits.ts');
  const examples = loadModule(root, 'src/engine/exampleWorkbooks.ts').EXAMPLE_WORKBOOKS;
  const compare = new Intl.Collator('en');
  const keysOf = (feature) => feature.keys.map((key) => `\`${key.keys}\``).join(', ');

  return {
    nav: () => list(model.wiki.pages.map((page) => `- [${page.title}](${page.file}.md)`)),
    'keys-grid': () => table(['Key', 'In the grid'], model.gridKeys.map((key) => [`\`${key.keys}\``, key.label])),
    'keys-commands': () =>
      table(
        ['Key', 'Command', 'Area'],
        model.commands.map((command) => [`\`${command.keys}\``, command.label, command.category])
      ),
    recipes: () => table(['Formula', 'What it does'], model.recipes.map((recipe) => [`\`${recipe.formula}\``, recipe.label])),
    videos: () =>
      table(
        ['No.', 'Walkthrough', 'What it shows', 'Length'],
        model.videos.map((video) => [String(video.number), video.title, video.summary, video.track ? model.duration(video.track.duration) : '—'])
      ),
    // The functions whose page this is, in the order of the help in the app.
    features: (page) => {
      const rows = model.features
        .filter((feature) => feature.status === 'live' && feature.doc === page)
        .map((feature) => [feature.title, feature.summary, feature.where, keysOf(feature) || '—']);
      return table(['Function', 'What it does', 'Where', 'Keys'], rows);
    },
    pending: () =>
      table(
        ['Function', 'What it does'],
        model.features.filter((feature) => feature.status === 'pending').map((feature) => [feature.title, feature.summary])
      ),
    glossary: () =>
      table(
        ['Term', 'Meaning'],
        [...model.glossary].sort((a, b) => compare.compare(a.term, b.term)).map((term) => [term.term, term.text])
      ),
    faq: () => list(model.faq.map((item) => `**${item.question}**  \n${item.answer}`)),
    examples: () =>
      table(
        ['Workbook', 'What it shows', 'Functions'],
        examples.map((example) => [example.title.en, example.subtitle.en, example.formulas.map((name) => `\`${name}\``).join(', ')])
      ),
    limits: () =>
      table(
        ['Limit', 'Value'],
        [
          ['Rows per sheet', limits.MAX_ROWS.toLocaleString('en-US')],
          ['Columns per sheet', String(limits.MAX_COLUMNS)],
          ['Cells per sheet', limits.MAX_CELLS.toLocaleString('en-US')],
          ['Sheets per workbook', String(limits.MAX_SHEETS)],
          ['Imported file', `${limits.IMPORT_MAX_FILE_MIB} MiB`],
          ['What an archive may inflate to', `${limits.IMPORT_MAX_EXPANDED_MIB} MiB`],
        ]
      ),
    manual: () =>
      list([`[Manual, German](${LIVE_URL}/hilfe.html)`, `[Manual, English](${LIVE_URL}/help.html)`]),
  };
}

/** The page with every block filled in from the sources of the app. */
export function fillBlocks(markdown, blocks, page) {
  return markdown.replace(MARKER, (_whole, name) => {
    const build = blocks[name];
    if (!build) throw new Error(`docs/wiki/${page}.md: no block is named "${name}"`);
    return `<!-- opengrid:${name}:start -->\n${build(page).trim()}\n<!-- opengrid:${name}:end -->`;
  });
}

/**
 * The file of this repository that a link names: a relative one from the page, a page of the
 * published wiki, a file of the repository on GitHub, or a page of the app on its site.
 * Null for anything else, which is another site and no business of this repository.
 */
export function repositoryFileOf(root, target) {
  if (/^[a-z]+:/i.test(target)) {
    const onGitHub = target.match(/^https:\/\/github\.com\/Ralle1976\/opengrid\/(?:blob|tree)\/main\/(.+?)(?:#.*)?$/);
    if (onGitHub) return onGitHub[1];
    const onWiki = target.match(/^https:\/\/github\.com\/Ralle1976\/opengrid\/wiki\/([A-Za-z0-9-]+)\/?(?:#.*)?$/);
    if (onWiki) return `docs/wiki/${onWiki[1]}.md`;
    const live = target.match(/^https:\/\/opengrid\.ralle1976\.cloud\/(.+?)(?:[?#].*)?$/);
    if (live) return `public/${live[1]}`;
    return null;
  }
  if (target.startsWith('#')) return null;
  return path.relative(root, path.resolve(root, 'docs/wiki', decodeURIComponent(target.split('#')[0])));
}

export const REPOSITORY_URL = REPO_URL;
export const SITE_URL = LIVE_URL;

/** The links of a wiki page that name a file this repository does not have. */
export function brokenLinks(root, markdown) {
  const broken = [];
  for (const match of markdown.matchAll(/\]\(([^)\s]+)\)/g)) {
    const file = repositoryFileOf(root, match[1]);
    if (file && !fs.existsSync(path.join(root, file))) broken.push(match[1]);
  }
  return broken;
}
