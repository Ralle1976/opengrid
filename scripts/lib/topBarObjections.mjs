/**
 * scripts/lib/topBarObjections.mjs — what a buyer fears of the bar that holds the commands: that
 * the language control is cut off at the edge of a phone, that the bar grows a second row on a
 * narrow window, or that a command is gone on a small screen. Each objection is refuted against
 * the built app.
 */
import { check, clippedTexts, collectPageErrors, layoutOffenders, openApp } from './harness.mjs';
import { chooseLanguage } from './topBar.mjs';

const ACTIONS = '.og-topbar-actions';
const LANGUAGE_BUTTON = '[data-menu="language"]';
const FIRST_ROW = '[role="grid"] tbody tr[aria-rowindex="1"] [role="gridcell"]';

// The widths where the bar changes its shape: the last one-row phones, the step from the narrow
// bar to the wide one, and the widths from which the labels come back in English and in German.
const WIDTHS = [320, 360, 390, 640, 767, 768, 820, 1279, 1280, 1439, 1440];
// The phones, the step from the narrow bar to the wide one, and the desktop with its labels.
const WIDTHS_WITH_LISTS = [320, 390, 767, 768, 820, 1440];

// What the bar holds below 768px and from there, read by the hook of each command: the lists it
// opens, the commands that are a button of their own, and the two privacy controls, which never
// leave the bar.
const NARROW = { menus: ['export', 'more', 'language'], own: [], privacy: 2, buttons: 8 };
const WIDE = { menus: ['print', 'language'], own: ['csv', 'examples', 'ods', 'xlsx'], privacy: 2, buttons: 11 };

const NAME = { en: 'Language: English', de: 'Sprache: Deutsch' };

const currentLanguage = (page) => page.evaluate(() => document.documentElement.lang);

/** The commands the bar holds; a hook needs no translation. */
const reach = (page) =>
  page.evaluate((actions) => {
    const bar = document.querySelector(actions);
    const own = [...bar.querySelectorAll('[data-examples], [data-export]')];
    return {
      menus: [...bar.querySelectorAll('[data-menu]')].map((button) => button.dataset.menu),
      own: own.map((hook) => (hook.hasAttribute('data-examples') ? 'examples' : hook.dataset.export)).sort(),
      privacy: bar.querySelectorAll('[data-privacy-keep], [data-privacy-delete-all]').length,
      buttons: bar.querySelectorAll('button').length,
    };
  }, ACTIONS);

/**
 * Opens every list the bar holds at one width: it hangs whole inside the window, and every entry
 * of it is readable in full. The language list ticks the language the interface is in.
 */
async function listsHangWhole(page, width, stage) {
  const language = await currentLanguage(page);
  const menus = await page
    .locator(`${ACTIONS} [data-menu]`)
    .evaluateAll((buttons) => buttons.map((button) => button.dataset.menu));
  for (const menu of menus) {
    await page.locator(`[data-menu="${menu}"]`).click();
    await page.locator('[role="menu"]').waitFor({ state: 'visible' });
    const offenders = await layoutOffenders(page, '[role="menu"]');
    check(offenders.length === 0, `${stage} at ${width}px, the list "${menu}" open: ${offenders.join('; ')}`);
    const cut = await clippedTexts(page, '.og-menu-item');
    check(cut.length === 0, `${stage} at ${width}px, the list "${menu}" cuts off an entry: ${cut.join(', ')}`);
    if (menu === 'language') {
      const ticked = await page
        .locator('[role="menu"] [aria-checked="true"]')
        .evaluateAll((items) => items.map((item) => item.dataset.locale));
      check(
        ticked.length === 1 && ticked[0] === language,
        `${stage} at ${width}px the language list ticks ${JSON.stringify(ticked)}, not "${language}"`
      );
    }
    // Close the menu by clicking the button again (Escape might not work if focus is lost)
    await page.locator(`[data-menu="${menu}"]`).click();
    await page.locator('[role="menu"]').waitFor({ state: 'detached' });
  }
  return menus.length;
}

/** The bar of one language at every width: one row, every command there, and every list whole. */
async function barAtEveryWidth(page, stage) {
  let lists = 0;
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(120);
    const offenders = await layoutOffenders(page);
    check(offenders.length === 0, `${stage} at ${width}px: ${offenders.join('; ')}`);
    const held = await reach(page);
    check(
      JSON.stringify(held) === JSON.stringify(width < 768 ? NARROW : WIDE),
      `${stage} at ${width}px the bar holds ${JSON.stringify(held)}`
    );
    if (WIDTHS_WITH_LISTS.includes(width)) lists += await listsHangWhole(page, width, stage);
    // From the widest width of a language its labels are back, and each one is readable in full.
    if (width === WIDTHS.at(-1)) {
      const cut = await clippedTexts(page, `${ACTIONS} .og-btn span`);
      check(cut.length === 0, `${stage} at ${width}px a label of the bar is cut off: ${cut.join(', ')}`);
    }
  }
  return lists;
}

/** The language changes from its list on a phone and on a desktop, and the choice outlives the visit. */
async function languageChanges(page, own, other, stage) {
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const code of [other, own]) {
      await chooseLanguage(page, code);
      await page.waitForSelector(`html[lang="${code}"]`);
      check(
        (await page.evaluate(() => window.localStorage.getItem('opengrid:locale'))) === code,
        `${stage} at ${width}px: choosing "${code}" does not reach localStorage`
      );
      const name = await page.locator(LANGUAGE_BUTTON).getAttribute('aria-label');
      check(name === NAME[code], `${stage} at ${width}px the language button is named "${name}"`);
      // The labels of the other language are wider: the bar and its lists have to hold there too.
      const offenders = await layoutOffenders(page);
      check(offenders.length === 0, `${stage} in "${code}" at ${width}px: ${offenders.join('; ')}`);
      await listsHangWhole(page, width, `${stage} in "${code}"`);
    }
  }
  await page.reload();
  await page.waitForSelector(`html[lang="${own}"]`);
  await page.waitForSelector(FIRST_ROW);
}

/** BV-33: the bar is one row at every width and the language is never out of reach. */
async function oneRowAndTheLanguage(_page, _input, browser, baseUrl, errors) {
  const languages = [
    ['en-US', 'en', 'de'],
    ['de-DE', 'de', 'en'],
  ];
  let lists = 0;
  for (const [system, own, other] of languages) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: system });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);
    const stage = `A ${system} system`;
    try {
      await openApp(page, baseUrl);
      // A German system starts in German without a click; an English one waits for the ledger.
      await page.waitForSelector(`html[lang="${own}"]`);
      if (own === 'en') await page.waitForSelector('[data-testid="empty-starter-hint"]');
      await page.waitForSelector(FIRST_ROW);
      lists += await barAtEveryWidth(page, stage);
      await languageChanges(page, own, other, stage);
    } finally {
      errors.push(...pageErrors);
      await context.close();
    }
  }
  const widths = WIDTHS.join(', ').replace(/, ([^,]*)$/, ' and $1');
  return `one row and every command there at ${widths}px in English and in German; ${lists} lists of the language, the exports, the sample ledger and the printer opened whole inside the window on a 320px phone, a 390px phone, at the step from the narrow bar to the wide one and on a desktop; the language changes from its list on a phone and on a desktop, the list ticks it, it is written to localStorage and it is still set after a reload; a German system starts in German`;
}

export const TOP_BAR_OBJECTIONS = [
  {
    id: 'BV-33',
    objection: 'The language control is cut off at the edge of a phone, or the bar grows a second row',
    run: oneRowAndTheLanguage,
    ownContexts: true,
  },
];
