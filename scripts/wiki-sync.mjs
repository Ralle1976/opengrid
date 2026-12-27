#!/usr/bin/env node
/**
 * scripts/wiki-sync.mjs — holds the published wiki to the pages of the repository.
 *
 * The pages of the wiki live under docs/wiki; the wiki of the project on GitHub is a repository
 * of its own that nothing updates by itself, so the two fall apart in silence: the manual and the
 * help centre link a page, and the wiki still says what an older release did. This gate reads
 * both and names what differs, and it moves the pages when asked to.
 *
 *   npm run docs:check-wiki [-- <ref>]    the published wiki against origin/main; exit 1 on a gap
 *   npm run docs:publish-wiki [-- <ref>]  write the pages of a pushed ref into the wiki
 *
 * The wiki of a repository is created by GitHub when its first page is saved in the browser, and
 * by nothing else — not even a token with every right. While it does not exist, the check names
 * that one step and passes; the moment the wiki is there, the check holds it to the repository.
 *
 * A page is compared as its bytes, with the line ends Git may bend. `_Footer.md` and
 * `_Sidebar.md` belong to the wiki itself and are left alone. The wiki never leads the
 * repository: a ref that is on no remote is refused, and nothing is written that a reader
 * cannot reach. The commit in the wiki carries a sign-off, as a commit of the repository does.
 *
 * `OPENGRID_WIKI_URL` names another wiki repository; the tests use a local one.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIKI_DIR = 'docs/wiki';
const DEFAULT_REF = 'origin/main';
const WIKI_URL = process.env.OPENGRID_WIKI_URL ?? 'https://github.com/Ralle1976/opengrid.wiki.git';

const ownedByTheWiki = (name) => name.startsWith('_');
const eol = (text) => text.replace(/\r\n/g, '\n');

function git(args, cwd = root) {
  return execFileSync('git', ['--no-replace-objects', ...args], {
    cwd,
    encoding: 'utf8',
    // A wiki that cannot be read is reported, not asked for on a terminal; and Git says it in
    // English, whatever the locale of the machine, for the report reads the words.
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' },
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 32 * 1024 * 1024,
  });
}

/** The pages under docs/wiki as a ref of the repository holds them, by file name. */
function repoPages(ref) {
  const names = git(['ls-tree', '--name-only', ref, `${WIKI_DIR}/`])
    .split('\n')
    .map((name) => name.trim())
    .filter((name) => name.endsWith('.md'))
    .map((name) => name.slice(WIKI_DIR.length + 1));
  return Object.fromEntries(names.map((name) => [name, eol(git(['show', `${ref}:${WIKI_DIR}/${name}`]))]));
}

const pagesIn = (dir) =>
  Object.fromEntries(
    fs
      .readdirSync(dir)
      .filter((name) => name.endsWith('.md') && !ownedByTheWiki(name))
      .map((name) => [name, eol(fs.readFileSync(path.join(dir, name), 'utf8'))])
  );

