#!/usr/bin/env node
/**
 * scripts/privacy-proof.mjs — the privacy gate proven in a real Chromium
 *
 * Keeping a local copy is off by default: nothing of a workbook reaches this
 * browser, what an earlier version left behind is thrown away at the start,
 * and one click deletes everything. A custom sort list is taken from the cells
 * of a sheet, so it is content and goes the same way as the workbook. The proof
 * runs against the dev server, launches with headless chromium and --mute-audio,
 * and reads IndexedDB itself — the one store the unit tests cannot reach,
 * because jsdom has none. Desktop (1440x900) and a phone (390x844) each get
 * their screenshots.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { check, collectPageErrors, layoutOffenders, startServer } from './lib/harness.mjs';
import {
  DB_NAME,
  SESSION_KEY,
  SORT_LISTS_KEY,
  contentKeysLeft,
  idbSessionProbe,
  makeListFromCells,
  markTourSeen,
  ordersOfferedOnReopen,
  seedLegacyRemains,
  waitForDatabaseGone,
  waitForKeptTitle,
  waitForWorkbookGone,
  workbookRemains,
} from './lib/privacyProbes.mjs';
const ROOT = process.cwd();
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts');
const PORT = 4193;
const CLEAN_SHEET = '[data-testid="empty-starter-hint"]';
const BLANK_TITLE = 'Untitled Workbook';
const KEEP_BUTTON = '[data-privacy-keep]';
const DELETE_ALL_BUTTON = '[data-privacy-delete-all]';
const TITLE_INPUT = 'input[aria-label="Workbook title"]';
// The values of a column that become a custom list, the way the audit took them.
const LIST_CELLS = ['Payroll Alpha', 'Payroll Beta', 'Payroll Gamma'];
// How the orders of a level name that list: its entries, three at the most.
const LIST_LABEL = LIST_CELLS.join(', ');
const noContentKeys = (left, stage) =>
  check(left.length === 0, `${stage}: content keys of the workbench are still in localStorage: ${JSON.stringify(left)}`);

async function main() {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const server = await startServer('dev', PORT);
  const screenshots = [];
  const evidence = {};
  const errors = [];
  const noBrowserErrors = (stage) =>
    check(errors.length === 0, `Browser errors (${stage}):\n${errors.join('\n')}`);

  const shoot = async (page, name) => {
    await page.waitForTimeout(300);
    const offenders = await layoutOffenders(page);
    check(offenders.length === 0, `Broken layout in "${name}": ${offenders.join('; ')}`);
    const file = path.join(ARTIFACTS_DIR, `proof-privacy-${name}.png`);
    await page.screenshot({ path: file, fullPage: false });
    screenshots.push(path.relative(ROOT, file).split(String.fromCharCode(92)).join("/"));
  };

  // The dialog opens again on the same page and must offer the list made before - kept or not,
  // it lasts as long as the page is open. With a picture, the list is chosen as the order of level 1.
  const offeredOnReopen = async (page, picture) => {
    const offered = await ordersOfferedOnReopen(page, async (labels) => {
      if (!picture || !labels.includes(LIST_LABEL)) return;
      await page.getByLabel('Order of level 1').selectOption({ label: LIST_LABEL });
      await shoot(page, picture);
    });
    check(
      offered.includes(LIST_LABEL),
      `The list made on this page is not offered when the dialog opens again: ${JSON.stringify(offered)}`
    );
    return offered;
  };

  // The discard runs at the boot of the app; a load after the seeded one shows
  // what the workbench does with the remains once it has thrown them out.
  const bootAfterSeed = async (page, baseUrl) => {
    await page.goto(server.baseUrl || baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    await page.waitForSelector(CLEAN_SHEET);
    await page.waitForTimeout(600);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector(CLEAN_SHEET);
    await page.waitForFunction((key) => window.localStorage.getItem(key) === null, SESSION_KEY);
    await page.waitForTimeout(500);
  };

  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });

    // Every context of the proof greets no first visit: the tour would stand
    // over the sheet in each shot and hide what the proof is about.
    const newProofContext = async (viewport) => {
      const context = await browser.newContext({ viewport, locale: 'en-US' });
      await context.addInitScript(markTourSeen);
      return context;
    };

    // ---------- Desktop: the remains of an earlier version go away ----------
    {
      const context = await newProofContext({ width: 1440, height: 900 });
      const page = await context.newPage();
      const pageErrors = collectPageErrors(page);
      await context.addInitScript(seedLegacyRemains);
      await bootAfterSeed(page);

      check(
        (await page.locator('[role="tab"]', { hasText: 'OldSheet' }).count()) === 0,
        'The seeded workbook of an earlier version was restored without a keep'
      );
      check(
        (await page.locator(TITLE_INPUT).inputValue()) === BLANK_TITLE,
        'After discarding, the clean blank workbook is not open'
      );
      evidence.legacyLocalStorage = await page.evaluate((key) => window.localStorage.getItem(key), SESSION_KEY);
      check(evidence.legacyLocalStorage === null, 'The seeded localStorage workbook survived the start');
      evidence.legacyRemains = await waitForWorkbookGone(page);
      check(
        !evidence.legacyRemains.inDatabase && !evidence.legacyRemains.inLocalStorage,
        `The seeded workbook survived the start: ${JSON.stringify(evidence.legacyRemains)}`
      );
      // The seeded list was taken from the cells of a sheet: it is content, and goes with the copy.
      evidence.legacySortLists = await page.evaluate((key) => window.localStorage.getItem(key), SORT_LISTS_KEY);
      check(evidence.legacySortLists === null, 'The seeded sort list survived the start without a keep');
      evidence.contentKeysAfterStart = await contentKeysLeft(page);
      noContentKeys(evidence.contentKeysAfterStart, 'the start without a keep left');
      const keepVisible = await page.locator(KEEP_BUTTON).isVisible();
      const deleteVisible = await page.locator(DELETE_ALL_BUTTON).isVisible();
      check(keepVisible && deleteVisible, 'A privacy control is missing from the top bar');
      await shoot(page, 'desktop-discard');
      errors.push(...pageErrors);
      noBrowserErrors('desktop discard');
      await context.close();
    }

    // ---------- Desktop: the keep writes only after the user turned it on ----------
    {
      const context = await newProofContext({ width: 1440, height: 900 });
      const page = await context.newPage();
      const pageErrors = collectPageErrors(page);
      await page.goto(server.baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 });
      await page.waitForSelector(CLEAN_SHEET);

      await page.locator(KEEP_BUTTON).click();
      await page.waitForFunction(() => window.localStorage.getItem('opengrid:keepLocalCopy') === '1');
      check(
        (await page.locator(KEEP_BUTTON).getAttribute('aria-pressed')) === 'true',
        'The keep button does not say it is pressed'
      );
      await page.locator(TITLE_INPUT).fill('Kept on purpose');
      await page.waitForFunction(
        (key) => (window.localStorage.getItem(key) ?? '').includes('Kept on purpose'),
        SESSION_KEY
      );
      const written = await waitForKeptTitle(page, 'Kept on purpose');
      evidence.keptDatabase = written;
      check(written.database === true, 'With the keep on, the session database was not opened');
      check(written.title === 'Kept on purpose', `IndexedDB holds "${written.title}" instead of the kept title`);
      // With the keep on, a list taken from the cells is kept, and holds their values.
      await makeListFromCells(page, LIST_CELLS);
      evidence.keptSortLists = await page.evaluate((key) => window.localStorage.getItem(key), SORT_LISTS_KEY);
      check(
        evidence.keptSortLists === JSON.stringify([LIST_CELLS]),
        `With the keep on, the list taken from the cells was not kept: ${evidence.keptSortLists}`
      );
      // Kept, the dialog that opens again offers the list as a matter of course.
      evidence.keptOrdersOnReopen = await offeredOnReopen(page);
      await shoot(page, 'desktop-kept');
      errors.push(...pageErrors);
      noBrowserErrors('desktop keep');
      await context.close();
    }

    // ---------- Desktop: turning the keep off, and one click on Delete all ----------
    {
      const context = await newProofContext({ width: 1440, height: 900 });
      const page = await context.newPage();
      const pageErrors = collectPageErrors(page);
      await page.goto(server.baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 });
      await page.waitForSelector(CLEAN_SHEET);

      // Keep on, a workbook is written, keep off: the copy goes away at once.
      await page.locator(KEEP_BUTTON).click();
      await page.waitForFunction(() => window.localStorage.getItem('opengrid:keepLocalCopy') === '1');
      await page.locator(TITLE_INPUT).fill('Only while kept');
      await page.waitForFunction(
        (key) => (window.localStorage.getItem(key) ?? '').includes('Only while kept'),
        SESSION_KEY
      );
      await page.locator(KEEP_BUTTON).click();
      await page.waitForFunction((key) => window.localStorage.getItem(key) === null, SESSION_KEY);
      check(
        (await page.evaluate(() => window.localStorage.getItem('opengrid:keepLocalCopy'))) === null,
        'Turning the keep off left the switch behind in localStorage'
      );
      const afterOff = await waitForWorkbookGone(page);
      evidence.remainsAfterKeepOff = afterOff;
      check(
        !afterOff.inDatabase && !afterOff.inLocalStorage,
        `The keep off left the workbook behind: ${JSON.stringify(afterOff)}`
      );
      // A list of the user can hold the values of cells: the keep off takes it with the copy.
      evidence.sortListsAfterKeepOff = await page.evaluate((key) => window.localStorage.getItem(key), SORT_LISTS_KEY);
      check(evidence.sortListsAfterKeepOff === null, 'The keep off left the sort lists of the user behind');
      evidence.contentKeysAfterKeepOff = await contentKeysLeft(page);
      noContentKeys(evidence.contentKeysAfterKeepOff, 'the keep off left');

      // One click on Delete all: the workbook resets and nothing stays behind.
      await page.locator(KEEP_BUTTON).click();
      await page.waitForFunction(() => window.localStorage.getItem('opengrid:keepLocalCopy') === '1');
      await page.locator(TITLE_INPUT).fill('Everything Must Go');
      await page.waitForFunction(
        (key) => (window.localStorage.getItem(key) ?? '').includes('Everything Must Go'),
        SESSION_KEY
      );
      await page.locator(DELETE_ALL_BUTTON).click();
      await page.waitForFunction((key) => window.localStorage.getItem(key) === null, SESSION_KEY);
      await page.waitForFunction(
        (title) => document.querySelector('input[aria-label="Workbook title"]').value === title,
        BLANK_TITLE
      );
      await page.waitForSelector('[role="status"]');
      const said = await page.locator('[role="status"]').textContent();
      evidence.deleteAllMessage = said?.trim() ?? '';
      check(/keeps nothing/i.test(evidence.deleteAllMessage), `Delete all reported: "${evidence.deleteAllMessage}"`);
      const afterDelete = await waitForWorkbookGone(page);
      evidence.remainsAfterDeleteAll = afterDelete;
      check(
        !afterDelete.inDatabase && !afterDelete.inLocalStorage,
        `Delete all left the workbook behind: ${JSON.stringify(afterDelete)}`
      );
      // The one click takes the whole database of the workbench with it.
      evidence.databasesAfterDeleteAll = await waitForDatabaseGone(page);
      check(
        !evidence.databasesAfterDeleteAll.includes(DB_NAME),
        `Delete all left the database behind: ${JSON.stringify(evidence.databasesAfterDeleteAll)}`
      );
      await shoot(page, 'desktop-delete-all');
      errors.push(...pageErrors);
      noBrowserErrors('desktop wipe');
      await context.close();
    }

    // ---------- Desktop: without a keep, a real browser never opens the database ----------
    {
      const context = await newProofContext({ width: 1440, height: 900 });
      const page = await context.newPage();
      const pageErrors = collectPageErrors(page);
      await page.goto(server.baseUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 });
      await page.waitForSelector(CLEAN_SHEET);

      await page.locator(TITLE_INPUT).fill('Nothing kept');
      await page.waitForTimeout(600);
      evidence.noKeepLocalStorage = await page.evaluate((key) => window.localStorage.getItem(key), SESSION_KEY);
      check(evidence.noKeepLocalStorage === null, 'An edit was stored without a keep');
      // A list taken from the cells works for this page without a keep, and is said to; nothing is written.
      evidence.noKeepListSaid = await makeListFromCells(page, LIST_CELLS);
      check(
        evidence.noKeepListSaid.some((text) => /did not keep the list/i.test(text)),
        `Without a keep the list was not said to last for this page only: ${JSON.stringify(evidence.noKeepListSaid)}`
      );
      // It lasts as long as the page is open: the dialog that opens again offers it, and choosing it writes nothing.
      evidence.noKeepOrdersOnReopen = await offeredOnReopen(page, 'desktop-list-offered-again');
      evidence.noKeepSortLists = await page.evaluate((key) => window.localStorage.getItem(key), SORT_LISTS_KEY);
      check(evidence.noKeepSortLists === null, 'Without a keep, a list taken from the cells was stored');
      evidence.noKeepContentKeys = await contentKeysLeft(page);
      noContentKeys(evidence.noKeepContentKeys, 'without a keep');
      const names = await waitForDatabaseGone(page);
      evidence.noKeepDatabases = names;
      check(
        !names.includes(DB_NAME),
        `Without a keep the browser opened the session database: ${JSON.stringify(names)}`
      );
      const probe = await idbSessionProbe(page);
      evidence.noKeepRecord = probe;
      check(probe.database === false, 'The session probe found a database without a keep');
      const remains = await workbookRemains(page);
      evidence.noKeepRemains = remains;
      check(
        !remains.inDatabase && !remains.inLocalStorage,
        `Without a keep the browser kept the workbook: ${JSON.stringify(remains)}`
      );
      await shoot(page, 'desktop-nooptin');
      errors.push(...pageErrors);
      noBrowserErrors('desktop no opt-in');
      await context.close();
    }

    // ---------- A phone: the same gates, the controls within the screen ----------
    {
      const context = await newProofContext({ width: 390, height: 844 });
      const page = await context.newPage();
      const pageErrors = collectPageErrors(page);
      await context.addInitScript(seedLegacyRemains);
      await bootAfterSeed(page);

      check(
        (await page.locator('[role="tab"]', { hasText: 'OldSheet' }).count()) === 0,
        'On a phone, the seeded workbook of an earlier version was restored'
      );
      evidence.mobileRemains = await waitForWorkbookGone(page);
      check(
        !evidence.mobileRemains.inDatabase && !evidence.mobileRemains.inLocalStorage,
        `On a phone, the workbook survived the start: ${JSON.stringify(evidence.mobileRemains)}`
      );
      evidence.mobileContentKeys = await contentKeysLeft(page);
      noContentKeys(evidence.mobileContentKeys, 'on a phone, the start without a keep left');
      for (const [name, selector] of [
        ['keep', KEEP_BUTTON],
        ['delete all', DELETE_ALL_BUTTON],
      ]) {
        const box = await page.locator(selector).boundingBox();
        check(box !== null, `The ${name} button is not on the phone screen`);
        check(
          box.y >= 0 && box.y + box.height <= 844 && box.x >= 0 && box.x + box.width <= 390,
          `The ${name} button sits outside the phone screen: ${JSON.stringify(box)}`
        );
      }
      await shoot(page, 'mobile-discard');

      // A list made from the cells without a keep lasts as long as the page on a phone too, and is written nowhere.
      evidence.mobileListSaid = await makeListFromCells(page, LIST_CELLS);
      check(
        evidence.mobileListSaid.some((text) => /did not keep the list/i.test(text)),
        `On a phone, without a keep the list was not said to last for this page only: ${JSON.stringify(evidence.mobileListSaid)}`
      );
      evidence.mobileOrdersOnReopen = await offeredOnReopen(page, 'mobile-list-offered-again');
      evidence.mobileSortLists = await page.evaluate((key) => window.localStorage.getItem(key), SORT_LISTS_KEY);
      check(evidence.mobileSortLists === null, 'On a phone, a list taken from the cells was stored without a keep');

      // The keep turns on from a phone just the same, and says so.
      await page.locator(KEEP_BUTTON).click();
      await page.waitForFunction(() => window.localStorage.getItem('opengrid:keepLocalCopy') === '1');
      check(
        (await page.locator(KEEP_BUTTON).getAttribute('aria-pressed')) === 'true',
        'On a phone the keep button does not say it is pressed'
      );
      await shoot(page, 'mobile-kept');
      errors.push(...pageErrors);
      noBrowserErrors('mobile');
      await context.close();
    }

    console.log(JSON.stringify({ status: 'PASS', evidence, screenshots }, null, 2));
  } catch (err) {
    throw new Error(errors.length ? `${err.message}\nBrowser log:\n${errors.join('\n')}` : err.message);
  } finally {
    if (browser) await browser.close();
    server.stop();
  }
}

main().catch((err) => {
  console.error('[PRIVACY-PROOF] FAIL:', err.message);
  process.exit(1);
});
