#!/usr/bin/env node
/**
 * scripts/dco-check.mjs — DCO Sign-Off Gate
 *
 * Every commit carries a `Signed-off-by` trailer (Developer Certificate of Origin, see
 * CONTRIBUTING.md). Git reads the trailers in both modes, so the gate agrees with
 * `git log --format=%(trailers)` and with a DCO check on GitHub: a commented-out line, or a
 * sign-off that is not in the last paragraph of the message, is none.
 *
 * Modes:
 *   --commit-msg <file>   The message about to be committed (Git commit-msg hook)
 *   --history             Every commit a remote holds, HEAD, and the refs named below: the
 *                         history a reader can reach, and the one a push is about to publish
 *                         (Git pre-push hook, CI, `npm run dco`)
 *   --history-ref <ref>   A ref a push is about to publish that is on no remote yet (repeatable)
 *
 * A merge commit joins commits that are checked and is left alone. The commits made before the
 * gate existed are listed in scripts/dco-baseline.txt and pass; a commit made after it is signed,
 * whatever the file says. Every run first reads messages and a history whose answer is known.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASELINE_FILE = fileURLToPath(new URL('dco-baseline.txt', import.meta.url));
// The history a reader can reach, as the zero-leak guard reads it. A local branch that was never
// pushed, a stash, a note or a replacement is the developer's own, and is none of them.
const SCOPE = ['--remotes'];
const historyRefs = [];
// A commit is four fields, and no field holds a NUL: a trailer cannot forge the separator.
const LOG_FORMAT = '%H%x00%P%x00%s%x00%(trailers:unfold)';
// `Name <mail@host>` on a line of its own; a bare key or a name without an address is none.
const SIGN_OFF = /^signed-off-by:\s*\S.*\s<[^<>\s@]+@[^<>\s]+>\s*$/i;

// A replaced object could stand in for an unsigned commit, so none is read. What Git says on the
// error stream is reported by the gate in its own words, not twice.
function git(gitArgs, input = '') {
  return execFileSync('git', ['--no-replace-objects', ...gitArgs], {
    input,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 50 * 1024 * 1024,
  });
}

// Lines the way Git wrote them. An editor on Windows ends them with `\r\n`, and a folded trailer
// keeps its `\r` inside the line.
const lines = (text) => text.replace(/\r/g, '').split('\n').filter(Boolean);
const isSigned = (trailers) => trailers.some((trailer) => SIGN_OFF.test(trailer));

// The trailers Git reads in a message, one a line.
const trailersOf = (message) => lines(git(['interpret-trailers', '--parse'], message));

// `git log -z` ends a commit with a NUL.
function parseLog(text) {
  const fields = text.split('\0');
  const commits = [];
  for (let i = 0; i + 3 < fields.length; i += 4) {
    const [sha, parents, subject, block] = fields.slice(i, i + 4);
    commits.push({ sha, subject, merge: parents.includes(' '), signed: isSigned(lines(block)) });
  }
  return commits;
}

const ADDRESS = 'Dev <dev@example.invalid>';
const MUST_SIGN = [
  `subject\n\nSigned-off-by: ${ADDRESS}\n# a line the editor left\n`,
  `subject\n\nbody\n\nReviewed-by: Rev <rev@example.invalid>\nsigned-off-by: ${ADDRESS}\n`,
  `subject\n\nSigned-off-by: Dev\r\n <dev@example.invalid>\r\n`,
];
const MUST_NOT_SIGN = [
  'subject\n\nbody\n',
  `subject\n\nbody\n\n# Signed-off-by: ${ADDRESS}\n`,
  `subject\n\nSigned-off-by: ${ADDRESS}\n\nMore prose in a paragraph after the sign-off.\n`,
  'subject\n\nbody\n\nSigned-off-by: Dev\n',
];
// Four commits as `git log -z` writes them: one signed under another trailer, a merge, one with
// the sign-off forged inside another trailer, and one with nothing.
const LOG = [
  `${'a'.repeat(40)}\0\0subject\0Reviewed-by: Rev <rev@example.invalid>\nSigned-off-by: ${ADDRESS}\n`,
  `${'b'.repeat(40)}\0${'a'.repeat(40)} ${'c'.repeat(40)}\0Merge branch 'feature'\0`,
  `${'c'.repeat(40)}\0\0subject\0Reviewed-by: Rev <rev@example.invalid>\x1fSigned-off-by: ${ADDRESS}\n`,
  `${'d'.repeat(40)}\0\0subject\0`,
].join('\0') + '\0';

function selfTest() {
  const broken = [];
  for (const message of MUST_SIGN) {
    if (!isSigned(trailersOf(message))) broken.push(`a sign-off is not read:\n${message}`);
  }
  for (const message of MUST_NOT_SIGN) {
    if (isSigned(trailersOf(message))) broken.push(`a sign-off is invented:\n${message}`);
  }
  const [signed, merge, forged, bare] = parseLog(LOG);
  if (!signed.signed || !merge.merge || forged.signed || bare.signed) {
    broken.push('the history is not read the way Git writes it');
  }
  if (broken.length > 0) {
    console.error('\n[DCO] SELF-TEST FAILED:\n');
    for (const entry of broken) console.error(`  - ${entry}`);
    console.error('\nFix the reading, or its sample if the behaviour changed on purpose.\n');
    process.exit(1);
  }
}

// HEAD joins the refs when it names a commit, so a detached HEAD is read too.
function scope() {
  try {
    git(['rev-parse', '-q', '--verify', 'HEAD']);
    return [...SCOPE, ...historyRefs, 'HEAD'];
  } catch {
    return [...SCOPE, ...historyRefs]; // an unborn HEAD names no commit
  }
}

function listedCommits() {
  if (!fs.existsSync(BASELINE_FILE)) return new Set();
  const content = fs.readFileSync(BASELINE_FILE, 'utf8');
  return new Set(content.split(/\r?\n/).map((line) => line.replace(/#.*$/, '').trim()).filter(Boolean));
}

// The commits that brought this gate into the history: a listed commit must be older than each.
const gateCommits = () =>
  git(['log', ...scope(), '--diff-filter=A', '--format=%H', '--', ':/scripts/dco-check.mjs'])
    .split('\n')
    .filter(Boolean);

const isAncestor = (older, newer) => {
  try {
    git(['merge-base', '--is-ancestor', older, newer]);
    return true;
  } catch {
    return false; // not an ancestor, or not in this history
  }
};

function checkMessage(file) {
  // `git merge` runs this hook with "Merge branch …", which nobody signs; the commits it joins
  // are checked. MERGE_HEAD is another commit for as long as the merge is open.
  let merging = false;
  try {
    merging = git(['rev-parse', 'MERGE_HEAD']).trim() !== git(['rev-parse', 'HEAD']).trim();
  } catch {
    // no merge in progress
  }
  const message = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (merging || isSigned(trailersOf(message))) {
    console.log('[DCO] PASS (self-test, --commit-msg)');
    return;
  }
  console.error('\n[DCO] BLOCKED — the commit message has no Signed-off-by trailer.\n');
  console.error('Sign the commit — the Developer Certificate of Origin, CONTRIBUTING.md — and commit again:');
  console.error('  git commit -s                     a new commit');
  console.error('  git commit --amend --no-edit -s   the commit that was just made\n');
  process.exit(1);
}

function checkHistory() {
  const commits = parseLog(git(['log', '-z', ...scope(), `--format=${LOG_FORMAT}`]));
  const listed = listedCommits();
  const gates = gateCommits();
  const unsigned = [];
  const afterGate = [];
  let exempt = 0;
  for (const commit of commits) {
    if (commit.merge || commit.signed) continue;
    if (!listed.has(commit.sha)) unsigned.push(commit);
    else if (gates.some((gate) => isAncestor(gate, commit.sha))) afterGate.push(commit);
    else exempt += 1;
  }
  if (unsigned.length > 0 || afterGate.length > 0) {
    console.error(`\n[DCO] BLOCKED — ${unsigned.length + afterGate.length} commit(s) without Signed-off-by:\n`);
    for (const commit of unsigned) console.error(`  - ${commit.sha.slice(0, 7)} ${commit.subject}`);
    for (const commit of afterGate) {
      console.error(`  - ${commit.sha.slice(0, 7)} ${commit.subject} — listed in scripts/dco-baseline.txt, but made after the gate`);
    }
    console.error('\nSign them (`git rebase --signoff <base>`); the baseline covers only a commit made before the gate.\n');
    process.exit(1);
  }
  const known = new Set(commits.map((commit) => commit.sha));
  const gone = [...listed].filter((sha) => !known.has(sha)).length;
  if (gone > 0) {
    console.warn(`[DCO] NOTE — scripts/dco-baseline.txt lists ${gone} commit(s) that are not in this history; remove the ones that are gone.`);
  }
  if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') {
    console.warn('[DCO] NOTE — this history is shallow; the commits outside it are not checked.');
  }
  const counted = commits.filter((commit) => !commit.merge).length;
  console.log(`[DCO] PASS (self-test, --history, ${counted} commits, ${exempt} in baseline)`);
}

selfTest();
try {
  const args = [];
  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i] === '--history-ref' && process.argv[i + 1]) historyRefs.push(process.argv[++i]);
    else args.push(process.argv[i]);
  }
  const [mode, file] = args;
  if (mode === '--commit-msg' && file) {
    checkMessage(file);
  } else if (mode === undefined || mode === '--history') {
    checkHistory();
  } else {
    console.error('usage: node scripts/dco-check.mjs (--commit-msg <file> | --history [--history-ref <ref>…])');
    process.exit(2);
  }
} catch (error) {
  // A Git that does not answer is not an empty history.
  console.error(`\n[DCO] FAILED — Git did not answer:\n${String(error.stderr || error.message).trim().split('\n').slice(0, 3).join('\n')}\n`);
  process.exit(2);
}
