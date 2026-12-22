/**
 * scripts/lib/helpCenterProof.mjs — the proof of the help: the help center in the app, the
 * manual beside it, and what a user can reach and read in both.
 *
 * The proof asks three questions of the help: can a finger find every control, can a user
 * read every word, and does the address lead to the page it names.
 */

import { check, collectPageErrors, openApp } from './harness.mjs';

/** The room a finger needs: the smallest target a touch may have. */
const TOUCH = 44;
/** The contrast a text needs against its ground. */
const TEXT_CONTRAST = 4.5;
/** The contrast an edge needs against its ground: 1.4.11 of the WCAG. */
const EDGE_CONTRAST = 3;

/**
 * The measure of a colour against the ground it stands on, read in the browser: the text of
 * an element against the first ground behind it that is not transparent.
 */
function measure({ selector, kind }) {
  const parse = (value) => {
    const parts = (value.match(/[\d.]+/g) || []).map(Number);
    return parts.length >= 3 ? parts : null;
  };
  const over = (top, bottom) => {
    const alpha = top[3] === undefined ? 1 : top[3];
    return [0, 1, 2].map((i) => top[i] * alpha + bottom[i] * (1 - alpha));
  };
  // The ground behind an element: the grounds in front of it, the first opaque one last.
  const groundOf = (node) => {
    const chain = [];
    let current = node;
    while (current) {
      const colour = parse(getComputedStyle(current).backgroundColor);
      if (colour) {
        const alpha = colour[3] === undefined ? 1 : colour[3];
        if (alpha > 0) {
          chain.push(colour);
          if (alpha === 1) break;
        }
      }
      current = current.parentElement;
    }
    let ground = [255, 255, 255, 1];
    for (let index = chain.length - 1; index >= 0; index -= 1) ground = over(chain[index], ground);
    return ground;
  };
  const luminance = ([r, g, b]) => {
    const f = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
  };
  const node = document.querySelector(selector);
  if (!node) return null;
  const style = getComputedStyle(node);
  // A text is read against the ground behind it; an edge is seen against the same ground.
  const painted = kind === 'edge' ? style.borderTopColor : style.color;
  const colour = parse(painted);
  if (!colour) return null;
  const ground = groundOf(node.parentElement || node);
  return {
    ratio: Math.round(ratio(over(colour, ground), ground) * 100) / 100,
    colour: painted,
    ground: getComputedStyle(node.parentElement || node).backgroundColor,
  };
}

/**
 * Every control under a root that a finger has to find, and the room it takes. What a closed
 * block hides is not on screen, and a control that waits off screen for a keyboard is no
 * target of a finger. The links that lie in a sentence keep the line of their sentence
 * (2.5.8 of the WCAG).
 */
function touchMeasure({ root, inSentence = '' }) {
  // Every selector of the list carries the scope: a list of selectors is read as one, so only
  // the first of them would be bound to the root.
  const wanted = ['button', 'a[href]', 'input', 'select', 'textarea', 'summary', '[role="tab"]'];
  const width = document.documentElement.clientWidth;
  const out = [];
  for (const el of document.querySelectorAll(wanted.map((one) => `${root} ${one}`).join(', '))) {
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    if (!el.checkVisibility({ contentVisibilityHidden: true, visibilityProperty: true })) continue;
    if (box.right <= 0 || box.left >= width) continue;
    if (inSentence && el.matches(inSentence)) continue;
    out.push({
      name: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 48),
      width: Math.round(box.width),
      height: Math.round(box.height),
    });
  }
  return out;
}

/** Asks of a page that no control a finger has to find is smaller than the room it needs. */
async function checkTouch(page, scope, where) {
  const controls = await page.evaluate(touchMeasure, scope);
  const small = controls.filter((control) => control.width < TOUCH || control.height < TOUCH);
  check(
    small.length === 0,
    `Controls that are smaller than ${TOUCH}px (${where}):\n` +
      small.map((control) => `${control.name} — ${control.width}x${control.height}`).join('\n')
  );
}

/** The pages of the help, and the part that serves each. */
const TABS = [
  ['shortcuts', '.og-help-modal .og-popover-list'],
  ['formulas', '.og-help-modal .og-help-recipe-list'],
  ['videos', '.og-help-modal .og-help-video-list'],
  ['glossary', '.og-help-modal .og-help-glossary'],
];



