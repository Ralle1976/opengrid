#!/usr/bin/env node
/**
 * scripts/sheetjs-version-check.mjs — watches the version of the spreadsheet library
 *
 * The library is not on the npm registry in the version OpenGrid uses: the manifest points at
 * a tarball on the vendor's own host, because the registry still carries the old release with
 * the known advisories in it. A package that is not on the registry is not seen by Dependabot
 * and not by `npm audit`, so a new release of it - the one that fixes a published advisory -
 * would be noticed by hand otherwise.
 *
 * This script asks the vendor for the tarball of its latest release, reads the version out of
 * the manifest in it, and compares it with the version the manifest of the repository pins. The
 * tarball is read in the memory of the script and is written nowhere.
 *
 *   node scripts/sheetjs-version-check.mjs
 *
 *   --latest-url <url>   the tarball of the latest release (the vendor's, by default)
 *
 * Exit 0: the pinned version is the latest one.
 * Exit 1: a newer release is there, and it is named.
 * Exit 2: the vendor could not be reached, or its answer was not understood.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR = 'https://cdn.sheetjs.com';
const LATEST_URL = `${VENDOR}/xlsx-latest/xlsx-latest.tgz`;

/** The version the manifest of the repository pins, out of the URL of the tarball. */
export function pinnedVersion(manifest) {
  const url = manifest?.dependencies?.xlsx ?? '';
  const match = /xlsx-(\d+\.\d+\.\d+)\/xlsx-\1\.tgz$/.exec(url);
  return match ? match[1] : null;
}

/** The tarball of a version. */
export function tarballUrl(version) {
  return `${VENDOR}/xlsx-${version}/xlsx-${version}.tgz`;
}

/**
 * The version the manifest in the tarball names. The archive is a gzip stream of tar blocks
 * of 512 bytes; a block holds the name of the entry, its size in octal, and the content
 * follows in whole blocks of their own.
 */
export function versionInTarball(bytes) {
  const tar = zlib.gunzipSync(bytes);
  let offset = 0;
  while (offset + 512 <= tar.length) {
    const name = tar.toString('utf8', offset, offset + 100).replace(/\0.*$/, '').replace(/^\.\//, '');
    const size = parseInt(tar.toString('ascii', offset + 124, offset + 136).replace(/\0.*$/, '').trim(), 8) || 0;
    if (name === 'package/package.json') {
      const manifest = JSON.parse(tar.toString('utf8', offset + 512, offset + 512 + size));
      return typeof manifest.version === 'string' ? manifest.version : null;
    }
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return null;
}

/** A tarball with one file in it; the self-test reads the reader with it. */
function tarOf(name, content) {
  const head = Buffer.alloc(512);
  head.write(name, 0, 'utf8');
  head.write(`${content.length.toString(8).padStart(11, '0')}\0`, 124, 'ascii');
  head.write('ustar\0', 257, 'ascii');
  const body = Buffer.from(content, 'utf8');
  const padded = Buffer.alloc(Math.ceil(body.length / 512) * 512);
  body.copy(padded);
  return Buffer.concat([head, padded]);
}

function selfTest() {
  const broken = [];
  if (pinnedVersion({ dependencies: { xlsx: `${VENDOR}/xlsx-1.2.3/xlsx-1.2.3.tgz` } }) !== '1.2.3') {
    broken.push('the pinned version is not read out of the URL of the tarball');
  }
  if (pinnedVersion({ dependencies: { xlsx: 'https://example.invalid/xlsx.tgz' } }) !== null) {
    broken.push('a URL that names no version is read as one');
  }
  // Two entries, so that the reader has to skip a first one and its padding to find the second.
  const tarball = Buffer.concat([
    tarOf('package/README.md', 'a line of text\n'),
    tarOf('package/package.json', JSON.stringify({ name: 'xlsx', version: '1.2.3' })),
  ]);
  if (versionInTarball(zlib.gzipSync(tarball)) !== '1.2.3') {
    broken.push('the version in the tarball is not read');
  }
  if (broken.length > 0) {
    console.error('\n[SHEETJS] SELF-TEST FAILED:\n');
    for (const line of broken) console.error(`  - ${line}`);
    console.error('\nFix the reading, or its sample if the behaviour changed on purpose.\n');
    process.exit(1);
  }
}

function readFlag(name) {
  const at = process.argv.indexOf(name);
  return at >= 0 && process.argv[at + 1] ? process.argv[at + 1] : null;
}

async function main() {
  selfTest();

  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const version = pinnedVersion(manifest);
  if (!version) {
    console.error('[sheetjs] the manifest pins no spreadsheet library of the vendor.');
    process.exit(2);
  }

  const latestUrl = readFlag('--latest-url') ?? LATEST_URL;
  let latest;
  try {
    const response = await fetch(latestUrl, { redirect: 'follow' });
    if (!response.ok) throw new Error(`the vendor answered ${response.status}`);
    latest = versionInTarball(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(`[sheetjs] the vendor could not be reached: ${error.message}`);
    process.exit(2);
  }
  if (!latest) {
    console.error('[sheetjs] the answer of the vendor was not understood.');
    process.exit(2);
  }

  if (latest === version) {
    console.log(`[sheetjs] PASS (the pinned ${version} is the latest release)`);
    // The connection to the vendor is kept alive by the client of Node, and the script would
    // wait for it; it has said what it had to say.
    process.exit(0);
  }
  console.error(
    `[sheetjs] BLOCKED — ${version} is not the latest release any more; ${latest} is there.\n` +
      `  pinned: ${tarballUrl(version)}\n  latest: ${latestUrl}\n` +
      'Update the version in package.json and the lockfile.',
  );
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
