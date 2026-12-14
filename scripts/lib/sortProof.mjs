/**
 * scripts/lib/sortProof.mjs — the sort of the visual proof: the dialog on the block around the
 * cursor, the rows in the order of two columns, and the undo that puts them back.
 */
import { check } from './harness.mjs';
import { cell, cellText, cellTexts } from './grid.mjs';
import { loadSample } from './topBar.mjs';

const SORT_OPEN = 'button[aria-label="Open the sort dialog"]';
const PANEL = '.og-sort-panel';
const AS_IT_STANDS = [
  'Infrastructure & Hosting',
  'Software Licenses',
  'Hardware & Lab Gear',
  'Security Audits',
  'Documentation & QA',
];
// By status, then by name: the four lines on budget by their name, the one over last.
const BY_STATUS_AND_NAME = [
  'Documentation & QA',
  'Infrastructure & Hosting',
  'Security Audits',
  'Software Licenses',
  'Hardware & Lab Gear',
];

/** The names of the five lines of data, read in one go; a row the grid has not rendered reads empty. */
const names = async (page) => (await cellTexts(page, 7, 1)).slice(2).map((line) => line?.[0] ?? '');

/** Which sheet the grid shows and how many rows it has, for the message of a failed check. */
const where = (page) =>
  page.evaluate(() => {
    const grid = document.querySelector('[role="grid"]');
    const sheet = [...document.querySelectorAll('[role="tab"]')].find(
      (tab) => tab.getAttribute('aria-selected') === 'true'
    );
    return `${sheet?.textContent ?? 'no sheet'} with ${document.querySelectorAll('[role="grid"] tbody tr').length} of ${grid?.getAttribute('aria-rowcount')} rows`;
  });

/** Where the toolbar sits, which a message about work done must not change. */
export const toolbarTop = (page) =>
  page.evaluate(() => document.querySelector('.og-toolbar').getBoundingClientRect().top);

/** The message about the work done: its box, and whether it lies whole inside the window. */
export const noticeBox = (page) =>
  page.evaluate(() => {
    const box = document.querySelector('.og-notice')?.getBoundingClientRect();
    if (!box) return null;
    return {
      left: box.left,
      right: box.right,
      top: box.top,
      bottom: box.bottom,
      width: window.innerWidth,
      height: window.innerHeight,
    };
  });

/** `shoot` takes the picture of the open dialog and of the sorted table; `prefix` and `stage` name them. */
export async function sortProof(page, shoot, prefix, stage) {
  // The sort starts from the clean sample: the filter and the rule of the steps before would
  // hide a line the sort moves under them.
  await loadSample(page);
  await page.locator('.og-filter-button').first().waitFor({ state: 'detached' });

  await cell(page, 2, 3).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  const toolbarBefore = await toolbarTop(page);
  await page.locator(SORT_OPEN).click();
  await page.locator(PANEL).waitFor({ state: 'visible' });
  // The dialog opens on the block around the cursor and names its columns by the row of headers.
  const range = await page.locator(`${PANEL} .og-sort-range`).inputValue();
  check(range === 'A1:F8', `${stage}: the sort dialog opens on "${range}", not on the block A1:F8`);
  await page.getByLabel('Column of level 1').selectOption('5');
  await page.getByLabel('Column of level 2').selectOption('0');
  await shoot(page, `${prefix}sort-dialog`, PANEL);

  await page.locator(`${PANEL} button[type="submit"]`).click();
  await page.locator(PANEL).waitFor({ state: 'detached' });
  const notice = await page.locator('.og-notice-text').innerText();
  check(
    notice ===
      'Sorted 5 rows by Status, ascending. 2 rows at the top stayed in place. The row below the data stayed in place.',
    `${stage}: the sort says "${notice}"`
  );
  // Work that went through is no alarm, and its message moves nothing and stays inside the window.
  const role = await page.locator('.og-notice').getAttribute('role');
  check(role === 'status', `${stage}: the message of the sort has the role "${role}", not "status"`);
  const toolbarAfter = await toolbarTop(page);
  check(
    toolbarAfter === toolbarBefore,
    `${stage}: the message of the sort moves the toolbar from ${toolbarBefore} to ${toolbarAfter}`
  );
  const box = await noticeBox(page);
  check(
    box !== null && box.left >= 0 && box.top >= 0 && box.right <= box.width && box.bottom <= box.height,
    `${stage}: the message of the sort lies outside the window: ${JSON.stringify(box)}`
  );
  const sorted = await names(page);
  check(
    JSON.stringify(sorted) === JSON.stringify(BY_STATUS_AND_NAME),
    `${stage} on ${await where(page)}: the sorted rows show ${JSON.stringify(sorted)}`
  );
  // A line travels whole: the one over budget brings its own variance.
  const variance = await cellText(page, 6, 3);
  check(variance === '-$620.00', `${stage}: the line over budget shows "${variance}" as its variance`);
  const total = await cellText(page, 7, 1);
  check(total === '$17,150.00', `${stage}: the total reads "${total}" after the sort`);
  await shoot(page, `${prefix}sort-done`);

  await cell(page, 2, 3).click();
  await page.keyboard.press('Control+z');
  const undone = await names(page);
  check(
    JSON.stringify(undone) === JSON.stringify(AS_IT_STANDS),
    `${stage} on ${await where(page)}: after Undo the rows show ${JSON.stringify(undone)}`
  );
  // The message spoke of the workbook as it was before the undo; nothing of it stays for the
  // pictures that follow.
  await page.locator('.og-notice-done').waitFor({ state: 'detached' });
}