/** The texts of the help that a user has to read, and the edges around them. */
const READINGS = [
  ['.og-help-tab', TEXT_CONTRAST],
  ['.og-help-search input', TEXT_CONTRAST],
  ['.og-help-result-kind', TEXT_CONTRAST],
  ['.og-help-result-title', TEXT_CONTRAST],
  ['.og-help-formula-code', TEXT_CONTRAST],
  ['.og-help-feature-title', TEXT_CONTRAST],
  ['.og-help-feature-body', TEXT_CONTRAST],
  ['.og-help-feature-links a', TEXT_CONTRAST],
  ['.og-help-video-title', TEXT_CONTRAST],
  ['.og-help-video-summary', TEXT_CONTRAST],
  ['.og-help-term dt', TEXT_CONTRAST],
  ['.og-help-term dd', TEXT_CONTRAST],
  ['.og-help-faq summary', TEXT_CONTRAST],
  ['.og-help-faq p', TEXT_CONTRAST],
  ['.og-help-link', TEXT_CONTRAST],
  ['.og-help-search', EDGE_CONTRAST],
  ['.og-help-tab.is-active', EDGE_CONTRAST],
  ['.og-help-video', EDGE_CONTRAST],
];

/** The readings that ask for the colour of an edge, not of a text. */
const EDGES = new Set(['.og-help-search', '.og-help-tab.is-active', '.og-help-video']);

/** Opens the help in the app and reads what it holds. */
async function helpCenter(browser, baseUrl, shoot, errors, stage, viewport) {
  const context = await browser.newContext({ viewport, locale: 'de-DE' });
  const page = await context.newPage();
  const pageErrors = collectPageErrors(page);
  await openApp(page, baseUrl);

  // The door of the top bar.
  await page.locator('button[title="Hilfe, Formeln & Wiki"]').first().click();
  await page.locator('.og-help-modal').waitFor();
  check(pageErrors.length === 0, `Browser errors (${stage}):\n${pageErrors.join('\n')}`);

  for (const [tab, marker] of TABS) {
    await page.locator(`#og-help-tab-${tab}`).click();
    await page.locator(marker).first().waitFor();
  }
  await page.locator('#og-help-tab-shortcuts').click();
  await page.waitForTimeout(200);

  // Every control a finger has to find.
  await checkTouch(page, { root: '.og-help-modal' }, `help ${stage}`);

  // On short landscape screens, the body must still carry at least 180px of scrollable reading room.
  if (viewport.height <= 480) {
    const bodyHeight = await page.evaluate(
      () => document.querySelector('.og-help-modal .og-modal-body')?.clientHeight ?? 0
    );
    check(bodyHeight >= 180, `Help body height on ${stage} is ${bodyHeight}px (< 180px)`);
  }

  // The strip of the pages cuts what lies beyond its scroll box: inside it, every page keeps
  // the whole room a finger needs.
  const cut = await page.evaluate((least) => {
    const strip = document.querySelector('.og-help-tabs');
    const top = strip.getBoundingClientRect().top + strip.clientTop;
    const bottom = top + strip.clientHeight;
    return [...strip.querySelectorAll('.og-help-tab')]
      .filter((tab) => {
        const box = tab.getBoundingClientRect();
        return Math.min(bottom, box.bottom) - Math.max(top, box.top) < least - 0.5;
      })
      .map((tab) => tab.textContent.trim());
  }, TOUCH);
  check(cut.length === 0, `Pages of the help that their strip cuts (${stage}):\n${cut.join(', ')}`);

  // Every word a user has to read.
  for (const [selector, least] of READINGS) {
    const measured = await page.evaluate(measure, { selector, kind: EDGES.has(selector) ? 'edge' : 'text' });
    if (!measured) continue;
    check(
      measured.ratio >= least,
      `"${selector}" reads at ${measured.ratio}:1 (${measured.colour} on ${measured.ground}), less than ${least}:1 (${stage})`
    );
  }

  await shoot(page, `help-${stage}-shortcuts`, '.og-help-modal');
  await page.locator('#og-help-tab-videos').click();
  await page.locator('.og-help-video-list').waitFor();
  await page.waitForTimeout(200);
  await shoot(page, `help-${stage}-videos`, '.og-help-modal');
  await context.close();
}

