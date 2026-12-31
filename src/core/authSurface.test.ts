// @vitest-environment node
// The app has no account, and that is a property to keep, not a gap to close: a static page has
// no server to authenticate against, and a login the page drew itself opens with the developer
// tools. This holds the surface such a system would need out of the sources, so that none of it
// is half added one day (sec-key:auth:missing-auth, sec-key:auth:missing-rbac).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string): string => readFileSync(join(process.cwd(), file), 'utf8');

/** Every runtime source under src, by its path from there: the tests are left out. */
function runtimeSources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) return runtimeSources(file);
    return /\.(ts|tsx)$/.test(name) && !/\.(test|d)\.(ts|tsx)$/.test(name) ? [file] : [];
  });
}

const root = join(process.cwd(), 'src');
const sources = runtimeSources(root).map((file) => ({
  file: file.slice(root.length + 1).replace(/\\/g, '/'),
  text: readFileSync(file, 'utf8').replace(/\r\n/g, '\n'),
}));

describe('the app has no authentication surface (sec-key:auth:missing-auth)', () => {
  it('holds no primitive that opens a connection or keeps an identity', () => {
    // AT-14 names fetch, XMLHttpRequest and WebSocket; these are the ones it leaves out.
    const primitives = [
      /\bEventSource\b/,
      /\bsendBeacon\s*\(/,
      /\bdocument\.cookie\b/,
      /\bcookieStore\b/,
      /\bnavigator\.credentials\b/,
      /\bcrypto\.subtle\.(?:deriveKey|importKey|encrypt)\b/,
    ];
    for (const { file, text } of sources) {
      for (const primitive of primitives) {
        expect(primitive.test(text), `${primitive} in ${file}`).toBe(false);
      }
    }
  });

  it('stores, asks for and sends no credential, token or login', () => {
    // The keys the browser keeps, the fields a form asks for, the headers a request would carry:
    // none of them speaks of a secret. The import refuses a file that is password-protected and
    // says so in its message; a word in a sentence is not a credential.
    const credential =
      /(?:password|passwd|secret|token|jwt|api[_-]?key|authorization|bearer|credential|session[_-]?id|login|logout|sign[_-]?in|sign[_-]?out)/i;
    const stored = /(?:localStorage|sessionStorage)\.(?:setItem|getItem)\s*\(\s*(['"`])([^'"`]*)\1/g;
    const keys = /\bconst\s+\w*(?:KEY|STORAGE_KEY)\w*\s*=\s*(['"`])([^'"`]*)\1/g;
    const asked = /\btype\s*=\s*(['"`])(password|token|secret)\1/g;
    const sent = /\b(?:Authorization|Proxy-Authorization)\b|\bBearer\s+/;
    for (const { file, text } of sources) {
      expect(sent.test(text), `an authorization header in ${file}`).toBe(false);
      for (const pattern of [stored, keys, asked]) {
        for (const match of text.matchAll(pattern)) {
          expect(credential.test(match[2]), `the name ${match[2]} in ${file}`).toBe(false);
        }
      }
    }
  });

  it('lets the page and the deploy talk to no host but themselves', () => {
    const hosts = (policy: string): string[] =>
      (policy.match(/connect-src ([^;]*);/)?.[1] ?? '').split(/\s+/).filter(Boolean);
    // The page may read a blob or data: URL of its own; the deploy hands out files and nothing else.
    expect(hosts(read('index.html')).every((host) => ["'self'", 'blob:', 'data:'].includes(host))).toBe(true);
    expect(hosts(read('deploy/nginx.conf'))).toEqual(["'self'"]);
  });
});
