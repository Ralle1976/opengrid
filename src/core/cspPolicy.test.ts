// @vitest-environment node
// The hook of the dev server lives in the vite config, and vite cannot load under jsdom.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Plugin } from 'vite';
import config from '../../vite.config';

const read = (file: string): string => readFileSync(join(process.cwd(), file), 'utf8');

/** The hook the dev server runs over the page before it serves it; it reads nothing but the html. */
const dropPolicy = (html: string): string => {
  // The config holds plain plugins, a plugin set that comes as an array is flattened away.
  const plugins = (config.plugins ?? []).flat() as Plugin[];
  const hook = plugins.find((p) => p.name === 'opengrid-drop-policy-in-dev')?.transformIndexHtml;
  if (typeof hook !== 'function') throw new Error('the dev server has no hook that drops the policy');
  // The hook takes the html and hands it back; it needs no context of its own.
  return (hook as (html: string) => string)(html);
};

/** The policy the page carries in its own head. */
const metaPolicy = (): string =>
  read('index.html').match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)"/)?.[1] ?? '';

/** The blocks of the deploy template, each with the text it holds. */
const deployBlocks = (): string[] =>
  read('deploy/nginx.conf')
    .split(/^server\s*\{/m)
    .slice(1)
    .map((block) => `server {${block}`);

/** The block that answers on the encrypted port, where the pages are served. */
const encryptedBlock = (): string => deployBlocks().find((block) => block.includes('listen 443')) ?? '';

/** The block that answers on the plain port, where nothing but the redirect is served. */
const plainBlock = (): string => deployBlocks().find((block) => /listen\s+80/.test(block)) ?? '';

describe('the policy of the page itself (sec-key:csp-meta)', () => {
  it('lets a chart be drawn as a picture', () => {
    // The PNG of a chart is drawn from an image of a blob; without `blob:` the export is refused.
    expect(metaPolicy()).toContain("img-src 'self' data: blob:;");
  });

  it('carries no directive a meta element cannot hold', () => {
    // `frame-ancestors` is ignored in a meta element, and the browser says so on every load.
    expect(metaPolicy()).not.toContain('frame-ancestors');
  });
});

describe('the headers of the deploy template (sec-key:csp-headers)', () => {
  const conf = read('deploy/nginx.conf');

  it('sends the directive the page cannot carry, and the headers beside it', () => {
    expect(conf).toContain("frame-ancestors 'none';");
    expect(conf).toContain('X-Content-Type-Options "nosniff"');
    expect(conf).toContain('X-Frame-Options "DENY"');
    expect(conf).toContain('Referrer-Policy "no-referrer"');
    expect(conf).toContain('Permissions-Policy');
  });

  it('holds them where every page of the deploy answers', () => {
    // A location with an add_header of its own would drop the headers of the server block,
    // so every one of them - the app, the manual and the German manual - answers without one.
    const block = encryptedBlock();
    const firstLocation = block.search(/\n\s*location\b/);
    const headers = block.match(/^\s*add_header\b.*$/gm) ?? [];
    expect(headers).toHaveLength(6);
    for (const header of headers) {
      expect(block.indexOf(header)).toBeLessThan(firstLocation);
    }
  });
});

describe('the transport of the deploy template (sec-key:deploy-transport)', () => {
  it('serves the pages on the encrypted port only', () => {
    // The bundle travels over the wire, and a bundle that can be replaced in the middle
    // breaks the promise that a workbook never leaves the browser.
    expect(encryptedBlock()).toContain('listen 443 ssl');
    expect(encryptedBlock()).toContain('ssl_protocols TLSv1.2 TLSv1.3;');
    // The root of the site belongs to the block that serves it; without it nginx would
    // answer from the directory of the distribution.
    expect(encryptedBlock()).toContain('root /var/www/opengrid;');
  });

  it('pins the browser to the encrypted port', () => {
    // The header the live target sends, read on 2027-01-02.
    expect(encryptedBlock()).toContain(
      'Strict-Transport-Security "max-age=31536000; includeSubDomains" always;',
    );
  });

  it('sends the plain port to the encrypted one, and serves nothing of its own', () => {
    // The host is pinned: a forged `Host` header must not turn the redirect into an open
    // redirect to a host of the sender's choosing.
    expect(plainBlock()).toContain('return 301 https://opengrid.ralle1976.cloud$request_uri;');
    expect(plainBlock()).not.toContain('root /var/www/opengrid;');
  });

  it('leaves the challenge of the certificate authority on the plain port', () => {
    // A redirect would break the renewal of the certificate, and the certificate would expire.
    expect(plainBlock()).toContain('location ^~ /.well-known/acme-challenge/');
  });

  it('refuses a dotfile of the docroot', () => {
    // `.git`, `.env` and `.github` are not pages of the site, and the answer says nothing
    // about the path. The dot may sit at the start of any segment, so `/assets/.git/config`
    // is refused too.
    expect(encryptedBlock()).toContain('location ~ /\\. {');
    expect(encryptedBlock()).toMatch(/location\s+~\s+\/\\\.\s*\{[^}]*return 404;/);
  });

  it('answers a missing file of the site with 404 and not with the page of the app', () => {
    // The bundle is hashed, so a file that is not there is a broken deploy; an uptime check
    // that sees 200 for it is looking at the wrong thing. The file that names the commit the
    // bundle was built from is read by the app itself, and a page of the app in its place
    // would break the app.
    expect(encryptedBlock()).toContain('location = /build-meta.json {');
    expect(encryptedBlock()).toContain('location ^~ /assets/ {');
    expect(encryptedBlock()).toContain('location ^~ /videos/ {');
    expect(encryptedBlock()).toContain('try_files $uri =404;');
  });
});

describe('the page the dev server serves (sec-key:csp-dev)', () => {
  // The dev server injects a script of its own, which `script-src 'self'` refuses, so the policy
  // line has to be gone from the page it hands out - on a Windows checkout too, where every line
  // ends in \r\n and a hook that only knows \n leaves the policy in place and breaks every load.
  const page = read('index.html').replace(/\r\n/g, '\n');

  /** The page without its policy line, built line by line instead of by a pattern. */
  const withoutPolicy = (eol: string): string =>
    page
      .split('\n')
      .filter((line) => !line.includes('Content-Security-Policy'))
      .join(eol);

  const served = (eol: string): string => dropPolicy(page.replace(/\n/g, eol));

  it('hands out the page without the policy line', () => {
    expect(served('\n')).toBe(withoutPolicy('\n'));
  });

  it('hands out the page without the policy line when the checkout carries CRLF endings', () => {
    const html = served('\r\n');
    expect(html).not.toContain('Content-Security-Policy');
    // Neither a lone carriage return nor the emptied line may stay behind.
    expect(html).not.toMatch(/\r(?!\n)/);
    expect(html).not.toMatch(/\n[ \t]*\r?\n/);
    expect(html).toBe(withoutPolicy('\r\n'));
  });
});