/** The address of the app leads to the page it names. */
async function deepLinks(browser, baseUrl, errors) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'de-DE' });
  for (const [tab, marker] of TABS) {
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);
    await page.goto(`${baseUrl}/?help=1#${tab}`, { waitUntil: 'domcontentloaded' });
    await page.locator('.og-help-modal').waitFor();
    const selected = await page.locator(`#og-help-tab-${tab}`).getAttribute('aria-selected');
    check(selected === 'true', `The address ?help=1#${tab} does not open the page "${tab}"`);
    await page.locator(marker).first().waitFor();
    check(pageErrors.length === 0, `Browser errors (deep link ${tab}):\n${pageErrors.join('\n')}`);
    await page.close();
  }
  await context.close();
}

/** The walkthroughs carry their words as captions. */
async function captions(browser, baseUrl, errors) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'de-DE' });
  const page = await context.newPage();
  const pageErrors = collectPageErrors(page);
  await openApp(page, baseUrl);
  await page.locator('button[title="Hilfe, Formeln & Wiki"]').first().click();
  await page.locator('#og-help-tab-videos').click();
  await page.locator('.og-help-video-row').first().click();
  await page.locator('video.og-help-player').waitFor();
  const tracks = await page.locator('video.og-help-player track').evaluateAll((nodes) =>
    nodes.map((node) => ({ kind: node.getAttribute('kind'), src: node.getAttribute('src') }))
  );
  check(
    tracks.some((track) => track.kind === 'captions' && track.src.endsWith('.vtt')),
    `The player of a walkthrough carries no captions: ${JSON.stringify(tracks)}`
  );
  check(pageErrors.length === 0, `Browser errors (captions):\n${pageErrors.join('\n')}`);
  await context.close();
}

/** The manual beside the app: a static page that loads nothing from elsewhere. */
async function manual(browser, baseUrl, shoot, errors, stage, viewport) {
  const context = await browser.newContext({ viewport, locale: 'de-DE' });
  const page = await context.newPage();
  const pageErrors = collectPageErrors(page);
  const foreign = [];
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(baseUrl) && !url.startsWith('data:') && !url.startsWith('blob:')) foreign.push(url);
  });
  await page.goto(`${baseUrl}/hilfe.html`, { waitUntil: 'load' });
  check(await page.locator('h1').isVisible(), 'The manual has no headline');
  check((await page.locator('.video').count()) > 0, 'The manual shows no walkthrough');
  check(
    (await page.locator('video track[kind="captions"]').count()) > 0,
    'The manual carries no captions for its walkthroughs'
  );
  check(foreign.length === 0, `The manual loads from elsewhere: ${foreign.join(', ')}`);
  check(pageErrors.length === 0, `Browser errors (manual ${stage}):\n${pageErrors.join('\n')}`);
  await shoot(page, `manual-${stage}`);
  // Every link a finger has to find, also in the blocks that lie closed until a reader opens them.
  await page.evaluate(() => document.querySelectorAll('details').forEach((block) => { block.open = true; }));
  await checkTouch(page, { root: 'body', inSentence: '.foot p a' }, `manual ${stage}`);
  await context.close();
}

/** The proof of the help, on a desk, on a phone, and in landscape. */
export async function helpCenterProof(browser, server, shoot, errors) {
  const baseUrl = server.baseUrl;
  await helpCenter(browser, baseUrl, shoot, errors, 'desktop', { width: 1440, height: 900 });
  await helpCenter(browser, baseUrl, shoot, errors, 'mobile', { width: 390, height: 844 });
  await helpCenter(browser, baseUrl, shoot, errors, 'landscape', { width: 844, height: 390 });
  await deepLinks(browser, baseUrl, errors);
  await captions(browser, baseUrl, errors);
  await manual(browser, baseUrl, shoot, errors, 'desktop', { width: 1440, height: 900 });
  await manual(browser, baseUrl, shoot, errors, 'mobile', { width: 390, height: 844 });
}
