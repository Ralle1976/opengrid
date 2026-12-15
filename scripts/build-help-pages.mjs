#!/usr/bin/env node
/**
 * scripts/build-help-pages.mjs — builds the manual pages beside the app.
 *
 * Writes public/hilfe.html (German), public/help.html (English), public/hilfe.css and
 * public/favicon.svg from the content of the help in src/help and the tokens of the app.
 * The pages carry no script and load nothing from another site: what HTML and one style
 * sheet can do is all they do.
 *
 *   --check   say which files are out of date, and exit 1 if any is (the drift gate uses it)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { helpModel, loadHelp } from './lib/helpModel.mjs';
import { MANUAL_FILES, faviconSvg, manualHtml } from './lib/helpPages.mjs';
import { accentOf, manualCss } from './lib/manualCss.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The manual files with their content, by path from the root of the repository. */
export function buildManual(repository) {
  const help = loadHelp(repository);
  const tokens = fs.readFileSync(path.join(repository, 'src/styles/tokens.css'), 'utf8');
  const { version } = JSON.parse(fs.readFileSync(path.join(repository, 'package.json'), 'utf8'));
  const pages = {
    [MANUAL_FILES.de]: manualHtml(helpModel(help, 'de', version)),
    [MANUAL_FILES.en]: manualHtml(helpModel(help, 'en', version)),
    'hilfe.css': manualCss(tokens),
    'favicon.svg': faviconSvg(accentOf(tokens)),
  };
  return Object.fromEntries(Object.entries(pages).map(([file, text]) => [`public/${file}`, text]));
}

function main() {
  const files = buildManual(root);
  const check = process.argv.includes('--check');
  const stale = [];
  for (const [file, text] of Object.entries(files)) {
    const target = path.join(root, file);
    const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
    if (current === text) continue;
    if (check) {
      stale.push(file);
      continue;
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
    console.log(`[help-pages] wrote ${file} (${text.length} bytes)`);
  }
  if (!check) return;
  if (stale.length > 0) {
    console.error('[help-pages] OUT OF DATE: ' + stale.join(', '));
    console.error('Run: npm run docs:build');
    process.exit(1);
  }
  console.log(`[help-pages] up to date (${Object.keys(files).length} files)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
