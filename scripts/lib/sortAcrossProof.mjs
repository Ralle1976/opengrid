/**
 * scripts/lib/sortAcrossProof.mjs — the other ways of a sort in the visual proof: the dialog turned
 * from left to right over a row of months, the editor of a list taken from the cells of a legend,
 * and the block whose formulas followed their columns; one undo puts the months back.
 */
import { check } from './harness.mjs';
import { cell, typeRows } from './grid.mjs';
import { expectRows } from './sample.mjs';
import { noticeBox, toolbarTop } from './sortProof.mjs';
import { loadSample } from './topBar.mjs';

const SORT_OPEN = 'button[aria-label="Open the sort dialog"]';
const PANEL = '.og-sort-panel';
const FIRST_COL = 10; // K, right of the sample ledger

// Months over their sales, in no order; the row below doubles the sales above it.
const MONTHS = [
  [9, ['Metric', 'Mar', 'Jan', 'Feb']],
  [10, ['Sales', '30', '10', '20']],
  [11, ['Double', '=L11*2', '=M11*2', '=N11*2']],
];
const MONTHS_AS_TYPED = [
  [9, ['Metric', 'Mar', 'Jan', 'Feb']],
  [11, ['Double', '60', '20', '40']],
];
const MONTHS_IN_ORDER = [
  [9, ['Metric', 'Jan', 'Feb', 'Mar']],
  [10, ['Sales', '10', '20', '30']],
  // Each formula travelled with its column and kept its distance: it still doubles the sales
  // above it.
  [11, ['Double', '20', '40', '60']],
];
// Priorities in the order the alphabet would not give them.
const PRIORITIES = [
  [14, ['High']],
  [15, ['Low']],
  [16, ['Medium']],
];
const PRIORITIES_IN_ORDER = [
  [14, ['Low']],
  [15, ['Medium']],
  [16, ['High']],
];
// The legend beside the data: the order the priorities should take, in a column of its own.
const LEGEND_COL = 12; // M, a column away from the data
const LEGEND = [
  [14, ['Low']],
  [15, ['Medium']],
  [16, ['High']],
];

export async function sortAcrossProof(page, shoot, prefix, stage) {
  // The block goes beside the clean sample, so that the picture is the same on every run.
  await loadSample(page);
  await page.locator('.og-filter-button').first().waitFor({ state: 'detached' });
  await typeRows(page, FIRST_COL, MONTHS);
  await expectRows(page, FIRST_COL, MONTHS_AS_TYPED, `${stage}: as typed`);

  // The places are rows now; the row of headers goes by the list of the months the grid brings.
  await cell(page, 10, FIRST_COL).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator(SORT_OPEN).click();
  await page.locator(PANEL).waitFor({ state: 'visible' });
  await page.getByRole('radio', { name: 'Sort left to right' }).check();
  const range = await page.locator(`${PANEL} .og-sort-range`).inputValue();
  check(range === 'K10:N12', `${stage}: the sort dialog opens on "${range}", not on the block K10:N12`);
  await page.getByLabel('Row of level 1').selectOption('9');
  await page.getByLabel('Order of level 1').selectOption('list:b0');
  await shoot(page, `${prefix}sort-across-dialog`, PANEL);

  const toolbarBefore = await toolbarTop(page);
  await page.locator(`${PANEL} button[type="submit"]`).click();
  await page.locator(PANEL).waitFor({ state: 'detached' });
  const notice = await page.locator('.og-notice-text').innerText();
  check(
    notice === 'Sorted 3 columns by Metric, by the list Jan, Feb, Mar, …. The header column stayed in place.',
    `${stage}: the sort from left to right says "${notice}"`
  );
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
  await expectRows(page, FIRST_COL, MONTHS_IN_ORDER, `${stage}: after the sort from left to right`);
  await shoot(page, `${prefix}sort-across-done`);

  // One undo takes the sort back.
  await cell(page, 10, FIRST_COL).click();
  await page.keyboard.press('Control+z');
  await expectRows(page, FIRST_COL, MONTHS_AS_TYPED, `${stage}: after Undo`);
  await page.locator('.og-notice-done').waitFor({ state: 'detached' });

  // A list of the user puts the priorities in their own order; the order comes from the cells
  // of the legend, not from the hand of the user.
  await typeRows(page, FIRST_COL, PRIORITIES);
  await typeRows(page, LEGEND_COL, LEGEND);
  await cell(page, 15, FIRST_COL).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator(SORT_OPEN).click();
  await page.locator(PANEL).waitFor({ state: 'visible' });
  await page.getByLabel('Order of level 1').selectOption('list:new');
  const fromCells = page.getByLabel('From the cells');
  const prefilled = await fromCells.inputValue();
  check(
    prefilled === 'K15:K17',
    `${stage}: the cells field starts with "${prefilled}", not with the range of the dialog`
  );
  await fromCells.fill('M15:M17');
  await page.getByRole('group', { name: 'Custom List' }).getByRole('button', { name: 'Import' }).click();
  const entries = await page.getByLabel('List entries').inputValue();
  check(
    entries === 'Low\nMedium\nHigh',
    `${stage}: the cells gave the entries "${entries}", not Low, Medium, High`
  );
  await shoot(page, `${prefix}sort-across-cells`, PANEL);
  await page.getByRole('button', { name: 'Use this list' }).click();
  await page.locator(`${PANEL} button[type="submit"]`).click();
  await page.locator(PANEL).waitFor({ state: 'detached' });
  const byList = await page.locator('.og-notice-text').innerText();
  check(
    byList === 'Sorted 3 rows by column K, by the list Low, Medium, High.',
    `${stage}: the sort by a list of the user says "${byList}"`
  );
  await expectRows(page, FIRST_COL, PRIORITIES_IN_ORDER, `${stage}: after the sort by a list of the user`);
  // The message spoke of the sort; nothing of it stays for the pictures that follow.
  await page.locator('.og-notice-done').waitFor({ state: 'detached' });
}
