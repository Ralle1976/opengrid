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
  // A Windows checkout ends every line with a carriage return; the lines are read without it.
  const conf = read('deploy/nginx.conf').replace(/\r\n/g, '\n');

  it('sends the directive the page cannot carry, and the headers beside it', () => {
    expect(conf).toContain("frame-ancestors 'none';");
    expect(conf).toContain('X-Content-Type-Options "nosniff"');
    expect(conf).toContain('X-Frame-Options "DENY"');
    expect(conf).toContain('Referrer-Policy "no-referrer"');
    expect(conf).toContain('Permissions-Policy');
  });

  it('throttles one address, and answers a flood with 429', () => {
    // The app is a static page, so the web server is the only place a request limit belongs. The
    // zone is counted per address in a table the server keeps; a burst lets a page load with its
    // chunks and videos through, and what comes faster than that is refused with the status named.
    const zone = conf.match(/^limit_req_zone \$binary_remote_addr zone=([\w-]+):\d+[mk] rate=\d+r\/s;$/m)?.[1];
    expect(zone).toBeTruthy();
    // The location names the zone the server block's file defines; a name it does not define would not start.
    expect(conf).toMatch(new RegExp(`^\\s*limit_req zone=${zone} burst=\\d+ nodelay;$`, 'm'));
    expect(conf).toContain('limit_req_status 429;');
  });

  it('holds them where every page of the deploy answers', () => {
    // A location with an add_header of its own would drop the headers of the server block,
    // so every one of them - the app, the manual and the German manual - answers without one.
    const firstLocation = conf.search(/\n\s*location\b/);
    const headers = conf.match(/^\s*add_header\b.*$/gm) ?? [];
    expect(headers).toHaveLength(5);
    for (const header of headers) {
      expect(conf.indexOf(header)).toBeLessThan(firstLocation);
    }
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
