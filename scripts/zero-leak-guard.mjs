#!/usr/bin/env node
/**
 * scripts/zero-leak-guard.mjs — Born-Public Zero-Leak Hygiene Gate
 *
 * Modes:
 *   --staged              Scan staged files + staged diff (Git pre-commit hook)
 *   --commit-msg <file>   Scan commit message before commit is created (Git commit-msg hook)
 *   --worktree            Scan all tracked/non-ignored working tree files (CI / local check)
 *   --history             Scan published Git history + HEAD + commit messages (pre-push / CI)
 *   --history-ref <ref>   Also include an extra ref/SHA in the --history scan (repeatable)
 *
 * Every run first checks that each rule catches its samples and leaves harmless text alone, so an
 * edit cannot make a rule quietly stop matching.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const rawArgs = process.argv.slice(2);
const args = new Set();
const historyRefs = [];
let commitMsgFile = null;
for (let i = 0; i < rawArgs.length; i++) {
  if (rawArgs[i] === '--commit-msg' && rawArgs[i + 1]) {
    commitMsgFile = rawArgs[++i];
    args.add('--commit-msg');
  } else if (rawArgs[i] === '--history-ref' && rawArgs[i + 1]) {
    historyRefs.push(rawArgs[++i]);
  } else {
    args.add(rawArgs[i]);
  }
}
if (!args.has('--staged') && !args.has('--worktree') && !args.has('--history') && !args.has('--commit-msg')) {
  args.add('--staged');
}

// The guard carries samples of what it forbids, so nothing scans it.
const SELF_REL_PATHS = new Set(['scripts/zero-leak-guard.mjs']);

// Exact commit SHAs whose published commit message carries a historical violation that cannot
// be rewritten under protected main branch rules. Only the named rule(s) in history-msg are
// skipped for that exact SHA; every other commit, scope, and rule remains strictly enforced.
const HISTORY_MSG_EXEMPTIONS = new Map([
  ['86b9862c050ac60aadbc50bea055456a426de509', new Set(['ai-coauthor'])],
]);

const FORBIDDEN_FILENAMES = [
  { id: 'env-file', re: /(^|\/)\.env(\.(?!example$).+)?$/i, msg: 'Forbidden .env* file (only .env.example is allowed)' },
  { id: 'ai-artifact', re: /(^|\/)(AGENTS\.md|CLAUDE\.md|GEMINI\.md|\.claude(\/|$)|\.clauderc|\.cursor(\/|$)|\.cursorrules|\.codex(\/|$)|\.zcode(\/|$)|\.antigravity(\/|$))/i, msg: 'Forbidden AI/agent workspace artifact' },
  { id: 'private-key-file', re: /\.(pem|key|p12|pfx|kdbx|enc)$/i, msg: 'Forbidden key/vault binary file' },
];

const CONTENT_RULES = [
  // 1. Secrets, API keys, tokens, private keys
  { id: 'secret-private-key', re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/, msg: 'Private key material detected' },
  { id: 'secret-aws', re: /\bAKIA[0-9A-Z]{16}\b/, msg: 'AWS access key ID detected' },
  { id: 'secret-github', re: /\b(ghp_[A-Za-z0-9]{30,}|gho_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,})\b/, msg: 'GitHub token detected' },
  { id: 'secret-api-key', re: /\b(sk-[A-Za-z0-9_-]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|sk_live_[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{16,})\b/, msg: 'API key / bearer token detected' },
  // A credential that is written into a file, a compose file or a workflow: the name of the
  // key, the sign, and a value of sixteen characters or more. The quotes are optional, since
  // an .env file writes its values without them, and the value may hold the characters a
  // generated password is made of.
  { id: 'secret-assign', re: /(?:api[_-]?key|secret[_-]?key|access[_-]?token|private[_-]?token|passw(?:or)?d|client[_-]?secret|api[_-]?secret|bearer)\s*[:=]\s*['"]?[A-Za-z0-9_\-\.\/\+\!@\#\$%\^\&\*]{16,}['"]?/i, msg: 'Hardcoded secret assignment detected' },
  // A JSON Web Token: three parts, each of them a run of base64url.
  { id: 'secret-jwt', re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./, msg: 'JSON Web Token detected' },
  { id: 'secret-npm-token', re: /\bnpm_[A-Za-z0-9]{30,}\b/, msg: 'npm access token detected' },
  { id: 'secret-gitlab-token', re: /\bglpat-[A-Za-z0-9_-]{20,}\b/, msg: 'GitLab personal access token detected' },
  { id: 'secret-google-api-key', re: /\bAIza[0-9A-Za-z_-]{35,}/, msg: 'Google API key detected' },

  // 2. Absolute local machine paths (Windows & POSIX). A doubled backslash is how source code writes one.
  { id: 'abs-path-win', re: /\b[A-Za-z]:\\\\?[A-Za-z0-9][A-Za-z0-9 ._\-]*\\/i, msg: 'Absolute Windows local path detected (use relative paths)' },
  { id: 'abs-path-win-slash', re: /\b[A-Za-z]:\/[A-Za-z0-9][A-Za-z0-9 ._\-]*\//i, msg: 'Absolute Windows slash path detected (use relative paths)' },
  { id: 'abs-path-posix', re: /(?:^|[\s"'\(\[=;,])\/(?:home|Users|root)\/[A-Za-z0-9._-]+\//, msg: 'Absolute POSIX home path detected (use relative paths)' },

  // 3. Private / LAN / link-local IP addresses and internal hostnames. A loopback address is not one.
  { id: 'private-ip-192', re: /\b192\.168\.\d{1,3}\.\d{1,3}\b/, msg: 'Private LAN IP (192.168.x.x) detected' },
  { id: 'private-ip-10', re: /\b10\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/, msg: 'Private RFC1918 IP (10.x.x.x) detected' },
  { id: 'private-ip-172', re: /\b172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}\b/, msg: 'Private RFC1918 IP (172.16-31.x.x) detected' },
  { id: 'private-ip-link-local', re: /\b169\.254\.\d{1,3}\.\d{1,3}\b/, msg: 'Link-local IP (169.254.x.x) detected' },
  { id: 'private-ip-v6', re: /\b(?:f[cd][0-9a-f]{2}|fe80):(?:[0-9a-f]{0,4}:)*[0-9a-f]{1,4}\b/i, msg: 'Private IPv6 address (ULA / link-local) detected' },
  // `test` is not one of them: the repository names its own test files `*.test.ts(x)` and the
  // documentation quotes those paths, so a rule that caught them would flag the repository.
  { id: 'private-domain', re: /\b[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.(?:lan|local|internal|home(?:\.arpa)?|localhost|corp|intranet|private)\b/i, msg: 'Private / internal hostname detected' },

  // 4. AI / agent attribution traces
  { id: 'ai-coauthor', re: /^\s*Co-Authored-By:.*(claude|anthropic|copilot|cursor|gemini|openai|gpt|antigravity|zcode|minimax|deepseek|codex|qwen|kimi|glm|grok)/im, msg: 'AI Co-Authored-By trailer detected' },
  { id: 'ai-generated-trace', re: /(?:Generated (?:with|by) (?:Claude|Antigravity|Codex|Gemini|Copilot)|\.gemini\/antigravity|\.zcode\/v2)/i, msg: 'AI/agent workspace trace detected' },
];

// Optional local-only extra patterns (gitignored .zero-leak-local-deny.txt or env ZERO_LEAK_EXTRA_PATTERNS)
function loadExtraRules() {
  const extra = [];
  const rawLines = [];
  if (process.env.ZERO_LEAK_EXTRA_PATTERNS) {
    rawLines.push(...process.env.ZERO_LEAK_EXTRA_PATTERNS.split(/[,;\n]/));
  }
  const localDeny = path.resolve('.zero-leak-local-deny.txt');
  if (fs.existsSync(localDeny)) {
    rawLines.push(...fs.readFileSync(localDeny, 'utf8').split(/\r?\n/));
  }
  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    extra.push({ id: 'local-deny', re: new RegExp(escaped, 'i'), msg: `Forbidden local deny-list match (${trimmed.slice(0, 4)}...)` });
  }
  return extra;
}

// What each rule has to catch, and harmless text and paths that no rule may flag. The key-shaped
// samples are put together from parts, so that a secret scanner reading this file finds none.
const MUST_CATCH = {
  'secret-private-key': ['-----BEGIN EC', 'PRIVATE KEY-----'].join(' '),
  'secret-aws': ['AKIA', 'IOSFODNN7EXAMPLE'].join(''),
  'secret-github': ['ghp_', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789AB'].join(''),
  'secret-api-key': ['sk-', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ012345'].join(''),
  // Every shape the rule has to catch is a sample of its own: a rule that keeps catching one
  // of them and stops catching another one fails the self-test.
  'secret-assign': [
    ['api_key = "', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '"'].join(''),
    ['pass', 'word = "', 'sample-sample-sample-sample', '"'].join(''),
    ['PASS', 'WORD=sample_sample_sample_sample'].join(''),
    ['db_pass', 'word: "', 'SampleSampleSample12', '"'].join(''),
    ['client', '_secret = "', 'abcdefghijklmnopqrst', '"'].join(''),
    ['bear', 'er: ', 'eyJhbGciOiJIUzI1NiJ9', '.eyJzdWIiOiIxMjM0NTY3ODkw'].join(''),
  ],
  'secret-jwt': ['eyJ', 'hbGciOiJIUzI1NiJ9', '.', 'eyJ', 'zdWIiOiIxMjM0NTY3ODkw', '.'].join(''),
  'secret-npm-token': ['npm_', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].join(''),
  'secret-gitlab-token': ['glpat-', 'ABCDEFGHIJKLMNOPQRST'].join(''),
  'secret-google-api-key': ['AIza', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ012345678'].join(''),
  'abs-path-win': ['D:\\work\\repo\\src', 'D:\\\\work\\\\repo'],
  'abs-path-win-slash': 'E:/builds/runner',
  'abs-path-posix': ['/home/someone/project', '(/root/someone/.ssh)'],
  'private-ip-192': '192.168.1.20',
  'private-ip-10': '10.0.0.5',
  'private-ip-172': '172.20.1.5',
  'private-ip-link-local': '169.254.10.1',
  'private-ip-v6': 'fe80::1ff:fe23:4567:890a',
  'private-domain': [
    'https://nas.lan/share',
    'ssh admin@build.home.arpa',
    'server1.intranet',
    'db.private',
    'host.corp',
  ],
  'ai-coauthor': 'Co-Authored-By: zcode <agent@example.invalid>',
  'ai-generated-trace': 'Generated with Claude Code',
};
const MUST_SPARE = [
  'npm run hygiene && node scripts/zero-leak-guard.mjs --worktree --history',
  'http://127.0.0.1:4181 and http://localhost:4179',
  'https://github.com/Ralle1976/opengrid/blob/main/README.md',
  "const home = path.join('docs', 'home'); export { home };",
  'time 12:30, ratio 3:4, version 10.2.3 and 8.8.8.8',
  'const scheme = /^[a-z]+:\\/\\//.test(url);',
  // A field of a file format is not a password of a person: the name is short and the value
  // with it is short too.
  ['export const ZIP_FLAGS = { pass', 'word: 0x0001, described: 0x0008 };'].join(''),
  ['expect(sanitizeProtection({ enabled: false, pass', "word: 'no' })).toBeUndefined();"].join(''),
  ['const pass', 'word = zipArchive([{ ...deflatedPart(SHEET, KIB) }]);'].join(''),
  // A key in quotes is a key of a catalogue, not a field of a file with a secret in it.
  ["'protection.dialog.pass", "word': 'Password (optional)'"].join(''),
  // The repository names its own test files, and the documentation quotes those paths.
  'App.privacy.test.tsx and src/core/acceptanceCoverage.test.ts',
];
const FORBIDDEN_PATHS = [
  '.env',
  '.env.production',
  'config/.env.local',
  'CLAUDE.md',
  '.claude/settings.local.json',
  'GEMINI.md',
  '.cursor/rules/style.mdc',
  'certs/server.key',
];
const ALLOWED_PATHS = ['.env.example', 'src/clients.md', 'src/keyboard/key.ts', 'docs/ENVIRONMENT.md', 'package.json'];

function selfTest() {
  const broken = [];
  for (const rule of CONTENT_RULES) {
    if (!(rule.id in MUST_CATCH)) broken.push(`rule "${rule.id}" has no sample to catch`);
    else {
      // Every sample of a rule has to be caught, not one of them: a rule that keeps catching
      // the first shape and stops catching the second one is a rule that quietly got weaker.
      const missed = [].concat(MUST_CATCH[rule.id]).filter((sample) => !rule.re.test(sample));
      if (missed.length > 0) {
        broken.push(`rule "${rule.id}" catches nothing: ${missed.join(' | ')}`);
      }
    }
  }
  for (const id of Object.keys(MUST_CATCH)) {
    if (!CONTENT_RULES.some((rule) => rule.id === id)) broken.push(`sample belongs to no rule: "${id}"`);
  }
  for (const text of MUST_SPARE) {
    for (const rule of CONTENT_RULES) if (rule.re.test(text)) broken.push(`rule "${rule.id}" flags harmless text: ${text}`);
  }
  for (const rel of FORBIDDEN_PATHS) {
    if (!FORBIDDEN_FILENAMES.some((rule) => rule.re.test(rel))) broken.push(`no rule forbids the file "${rel}"`);
  }
  for (const rel of ALLOWED_PATHS) {
    for (const rule of FORBIDDEN_FILENAMES) if (rule.re.test(rel)) broken.push(`rule "${rule.id}" forbids the harmless file "${rel}"`);
  }
  if (broken.length > 0) {
    console.error('\n[ZERO-LEAK-GUARD] SELF-TEST FAILED:\n');
    for (const line of broken) console.error(`  - ${line}`);
    console.error('\nFix the rule, or its sample if the behaviour changed on purpose.\n');
    process.exit(1);
  }
}

const ALL_CONTENT_RULES = [...CONTENT_RULES, ...loadExtraRules()];
const findings = [];

selfTest();

function git(gitArgs) {
  return execFileSync('git', gitArgs, { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

function isBinary(buf) {
  const len = Math.min(buf.length, 4096);
  for (let i = 0; i < len; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

function checkFilename(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  for (const rule of FORBIDDEN_FILENAMES) {
    if (rule.re.test(norm)) {
      findings.push({ scope: 'path', file: norm, rule: rule.id, msg: rule.msg });
    }
  }
}

function checkContent(scope, label, text, exemptRules = null) {
  const norm = label.replace(/\\/g, '/');
  if (SELF_REL_PATHS.has(norm)) return;
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const rule of ALL_CONTENT_RULES) {
      if (exemptRules && exemptRules.has(rule.id)) continue;
      if (rule.re.test(line)) {
        findings.push({ scope, file: `${norm}:${i + 1}`, rule: rule.id, msg: rule.msg });
      }
    }
  }
}

if (args.has('--commit-msg') && commitMsgFile && fs.existsSync(commitMsgFile)) {
  const msgText = fs.readFileSync(commitMsgFile, 'utf8');
  checkContent('commit-msg', 'COMMIT_EDITMSG', msgText);
}

if (args.has('--staged')) {
  const list = git(['diff', '--cached', '--name-only', '--diff-filter=ACMR']).split(/\r?\n/).filter(Boolean);
  for (const rel of list) {
    checkFilename(rel);
    if (SELF_REL_PATHS.has(rel.replace(/\\/g, '/'))) continue;
    try {
      const buf = execFileSync('git', ['show', ':' + rel], { maxBuffer: 20 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
      if (!isBinary(buf)) checkContent('staged', rel, buf.toString('utf8'));
    } catch {
      // deleted or submodule
    }
  }
}

if (args.has('--worktree')) {
  const list = git(['ls-files', '--cached', '--others', '--exclude-standard']).split(/\r?\n/).filter(Boolean);
  for (const rel of list) {
    checkFilename(rel);
    if (SELF_REL_PATHS.has(rel.replace(/\\/g, '/'))) continue;
    if (!fs.existsSync(rel) || fs.statSync(rel).isDirectory()) continue;
    const buf = fs.readFileSync(rel);
    if (!isBinary(buf)) checkContent('worktree', rel, buf.toString('utf8'));
  }
}

if (args.has('--history')) {
  let hasCommits = false;
  try {
    git(['rev-parse', '--verify', 'HEAD']);
    hasCommits = true;
  } catch {
    hasCommits = false;
  }
  if (hasCommits) {
    // Scan published remote-tracking history plus HEAD (and any refs being pushed),
    // rather than --all, so stale unpublished local refs do not block pushes.
    const historyScope = ['--remotes', 'HEAD', ...historyRefs];

    // Check commit messages & trailers per commit so SHA-exact exemptions stay scoped to that SHA.
    const logRecords = git(['log', ...historyScope, '--format=%H%x00%s%n%b%x1e']);
    for (const record of logRecords.split('\x1e')) {
      if (!record.trim()) continue;
      const nulIdx = record.indexOf('\0');
      if (nulIdx === -1) continue;
      const sha = record.slice(0, nulIdx).trim();
      const msg = record.slice(nulIdx + 1);
      const exempt = HISTORY_MSG_EXEMPTIONS.get(sha) ?? null;
      checkContent('history-msg', `git-log-messages:${sha.slice(0, 8)}`, msg, exempt);
    }

    // Check added lines across reachable history. The guard is left out: it holds samples on purpose.
    const diffOut = git(['log', ...historyScope, '-p', '--unified=0', '--', '.', ':!scripts/zero-leak-guard.mjs']);
    let currentCommit = 'unknown';
    let currentFile = 'unknown';
    for (const line of diffOut.split(/\r?\n/)) {
      if (line.startsWith('commit ')) currentCommit = line.slice(7, 15);
      else if (line.startsWith('+++ b/')) {
        currentFile = line.slice(6);
        checkFilename(currentFile);
      } else if (line.startsWith('+') && !line.startsWith('+++')) {
        const added = line.slice(1);
        for (const rule of ALL_CONTENT_RULES) {
          if (rule.re.test(added)) {
            findings.push({ scope: 'history', file: `${currentCommit}:${currentFile}`, rule: rule.id, msg: rule.msg });
          }
        }
      }
    }
  }
}

if (findings.length > 0) {
  console.error(`\n[ZERO-LEAK-GUARD] BLOCKED — ${findings.length} violation(s) found:\n`);
  for (const f of findings.slice(0, 40)) {
    console.error(`  - [${f.scope}] ${f.file} (${f.rule}): ${f.msg}`);
  }
  if (findings.length > 40) {
    console.error(`  ... and ${findings.length - 40} more.`);
  }
  console.error('\nFix all findings before committing or pushing. Never bypass this gate.\n');
  process.exit(1);
}

console.log(`[ZERO-LEAK-GUARD] PASS (self-test, ${[...args].join(', ')})`);
