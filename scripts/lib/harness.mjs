/**
 * scripts/lib/harness.mjs — what the browser gates (visual proof, buyer veto) share:
 * a Vite server with usable diagnostics, a Chromium launch, and layout measurements.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

// A cold dependency cache (fresh `npm ci`) makes Vite optimise before the first page renders.
export const FIRST_LOAD_TIMEOUT = 120_000;
// Where the gates put what a user would download; Git ignores it.
export const ARTIFACTS_DIR = path.join(process.cwd(), 'artifacts');
const SERVER_START_TIMEOUT = 60_000;
const CHROME_BARS = ['.og-topbar', '.og-toolbar', '.og-formula-bar', '.og-statusbar'];

export function check(condition, message) {
  if (!condition) throw new Error(message);
}

export function findFallbackChromium() {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) return undefined;
  const cacheDir = path.join(localAppData, 'ms-playwright');
  if (!fs.existsSync(cacheDir)) return undefined;
  const dirs = fs.readdirSync(cacheDir).filter((d) => d.startsWith('chromium-')).sort().reverse();
  for (const dir of dirs) {
    const candidate = path.join(cacheDir, dir, 'chrome-win64', 'chrome.exe');
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

// The gates run unattended on desktops that may be in use: Chromium never gets a
// sound device, so no page that reaches for audio is heard by anyone.
const CHROMIUM_ARGS = ['--mute-audio'];

export async function launchChromium() {
  try {
    return await chromium.launch({ headless: true, args: CHROMIUM_ARGS });
  } catch {
    const executablePath = findFallbackChromium();
    if (!executablePath) throw new Error('Could not launch Playwright Chromium');
    return chromium.launch({ headless: true, executablePath, args: CHROMIUM_ARGS });
  }
}

async function isServing(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

/**
 * Runs Vite on 127.0.0.1 for `mode` ('dev' serves the sources, 'preview' the built `dist/`).
 * Refuses a port that another process already serves, and keeps the server's last output
 * so a failed start says why instead of hanging on an unread pipe.
 */
