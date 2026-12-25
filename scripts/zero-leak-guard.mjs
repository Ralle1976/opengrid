#!/usr/bin/env node
/**
 * scripts/zero-leak-guard.mjs — Born-Public Zero-Leak Hygiene Gate
 *
 * Modes:
 *   --staged              Scan staged files + staged diff (Git pre-commit hook)
 *   --commit-msg <file>   Scan commit message before commit is created (Git commit-msg hook)
 *   --worktree            Scan all tracked/non-ignored working tree files (CI / local check)
 *   --history [<sha>…]    Scan the history that is published or about to be, with its commit
 *                         messages: remote-tracking refs, tags, HEAD and the named commits
 *                         (pre-push / CI)
 *
 * Every run first checks that each rule catches its samples and leaves harmless text alone, so an
 * edit cannot make a rule quietly stop matching.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const rawArgs = process.argv.slice(2);
const args = new Set();
// The commits a push is about to publish; the pre-push hook names them on the command line.
const pushed = [];
let commitMsgFile = null;
for (let i = 0; i < rawArgs.length; i++) {
  if (rawArgs[i] === '--commit-msg' && rawArgs[i + 1]) {
    commitMsgFile = rawArgs[++i];
    args.add('--commit-msg');
  } else if (/^[0-9a-f]{40}$/.test(rawArgs[i])) {
    pushed.push(rawArgs[i]);
  } else {
    args.add(rawArgs[i]);
  }
}
if (!args.has('--staged') && !args.has('--worktree') && !args.has('--history') && !args.has('--commit-msg')) {
  args.add('--staged');
}

// The guard carries samples of what it forbids, so nothing scans it.
const SELF_REL_PATHS = new Set(['scripts/zero-leak-guard.mjs']);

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
  { id: 'secret-assign', re: /(?:api[_-]?key|secret[_-]?key|access[_-]?token|private[_-]?token)\s*[:=]\s*['"][A-Za-z0-9_\-\.\/\+]{16,}['"]/i, msg: 'Hardcoded secret assignment detected' },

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
  { id: 'private-domain', re: /\b[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.(?:lan|local|internal|home(?:\.arpa)?|localhost)\b/i, msg: 'Private / internal hostname detected' },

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
  'secret-assign': ['api_key = "', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '"'].join(''),
  'abs-path-win': ['D:\\work\\repo\\src', 'D:\\\\work\\\\repo'],
  'abs-path-win-slash': 'E:/builds/runner',
  'abs-path-posix': ['/home/someone/project', '(/root/someone/.ssh)'],
  'private-ip-192': '192.168.1.20',
  'private-ip-10': '10.0.0.5',
  'private-ip-172': '172.20.1.5',
  'private-ip-link-local': '169.254.10.1',
  'private-ip-v6': 'fe80::1ff:fe23:4567:890a',
  'private-domain': ['https://nas.lan/share', 'ssh admin@build.home.arpa'],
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
    else if (![].concat(MUST_CATCH[rule.id]).some((sample) => rule.re.test(sample))) {
      broken.push(`rule "${rule.id}" catches nothing: ${[].concat(MUST_CATCH[rule.id]).join(' | ')}`);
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

function checkContent(scope, label, text) {
  const norm = label.replace(/\\/g, '/');
  if (SELF_REL_PATHS.has(norm)) return;
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const rule of ALL_CONTENT_RULES) {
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
  // What is published or about to be is read: the remote-tracking refs, the tags, the commits a
  // push named and, when it names a commit, HEAD — which is what CI checks out. A local branch
  // that was never pushed blocks no push.
  const scope = ['--remotes', '--tags', ...pushed];
  try {
    git(['rev-parse', '--verify', 'HEAD']);
    scope.push('HEAD');
  } catch {
    // an unborn HEAD names no commit
  }
  // A repository without a commit has no history to read; Git says so, and that is no finding.
  let published = 0;
  try {
    published = Number(git(['rev-list', '--count', ...scope]).trim() || '0');
  } catch {
    published = 0;
  }
  if (published > 0) {
    // Check commit messages & trailers
    const logMsgs = git(['log', ...scope, '--format=%H %s%n%b%n---END---']);
    checkContent('history-msg', 'git-log-messages', logMsgs);

    // Check the added lines of that history. The guard is left out: it holds samples on purpose.
    const diffOut = git(['log', ...scope, '-p', '--unified=0', '--', '.', ':!scripts/zero-leak-guard.mjs']);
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
  console.error('\nFix all findings before committing or pushing. Never bypass this gate.');
  if (findings.some((f) => f.scope.startsWith('history'))) {
    console.error(
      'The history read is the published one; a remote-tracking ref whose branch is gone on the remote leaves after `git fetch --prune`.\n'
    );
  }
  process.exit(1);
}

console.log(`[ZERO-LEAK-GUARD] PASS (self-test, ${[...args].join(', ')})`);
