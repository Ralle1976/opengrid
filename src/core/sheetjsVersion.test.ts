/// <reference types="vite/client" />
/**
 * The watch of the spreadsheet library (#123). The library is not on the npm registry, so
 * neither Dependabot nor `npm audit` sees a new release of it.
 */
import { spawn } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import lockfile from '../../package-lock.json?raw';
import manifest from '../../package.json?raw';

const lock = JSON.parse(lockfile) as { packages: Record<string, { version?: string }> };
const pkg = JSON.parse(manifest) as { dependencies: Record<string, string> };

/** A tarball with the manifest of the vendor in it; the watch reads the version out of it. */
function tarballOf(version: string): Buffer {
  const content = JSON.stringify({ name: 'xlsx', version });
  const head = Buffer.alloc(512);
  head.write('package/package.json', 0, 'utf8');
  head.write(`${content.length.toString(8).padStart(11, '0')}\0`, 124, 'ascii');
  head.write('ustar\0', 257, 'ascii');
  const body = Buffer.from(content, 'utf8');
  const padded = Buffer.alloc(Math.ceil(body.length / 512) * 512);
  body.copy(padded);
  return zlib.gzipSync(Buffer.concat([head, padded]));
}

let server: Server;
let origin = '';
/** The version the vendor names as the latest one; nothing is there by default. */
let latest = '';

beforeAll(
  () =>
    new Promise<void>((resolve) => {
      server = createServer((_request, response) => {
        if (!latest) {
          response.writeHead(404);
          response.end();
          return;
        }
        const body = tarballOf(latest);
        response.writeHead(200, {
          'Content-Type': 'application/gzip',
          'Content-Length': body.length,
        });
        response.end(body);
      });
      server.listen(0, '127.0.0.1', () => {
        origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        resolve();
      });
    }),
);

afterAll(
  () =>
    new Promise<void>((resolve) => {
      server.close(() => resolve());
    }),
);

interface Report {
  status: number | null;
  stdout: string;
  stderr: string;
}

/**
 * The watch, run against the server above. It is started and not waited for in one step: the
 * server answers the script, and a wait in one step would hold the answers of the server
 * back.
 */
const check = (...args: string[]): Promise<Report> =>
  new Promise((resolve) => {
    const script = spawn(process.execPath, [
      path.join('scripts', 'sheetjs-version-check.mjs'),
      ...args,
    ]);
    let stdout = '';
    let stderr = '';
    script.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    script.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    script.on('close', (status) => resolve({ status, stdout, stderr }));
  });

describe('the pinned spreadsheet library (#123)', () => {
  it('comes from the host of the vendor and not from the registry', () => {
    // The registry still carries the old release with the known advisories in it; the version
    // OpenGrid uses is only on the host of the vendor.
    expect(pkg.dependencies.xlsx).toMatch(
      /^https:\/\/cdn\.sheetjs\.com\/xlsx-(\d+\.\d+\.\d+)\/xlsx-\1\.tgz$/,
    );
  });

  it('pins the version the lockfile holds', () => {
    const version = /xlsx-(\d+\.\d+\.\d+)\//.exec(pkg.dependencies.xlsx)?.[1] ?? '';
    expect(version).not.toBe('');
    expect(lock.packages['node_modules/xlsx']?.version).toBe(version);
  });
});

describe('the watch of the vendor (#123)', () => {
  it('passes while the pinned version is the latest one', async () => {
    latest = '0.20.3';
    const result = await check('--latest-url', `${origin}/latest.tgz`);
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain('[sheetjs] PASS');
  });

  it('fails when a newer release is there, and names it', async () => {
    latest = '0.21.0';
    const result = await check('--latest-url', `${origin}/latest.tgz`);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('[sheetjs] BLOCKED');
    expect(result.stderr).toContain('0.21.0');
  });

  it('fails when the vendor cannot be reached, and says so', async () => {
    // A network error is not a newer release; it must not read like one.
    latest = '';
    const result = await check('--latest-url', `${origin}/latest.tgz`);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('could not be reached');
  });
});