export async function startServer(mode, port) {
  const baseUrl = `http://127.0.0.1:${port}`;
  if (await isServing(baseUrl)) {
    throw new Error(`Port ${port} already answers at ${baseUrl}; stop that process first.`);
  }
  const viteArgs =
    mode === 'preview'
      ? ['preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort']
      : ['--host', '127.0.0.1', '--port', String(port), '--strictPort'];
  const server = spawn(process.execPath, [path.join('node_modules', 'vite', 'bin', 'vite.js'), ...viteArgs], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let lastOutput = '';
  const collect = (chunk) => {
    lastOutput = (lastOutput + String(chunk)).slice(-4000);
  };
  server.stdout.on('data', collect);
  server.stderr.on('data', collect);
  let exited = null;
  server.on('error', (error) => {
    exited = `spawn error: ${error.message}`;
  });
  server.on('exit', (code, signal) => {
    exited = `exited with code ${code}, signal ${signal}`;
  });

  const deadline = Date.now() + SERVER_START_TIMEOUT;
  while (!(await isServing(baseUrl))) {
    if (exited) throw new Error(`Vite (${mode}) ${exited} before it served ${baseUrl}:\n${lastOutput}`);
    if (Date.now() > deadline) {
      server.kill('SIGKILL');
      throw new Error(`Timed out waiting for Vite (${mode}) at ${baseUrl}:\n${lastOutput}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return {
    baseUrl,
    lastOutput: () => lastOutput,
    stop: () => server.kill('SIGKILL'),
  };
}

/** Opens the app and waits for the grid; a reload caused by a cold dependency cache is not a failure. */
export async function openApp(page, baseUrl) {
  // Gate contexts never see the first-visit tour: it would intercept veto clicks
  // and photobomb screenshots. The init script runs before the app reads the key,
  // so the tour counts the visit as done. A scenario that wants the tour open
  // (visual proof's tour shot) builds its own page instead of calling openApp.
  await page.addInitScript(() => {
    window.localStorage.setItem('opengrid:tourSeen', '1');
  });
  page.setDefaultTimeout(15000);
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: FIRST_LOAD_TIMEOUT }).catch((error) => {
    if (!/ERR_ABORTED/.test(error.message)) throw error;
  });
  await page.waitForSelector('[role="grid"]', { timeout: FIRST_LOAD_TIMEOUT });
}

/** Opens the app and loads the classic Sample Ledger for ledger-based proof and veto checks. */
export async function openSampleApp(page, baseUrl) {
  await openApp(page, baseUrl);
  await page.locator('button[aria-label="Open command palette"]').click();
  const search = page.locator('input[aria-label="Search commands"]');
  await search.waitFor({ state: 'visible' });
  await search.fill('Reset to Sample Ledger');
  await page.keyboard.press('Enter');
  await search.waitFor({ state: 'detached' });
  await page.waitForSelector('text=$17,150.00', { timeout: FIRST_LOAD_TIMEOUT });
}

/** Console errors, uncaught exceptions, and a renderer that crashes or goes away while the gate still uses it. */
export function collectPageErrors(page) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('crash', () => errors.push('page crashed'));
  page.on('close', () => errors.push('page closed'));
  return errors;
}

/** What a buyer would call a broken layout: the page scrolls sideways, a chrome bar is wider than its box, an overlay leaves the viewport. */
export async function layoutOffenders(page, overlaySelector = null) {
  return page.evaluate(
    ({ bars, overlay }) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const offenders = [];
      if (document.documentElement.scrollWidth > vw) offenders.push('page scrolls horizontally');
      for (const bar of bars) {
        const el = document.querySelector(bar);
        if (el && el.scrollWidth > el.clientWidth + 1) offenders.push(`${bar} is wider than the viewport`);
      }
      const floating = overlay && document.querySelector(overlay);
      if (floating) {
        const r = floating.getBoundingClientRect();
        if (r.left < -0.5 || r.top < -0.5 || r.right > vw + 0.5 || r.bottom > vh + 0.5) {
          offenders.push(`${overlay} leaves the viewport`);
        }
      }
      const actions = document.querySelector('.og-topbar-actions');
      if (actions) {
        const a = actions.getBoundingClientRect();
        if (a.right > vw + 0.5) offenders.push('.og-topbar-actions leaves the viewport');
        // A squeezed brand or document title must never sit underneath the action buttons.
        for (const el of document.querySelectorAll('.og-topbar-left *')) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.right > a.left + 0.5) {
            offenders.push(`${el.tagName.toLowerCase()} runs under the top bar buttons`);
            break;
          }
        }
        // A button half cut by the screen edge reads as a broken bar; every control of
        // the top bar has to sit whole inside the screen, at every width.
        for (const el of document.querySelectorAll('.og-topbar-actions .og-btn')) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.right > vw + 0.5) {
            offenders.push('a top bar button is cut by the screen edge');
            break;
          }
        }
        // The top bar is one row. Buttons that wrap onto a second row would push
        // the toolbar and the sheet down, so the band the buttons occupy may be
        // no taller than the tallest of them.
        const boxes = [...document.querySelectorAll('.og-topbar-actions .og-btn')]
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width > 0 && r.height > 0);
        if (boxes.length > 1) {
          const top = Math.min(...boxes.map((r) => r.top));
          const bottom = Math.max(...boxes.map((r) => r.bottom));
          const tallest = Math.max(...boxes.map((r) => r.height));
          if (bottom - top > tallest + 1) offenders.push('the top bar buttons take two rows');
        }
      }
      return offenders;
    },
    { bars: CHROME_BARS, overlay: overlaySelector }
  );
}

/** How many pixels the child sticks out below its container's box; 0 when the container shows all of it. */
export async function hiddenBelow(page, containerSelector, childSelector) {
  return page.evaluate(
    ({ container, child }) => {
      const c = document.querySelector(container)?.getBoundingClientRect();
      const l = document.querySelector(child)?.getBoundingClientRect();
      if (!c || !l) return 0;
      return Math.max(0, Math.ceil(l.bottom - c.bottom));
    },
    { container: containerSelector, child: childSelector }
  );
}

/** True when the child stands whole inside the box of its container, on the upper as on the lower edge. */
export async function standsInside(page, containerSelector, childSelector) {
  return page.evaluate(
    ({ container, child }) => {
      const c = document.querySelector(container)?.getBoundingClientRect();
      const l = document.querySelector(child)?.getBoundingClientRect();
      if (!c || !l || l.width === 0 || l.height === 0) return false;
      return l.top >= c.top - 0.5 && l.bottom <= c.bottom + 0.5;
    },
    { container: containerSelector, child: childSelector }
  );
}

/** True when the active cell lies fully inside the grid viewport, clear of the sticky header and gutter. */
export async function activeCellVisible(page) {
  return page.evaluate(() => {
    const viewport = document.querySelector('.og-grid-viewport');
    const active = viewport?.querySelector('.og-cell.is-active');
    if (!viewport || !active) return false;
    const v = viewport.getBoundingClientRect();
    const a = active.getBoundingClientRect();
    const header = viewport.querySelector('thead').getBoundingClientRect().height;
    const gutter = viewport.querySelector('.og-corner-header').getBoundingClientRect().width;
    return (
      a.left >= v.left + gutter - 0.5 &&
      a.right <= v.left + viewport.clientWidth + 0.5 &&
      a.top >= v.top + header - 0.5 &&
      a.bottom <= v.top + viewport.clientHeight + 0.5
    );
  });
}

/** Share of the target's box that lies under the overlay; 0 when they do not touch. */
export async function coveredFraction(page, overlaySelector, targetSelector) {
  return page.evaluate(
    ({ overlay, target }) => {
      const a = document.querySelector(overlay)?.getBoundingClientRect();
      const b = document.querySelector(target)?.getBoundingClientRect();
      if (!a || !b || b.width === 0 || b.height === 0) return 0;
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      return x > 0 && y > 0 ? (x * y) / (b.width * b.height) : 0;
    },
    { overlay: overlaySelector, target: targetSelector }
  );
}

/** Texts of the matched elements that their own box cuts off. */
export async function clippedTexts(page, selector) {
  return page.evaluate(
    (sel) =>
      [...document.querySelectorAll(sel)]
        .filter((el) => el.scrollWidth > el.clientWidth)
        .map((el) => el.textContent),
    selector
  );
}
