#!/usr/bin/env node
/**
 * scripts/build-wiki-pages.mjs — fills the generated parts of the wiki pages.
 *
 * Between `<!-- opengrid:<block>:start -->` and `<!-- opengrid:<block>:end -->` a page of
 * docs/wiki holds what comes out of the app: the keys, the recipes, the walkthroughs, and the
 * functions with the page that explains them. The prose around the markers is written by hand
 * and is not touched. The blocks are in scripts/lib/wikiBlocks.mjs.
 *
 *   --check   say which pages are out of date, and exit 1 if any is (the drift gate uses it)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadHelp } from './lib/helpModel.mjs';
import { fillBlocks, wikiBlocks } from './lib/wikiBlocks.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIKI_DIR = 'docs/wiki';

/** Every wiki page with its blocks filled in, by path from the root of the repository. */
export function buildWiki(repository) {
  const { version } = JSON.parse(fs.readFileSync(path.join(repository, 'package.json'), 'utf8'));
  const blocks = wikiBlocks(loadHelp(repository), repository, version);
  const dir = path.join(repository, WIKI_DIR);
  const pages = {};
  for (const name of fs.readdirSync(dir).filter((file) => file.endsWith('.md')).sort()) {
    const markdown = fs.readFileSync(path.join(dir, name), 'utf8');
    pages[`${WIKI_DIR}/${name}`] = fillBlocks(markdown, blocks, name.replace(/\.md$/, ''));
  }
  return pages;
}

function main() {
  const pages = buildWiki(root);
  const check = process.argv.includes('--check');
  const stale = [];
  for (const [file, text] of Object.entries(pages)) {
    const current = fs.readFileSync(path.join(root, file), 'utf8');
    if (current === text) continue;
    if (check) {
      stale.push(file);
      continue;
    }
    fs.writeFileSync(path.join(root, file), text);
    console.log(`[wiki-pages] wrote ${file} (${text.length} bytes)`);
  }
  if (!check) return;
  if (stale.length > 0) {
    console.error('[wiki-pages] OUT OF DATE: ' + stale.join(', '));
    console.error('Run: npm run docs:build');
    process.exit(1);
  }
  console.log(`[wiki-pages] up to date (${Object.keys(pages).length} pages)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