/** A clone of the wiki in a temporary folder, for as long as `work` runs. */
function withWiki(work) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opengrid-wiki-'));
  try {
    git(['clone', '--quiet', WIKI_URL, dir], os.tmpdir());
    return work(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** What stands between the two, a line for the report. */
function gaps(repo, wiki, ref) {
  const found = [];
  for (const name of Object.keys(repo).sort()) {
    if (!(name in wiki)) found.push(`${name}: not in the wiki`);
    else if (wiki[name] !== repo[name]) found.push(`${name}: the wiki shows another text than ${ref}`);
  }
  for (const name of Object.keys(wiki).sort()) {
    if (!(name in repo)) found.push(`${name}: in the wiki, not in the repository`);
  }
  return found;
}

/**
 * The wiki of the repository is not there yet: Git says "not found" of a remote that was never
 * created, "does not exist" of a path that is not there, and "does not appear to be a git
 * repository" of a location it takes for a URL — as it takes a path with a colon, which the drive
 * letter of a Windows path has. Any other answer — a network that does not answer, a token that is
 * refused — is a failure of the gate, not a missing wiki.
 */
function wikiMissing(error) {
  const said = String(error.stderr || error.message);
  return /not found|does not exist|does not appear to be a git repository/i.test(said);
}

/**
 * The wiki of a repository is created by GitHub when its first page is saved in the browser;
 * nothing else creates it, not even a token with every right. The note names that one step.
 */
function missingWikiNote(pages) {
  console.log(`\n[wiki] NOTE — the wiki of the repository has no pages yet (${pages} page(s) wait in the repository).`);
  console.log('  1. Open https://github.com/Ralle1976/opengrid/wiki/_new and save a first page named "Home".');
  console.log('  2. Run: npm run docs:publish-wiki');
  console.log('  From then on this gate holds the published wiki to the repository.\n');
}

function check(ref) {
  const repo = repoPages(ref);
  try {
    return withWiki((dir) => ({ found: gaps(repo, pagesIn(dir), ref), pages: Object.keys(repo).length }));
  } catch (error) {
    if (!wikiMissing(error)) throw error;
    return { missing: true, pages: Object.keys(repo).length };
  }
}

function publish(ref) {
  const unpushed = git(['rev-list', '--count', ref, '--not', '--remotes']).trim();
  if (unpushed !== '0') {
    console.error(`\n[wiki] BLOCKED — ${ref} is on no remote (${unpushed} commit(s) not pushed); push it first.\n`);
    process.exit(1);
  }
  const pages = repoPages(ref);
  const sha = git(['rev-parse', '--short', ref]).trim();
  // The commit is the committer's of the repository, signed like a commit of the repository.
  const identity = [
    '-c',
    `user.name=${git(['config', 'user.name']).trim()}`,
    '-c',
    `user.email=${git(['config', 'user.email']).trim()}`,
  ];
  try {
    return withWiki((dir) => {
      let removed = 0;
      for (const name of fs.readdirSync(dir)) {
        if (name.endsWith('.md') && !ownedByTheWiki(name) && !(name in pages)) {
          fs.rmSync(path.join(dir, name));
          removed += 1;
        }
      }
      for (const [name, text] of Object.entries(pages)) fs.writeFileSync(path.join(dir, name), text);
      git(['add', '-A'], dir);
      if (git(['status', '--porcelain'], dir).trim() === '') {
        console.log(`[wiki] up to date (${Object.keys(pages).length} pages)`);
        return;
      }
      git([...identity, 'commit', '-q', '-s', '-m', `docs(wiki): publish the pages of the repository (${sha})`], dir);
      git(['push', '--quiet', 'origin', 'HEAD'], dir);
      console.log(`[wiki] published ${Object.keys(pages).length} pages from ${ref} (${sha})`);
      if (removed > 0) console.log(`[wiki] removed ${removed} page(s) the repository does not have; they stay in the history of the wiki`);
    });
  } catch (error) {
    if (!wikiMissing(error)) throw error;
    console.error('\n[wiki] BLOCKED — the wiki of the repository does not exist yet, so there is nothing to publish into.');
    console.error('  1. Open https://github.com/Ralle1976/opengrid/wiki/_new and save a first page named "Home".');
    console.error('  2. Run: npm run docs:publish-wiki\n');
    process.exit(1);
  }
}

function main() {
  const [mode, ref = DEFAULT_REF] = process.argv.slice(2);
  if (mode === '--check') {
    const { found, pages, missing } = check(ref);
    if (missing) {
      missingWikiNote(pages);
      process.exit(0);
    }
    if (found.length > 0) {
      console.error(`\n[wiki] BLOCKED — the published wiki and ${ref} differ (${found.length} gap(s)):\n`);
      for (const gap of found) console.error(`  - ${gap}`);
      console.error('\nMove the pages of a pushed ref into the wiki:  npm run docs:publish-wiki\n');
      process.exit(1);
    }
    console.log(`[wiki] PASS (the published wiki and ${ref} say the same, ${pages} pages)`);
  } else if (mode === '--publish') {
    publish(ref);
  } else {
    console.error('usage: node scripts/wiki-sync.mjs (--check [-- <ref>] | --publish [-- <ref>])');
    process.exit(2);
  }
}

try {
  main();
} catch (error) {
  const said = String(error.stderr || error.message).trim().split('\n').filter(Boolean);
  console.error(`\n[wiki] FAILED — ${said[0] ?? 'Git did not answer'}`);
  console.error(`The ref ${DEFAULT_REF} could not be read, or the wiki could not be reached.\n`);
  process.exit(2);
}
