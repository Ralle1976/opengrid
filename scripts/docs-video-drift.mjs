#!/usr/bin/env node
/**
 * scripts/docs-video-drift.mjs — the gate that holds the documentation to the app.
 *
 * The help in the app, the manual beside it, the pages of the wiki and the walkthroughs are
 * one thing in four shapes. When the app moves, one of them stays behind and tells the user
 * something that is no longer true. This gate asks both sides the same question: what the
 * sources say there is, and what is really there.
 *
 * It reads the sources of the app directly, so it holds even when the tests do not run.
 *
 *   npm run docs:check-drift
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appDrift, featureDrift, hygieneDrift, manualDrift, videoDrift, wikiDrift } from './lib/drift.mjs';
import { loadHelp } from './lib/helpModel.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Every check of the gate, by the name it goes by in the report. */
const CHECKS = [
  ['walkthroughs', videoDrift],
  ['features', featureDrift],
  ['wiki', wikiDrift],
  ['manual', manualDrift],
  ['help in the app', appDrift],
  ['paths and secrets', hygieneDrift],
];

const normalizeEol = (text) => (text === null ? null : text.replace(/\r\n/g, '\n'));

/** The pages that are built from the app: what is written must be what the app says. */
async function stalePages() {
  const stale = [];
  const { buildManual } = await import('./build-help-pages.mjs');
  const { buildWiki } = await import('./build-wiki-pages.mjs');
  for (const [label, files] of [
    ['manual pages', buildManual(root)],
    ['wiki pages', buildWiki(root)],
  ]) {
    for (const [file, text] of Object.entries(files)) {
      const target = path.join(root, file);
      const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
      if (normalizeEol(current) !== normalizeEol(text)) stale.push(`${file} (${label})`);
    }
  }
  return stale;
}

async function main() {
  const help = loadHelp(root);
  const found = [];
  for (const [name, check] of CHECKS) {
    const problems = await check(root, help);
    found.push([name, problems]);
  }
  const stale = await stalePages();

  let broken = 0;
  for (const [name, problems] of found) {
    if (problems.length === 0) {
      console.log(`[drift] ${name}: in step`);
      continue;
    }
    broken += problems.length;
    console.error(`[drift] ${name}: ${problems.length} gaps`);
    for (const problem of problems) console.error(`  - ${problem}`);
  }
  if (stale.length > 0) {
    broken += stale.length;
    console.error(`[drift] out of date: ${stale.join(', ')}`);
    console.error('Run: npm run docs:build');
  }

  if (broken > 0) {
    console.error(`[drift] ${broken} gaps between the app and its documentation`);
    process.exit(1);
  }
  console.log('[drift] the app and its documentation say the same');
}

main().catch((error) => {
  console.error(`[drift] ${error.message}`);
  process.exit(1);
});
