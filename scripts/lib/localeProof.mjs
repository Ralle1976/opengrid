/**
 * scripts/lib/localeProof.mjs — the German interface of the visual proof: the switch to German
 * from the list of the top bar on a desktop and on a phone, the bar at every width of its longer
 * German labels, the German spelling of a function in the suggestions, the list of a column whose
 * sort commands keep one line, the switch back to English, and a German browser that starts in
 * German without a click.
 */
import { check, collectPageErrors, layoutOffenders, openApp } from './harness.mjs';
import { cell } from './grid.mjs';
import { chooseLanguage, loadSample } from './topBar.mjs';

const LANGUAGE_BUTTON = '[data-menu="language"]';

/** A page in a fresh profile; `log` is the browser log of the whole proof, which this page joins once it is read. */
async function openProfile(browser, baseUrl, viewport, locale, log, stage) {
  const context = await browser.newContext({ viewport, locale });
  const page = await context.newPage();
  // Read before the context closes: closing the page would itself count as an error.
  const pageErrors = collectPageErrors(page);
  await openApp(page, baseUrl);
  return {
    page,
    close: async () => {
      log.push(...pageErrors);
      check(pageErrors.length === 0, `Browser errors (${stage}):\n${pageErrors.join('\n')}`);
      await context.close();
    },
  };
}

/** The language a page settled in: the document says it, and the choice is what the next visit reads. */
async function languageSettled(page, code, stage) {
  // documentElement.lang flips with the locale (the i18n provider sets it); a text probe
  // would depend on which element carries the label.
  await page.waitForSelector(`html[lang="${code}"]`);
  check(
    (await page.evaluate(() => window.localStorage.getItem('opengrid:locale'))) === code,
    `${stage} did not persist the choice in localStorage`
  );
}

/** German on a desktop: chosen from the list, holding at every width, and left the same way. */
async function germanDesktop(browser, baseUrl, shoot, shootList, log) {
  const { page, close } = await openProfile(
    browser,
    baseUrl,
    { width: 1440, height: 900 },
    'en-US',
    log,
    'de'
  );

  await loadSample(page);
  await chooseLanguage(page, 'de');
  await languageSettled(page, 'de', 'Switching to German');
  check(
    (await page.locator(LANGUAGE_BUTTON).getAttribute('aria-label')) === 'Sprache: Deutsch',
    'The language button does not name the German interface in German'
  );
  await shoot(page, 'de-desktop');
  await shootList(page, 'language', 'de-locale-dropdown');

  // The German labels are longer than the English ones: the bar has to hold at every
  // width of its own, on both sides of the width from which its labels come back.
  for (const width of [320, 340, 360, 390, 640, 767, 768, 839, 840, 1279, 1280, 1366, 1439, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(120);
    const offenders = await layoutOffenders(page);
    check(offenders.length === 0, `Broken German layout at ${width}px: ${offenders.join('; ')}`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  // A German prefix suggests the German spelling, as a German user expects.
  await page.locator('input.og-formula-input').fill('=summe');
  await page.waitForSelector('.og-formula-suggest');
  await page.waitForSelector('.og-formula-suggest >> text=SUMME');
  await shoot(page, 'de-autocomplete');

  // Tab accepts the suggestion and opens the argument list; Escape leaves the cell as it was.
  await page.locator('input.og-formula-input').press('Tab');
  check(
    (await page.locator('input.og-formula-input').inputValue()).startsWith('=SUMME('),
    'Tab did not accept the SUMME suggestion'
  );
  await page.locator('input.og-formula-input').press('Escape');

  // The German words of the sort commands fit the list of a column on one line each, so that
  // the boxes of the values under them keep their room.
  await cell(page, 2, 0).click();
  await page.keyboard.press('Control+Shift+L');
  await page.locator('.og-filter-button').nth(5).click();
  await page.locator('.og-filter-menu').waitFor({ state: 'visible' });
  const wrapped = await page.evaluate(() =>
    [...document.querySelectorAll('.og-filter-sort button')].filter((button) => button.getBoundingClientRect().height > 30)
  );
  check(wrapped.length === 0, `The German sort commands wrap in the list of a column: ${wrapped.length} of 2`);
  await shoot(page, 'de-filter-menu', '.og-filter-menu');
  await page.keyboard.press('Escape');

  await chooseLanguage(page, 'en');
  await languageSettled(page, 'en', 'Switching back to English');
  await close();
}

/** German on a phone: the same list, the same suggestion, in the width of the phone. */
async function germanPhone(browser, baseUrl, shoot, shootList, log) {
  const { page, close } = await openProfile(
    browser,
    baseUrl,
    { width: 390, height: 844 },
    'en-US',
    log,
    'de-mobile'
  );
  await chooseLanguage(page, 'de');
  await page.waitForSelector('html[lang="de"]');
  await shoot(page, 'de-mobile');
  await shootList(page, 'language', 'de-mobile-locale-dropdown');
  await page.locator('input.og-formula-input').fill('=summe');
  await page.waitForSelector('.og-formula-suggest >> text=SUMME');
  await shoot(page, 'de-mobile-autocomplete');
  await close();
}

/** A German browser opens the German interface without a click, and without a choice written down. */
async function germanBrowser(browser, baseUrl, shoot, log) {
  const { page, close } = await openProfile(
    browser,
    baseUrl,
    { width: 1440, height: 900 },
    'de-DE',
    log,
    'de-auto'
  );
  await page.waitForSelector('html[lang="de"]');
  check(
    (await page.evaluate(() => window.localStorage.getItem('opengrid:locale'))) === null,
    'The detected browser language was written to localStorage instead of being detected'
  );
  await shoot(page, 'de-auto');
  await close();
}

/** The German interface in three profiles: chosen on a desktop, chosen on a phone, detected by the browser. */
export async function localeProof(browser, baseUrl, shoot, shootList, log) {
  await germanDesktop(browser, baseUrl, shoot, shootList, log);
  await germanPhone(browser, baseUrl, shoot, shootList, log);
  await germanBrowser(browser, baseUrl, shoot, log);
}
