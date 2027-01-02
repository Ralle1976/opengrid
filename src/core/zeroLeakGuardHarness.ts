/// <reference types="vite/client" />
/**
 * The throwaway clone the tests of the zero-leak guard run in: a clone with the guard of this
 * repository in it, and a Git of its own, so that neither the machine of the developer nor the
 * history of the repository reaches the scan.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import guard from '../../scripts/zero-leak-guard.mjs?raw';

export interface Clone {
  /** The directory of the clone. */
  root: string;
  /** The bare repository the clone pushes to. */
  remote: string;
  /** The Git configuration the clone reads; it holds nothing. */
  config: string;
}

export interface Report {
  status: number | null;
  stdout: string;
  stderr: string;
}

/** The environment of a run: no Git of the machine, no pattern of the machine. */
export function cleanEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^(GIT_|ZERO_LEAK_)/.test(key)),
  );
  env.GIT_CONFIG_NOSYSTEM = '1';
  return env;
}

/** A clone with the guard in it, a first commit and a remote to push to. */
export function createClone(): Clone {
  const root = mkdtempSync(path.join(tmpdir(), 'opengrid-zlg-'));
  const remote = `${root}-remote.git`;
  const config = `${root}-empty.gitconfig`;
  writeFileSync(config, '');
  const env = cleanEnv();
  env.GIT_CONFIG_GLOBAL = config;
  const run = (args: string[], cwd = root) => spawnSync('git', args, { cwd, encoding: 'utf8', env });
  run(['init', '-q', '-b', 'main']);
  run(['config', 'user.name', 'Dev']);
  run(['config', 'user.email', 'dev@example.invalid']);
  spawnSync('git', ['init', '-q', '--bare', remote], { cwd: tmpdir(), encoding: 'utf8', env });
  run(['remote', 'add', 'origin', remote]);
  const clone: Clone = { root, remote, config };
  write(clone, 'scripts/zero-leak-guard.mjs', guard);
  write(clone, 'README.md', '# clean\n');
  run(['add', '.']);
  run(['commit', '-q', '-m', 'chore: initial']);
  run(['push', '-q', '-u', 'origin', 'main']);
  return clone;
}

/** The clone and everything that belongs to it. */
export function removeClone(clone: Clone): void {
  rmSync(clone.root, { recursive: true, force: true });
  rmSync(clone.remote, { recursive: true, force: true });
  rmSync(clone.config, { force: true });
}

/** A run in the clone. */
export function run(clone: Clone, command: string, args: string[]): Report {
  const env = cleanEnv();
  env.GIT_CONFIG_GLOBAL = clone.config;
  const result = spawnSync(command, args, { cwd: clone.root, encoding: 'utf8', env });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

/** The guard of the repository, run in the clone. */
export function runGuard(clone: Clone, ...flags: string[]): Report {
  return run(clone, process.execPath, ['scripts/zero-leak-guard.mjs', ...flags]);
}

/** A file of the clone. */
export function write(clone: Clone, file: string, content: string): void {
  const target = path.join(clone.root, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}
