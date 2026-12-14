/**
 * scripts/lib/sortAcrossObjections.mjs — what a buyer fears of a sort that runs one way only: that
 * the columns of a quarter cannot take the order of their months, that "a" and "A" read as one
 * letter, that a list made for one sort is gone at the next start, and that a sort from left to
 * right loses the rows a filter hides. Each objection is refuted against the built app. A last
 * fear: a list can only come from the hand, never from the cells of the sheet.
 */
import { check } from './harness.mjs';
import { cell, cellTexts, formulaBarValue, typeRows } from './grid.mjs';
import { address, buildReference, displayMismatch } from './reference.mjs';
import { LEDGER_TOTAL, expectRows } from './sample.mjs';

const FILTER = 'button[aria-label="Filter"]';
const SORT_OPEN = 'button[aria-label="Open the sort dialog"]';
const PANEL = '.og-sort-panel';
const ALERT = `${PANEL} [role="alert"]`;
const NOTICE = '.og-notice-text';
const TOP = 9; // row 10, below the sample ledger
const FIRST_COL = 10; // K, right of the sample ledger
const WIDTH = 4;

// A quarter that reads across: months over their sales and their costs, a total under each month.
const QUARTER = [
  [9, ['Metric', 'Mar', 'Jan', 'Feb']],
  [10, ['Sales', '30', '10', '20']],
  [11, ['Cost', '3', '1', '2']],
  [12, ['Total', '=SUM(L11:L12)', '=SUM(M11:M12)', '=SUM(N11:N12)']],
];
const AS_TYPED = [
  [9, ['Metric', 'Mar', 'Jan', 'Feb']],
  [12, ['Total', '33', '11', '22']],
];
const BY_MONTH = [
  [9, ['Metric', 'Jan', 'Feb', 'Mar']],
  [10, ['Sales', '10', '20', '30']],
  [11, ['Cost', '1', '2', '3']],
  [12, ['Total', '11', '22', '33']],
];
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

const submit = async (page) => {
  await page.locator(`${PANEL} button[type="submit"]`).click();
  await page.locator(PANEL).waitFor({ state: 'detached' });
  return page.locator(NOTICE).innerText();
};

/** Opens the sort dialog on the cell and turns it from left to right. */
async function turnLeftToRight(page, row, col) {
  await cell(page, row, col).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator(SORT_OPEN).click();
  await page.locator(PANEL).waitFor({ state: 'visible' });
  await page.getByRole('radio', { name: 'Sort left to right' }).check();
}

/** What column H shows in the four rows that hold the letters. */
async function letters(page) {
  const shown = await cellTexts(page, 13, 8);
  return [9, 10, 11, 12].map((row) => shown[row][7]);
}

/** The raw inputs of the quarter, one cell at a time from the formula bar. */
async function rawQuarter(page) {
  const raw = [];
  for (const [row] of QUARTER) {
    const line = [];
    for (let c = 0; c < WIDTH; c++) {
      await cell(page, row, FIRST_COL + c).click();
      line.push(await formulaBarValue(page));
    }
    raw.push(line);
  }
  return raw;
}

/**
 * HyperFormula in Node on the quarter's raw inputs, placed where they stand on the sheet, so
 * that a formula which reads L11:L12 names the cells it names in the app. Its cells are read
 * from the quarter's corner, K10.
 */
async function referenceOfQuarter(page) {
  const placed = Array.from({ length: TOP + QUARTER.length }, () => Array(FIRST_COL + WIDTH).fill(''));
  (await rawQuarter(page)).forEach((line, r) => line.forEach((text, c) => (placed[TOP + r][FIRST_COL + c] = text)));
  const reference = buildReference([{ name: 'Quarter', rows: placed }]);
  const sheet = reference.sheet('Quarter');
  return {
    destroy: () => reference.destroy(),
    valueAt: (row, col) => reference.valueAt(sheet, TOP + row, FIRST_COL + col),
  };
}

/** BV-14: a sort runs from left to right too, tells the case, goes by a list of the user, and refuses what it would break. */
async function sortRunsBothWays(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  await typeRows(page, FIRST_COL, QUARTER);
  await expectRows(page, FIRST_COL, AS_TYPED, 'as typed');

  // The row of headers goes by the list of the months the grid brings.
  await turnLeftToRight(page, 10, FIRST_COL);
  await page.getByLabel('Row of level 1').selectOption('9');
  await page.getByLabel('Order of level 1').selectOption('list:b0');
  const byMonths = await submit(page);
  check(
    byMonths === 'Sorted 3 columns by Metric, by the list Jan, Feb, Mar, …. The header column stayed in place.',
    `The sort from left to right says "${byMonths}"`
  );
  await expectRows(page, FIRST_COL, BY_MONTH, 'after the sort by the months');

  // Each total travelled with its month, and reads the column it stands in now.
  for (const [at, letter] of ['L', 'M', 'N'].entries()) {
    await cell(page, 12, FIRST_COL + 1 + at).click();
    const bar = await formulaBarValue(page);
    const expected = `=SUM(${letter}11:${letter}12)`;
    check(bar === expected, `${letter}13 carries "${bar}" as its total instead of "${expected}"`);
  }

  // What the quarter shows agrees with the reference engine, fed with the formulas as they are now.
  const reference = await referenceOfQuarter(page);
  const problems = [];
  const quarter = (await cellTexts(page, TOP + QUARTER.length, FIRST_COL + WIDTH))
    .slice(TOP)
    .map((line) => line.slice(FIRST_COL));
  quarter.forEach((line, r) =>
    line.forEach((text, c) => {
      const why = displayMismatch(text, reference.valueAt(r, c));
      if (why) problems.push(`${address(TOP + r, FIRST_COL + c)}: ${why}`);
    })
  );
  reference.destroy();
  check(problems.length === 0, `The quarter disagrees with the reference engine:\n      ${problems.join('\n      ')}`);

  // One undo takes the sort back.
  await cell(page, 10, FIRST_COL).click();
  await page.keyboard.press('Control+z');
  await expectRows(page, FIRST_COL, AS_TYPED, 'after Undo');

  // "a" and "A" are one letter until the sort is told otherwise: lines that tie keep their order.
  await typeRows(page, 7, [[9, ['b']], [10, ['A']], [11, ['a']], [12, ['B']]]);
  await cell(page, 10, 7).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator(SORT_OPEN).click();
  await page.locator(PANEL).waitFor({ state: 'visible' });
  const range = await page.locator(`${PANEL} .og-sort-range`).inputValue();
  check(range === 'H10:H13', `The sort dialog opens on "${range}", not on H10:H13`);
  const oneLetter = await submit(page);
  check(
    oneLetter === 'Sorted 4 rows by column H, ascending.',
    `The sort that does not tell the case says "${oneLetter}"`
  );
  check(
    JSON.stringify(await letters(page)) === JSON.stringify(['A', 'a', 'b', 'B']),
    `Without the switch the letters stand ${JSON.stringify(await letters(page))}`
  );
  await cell(page, 10, 7).click();
  await page.locator(SORT_OPEN).click();
  await page.locator(PANEL).waitFor({ state: 'visible' });
  await page.getByLabel('Case sensitive').check();
  const toldCase = await submit(page);
  check(toldCase === 'Sorted 4 rows by column H, ascending.', `The sort that tells the case says "${toldCase}"`);
  check(
    JSON.stringify(await letters(page)) === JSON.stringify(['a', 'A', 'b', 'B']),
    `With the switch the letters stand ${JSON.stringify(await letters(page))}`
  );

  // A list of the user sorts; the next start finds it among the orders again. Lists and
  // workbook are kept only when the user asks for it, so the proof turns the keeping on
  // the way a user does before it relies on the reload.
  await page.locator('[data-privacy-keep]').click();
  await page.locator('.og-notice-text').waitFor({ state: 'visible' });
  await page.locator('.og-notice-dismiss').click();
  await typeRows(page, FIRST_COL, PRIORITIES);
  await cell(page, 15, FIRST_COL).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator(SORT_OPEN).click();
  await page.locator(PANEL).waitFor({ state: 'visible' });
  await page.getByLabel('Order of level 1').selectOption('list:new');
  await page.getByLabel('List entries').fill('Low\nMedium\nHigh');
  await page.getByRole('button', { name: 'Use this list' }).click();
  const byList = await submit(page);
  check(
    byList === 'Sorted 3 rows by column K, by the list Low, Medium, High.',
    `The sort by a list of the user says "${byList}"`
  );
  await expectRows(page, FIRST_COL, PRIORITIES_IN_ORDER, 'after the sort by a list of the user');
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector(LEDGER_TOTAL);
  await cell(page, 15, FIRST_COL).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator(SORT_OPEN).click();
  await page.locator(PANEL).waitFor({ state: 'visible' });
  const orders = await page.getByLabel('Order of level 1').locator('option').allInnerTexts();
  check(orders.includes('Low, Medium, High'), `After the next start the orders are ${orders.join(' | ')}`);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.locator(PANEL).waitFor({ state: 'detached' });

  // A sort from left to right that would break a formula is refused before anything moves: the
  // engine says so when the sort is asked for, and the dialog stays open with the reason.
  const ledger = JSON.stringify(await cellTexts(page, 10, 6));
  await turnLeftToRight(page, 2, 0);
  check((await page.locator(ALERT).count()) === 0, 'The dialog refuses the sort before it was asked for');
  await page.locator(`${PANEL} button[type="submit"]`).click();
  const breaking = await page.locator(ALERT).innerText();
  check(
    breaking.startsWith('Sorting would break the formula in B3 (=A3/#REF!)'),
    `A sort from left to right that breaks a formula says "${breaking}"`
  );
  check(await page.locator(PANEL).isVisible(), 'The dialog closed on the sort that breaks a formula');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.locator(PANEL).waitFor({ state: 'detached' });
  check(JSON.stringify(await cellTexts(page, 10, 6)) === ledger, 'The refused sort moved the ledger');

  // From left to right a sort moves whole columns, the rows a filter hides among them: it is
  // refused, and the refusal names the filtered range.
  await cell(page, 2, 0).click();
  await page.locator(FILTER).click();
  await page.locator('.og-filter-button').first().waitFor({ state: 'visible' });
  await page.locator(SORT_OPEN).click();
  await page.locator(PANEL).waitFor({ state: 'visible' });
  await page.getByRole('radio', { name: 'Sort left to right' }).check();
  const filtered = await page.locator(ALERT).innerText();
  check(
    filtered.includes('does not sort a range that touches the filtered range A1:F8'),
    `A sort from left to right under a filter says "${filtered}"`
  );
  await page.locator(`${PANEL} button[type="submit"]`).click();
  check(await page.locator(PANEL).isVisible(), 'The dialog closed on the sort under a filter');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.locator(PANEL).waitFor({ state: 'detached' });
  check(JSON.stringify(await cellTexts(page, 10, 6)) === ledger, 'The refused sort under a filter moved the ledger');

  return 'a quarter takes the order of its months from left to right, by the list the grid brings; the totals follow their columns and read them, and 16 cells agree with HyperFormula in Node; one undo puts the months back; "a" and "A" are one letter until the sort is told otherwise, then the lower case comes first; a list of the user sorts, and the next start finds it among the orders; a sort from left to right that would break a formula, or that touches a filtered range, is refused before anything moves';
}

/** BV-15: a list comes out of the cells of the sheet, and what is no text stays out and is counted. */
async function listFromTheCells(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  await typeRows(page, FIRST_COL, PRIORITIES);
  // The legend holds the order and, among it, a number and an error the list must not take.
  await typeRows(page, 12, [
    [14, ['Low']],
    [15, ['Medium']],
    [16, ['High']],
    [17, ['123']],
    [18, ['=1/0']],
  ]);
  await cell(page, 15, FIRST_COL).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator(SORT_OPEN).click();
  await page.locator(PANEL).waitFor({ state: 'visible' });
  await page.getByLabel('Order of level 1').selectOption('list:new');
  await page.getByLabel('From the cells').fill('M15:M19');
  await page.getByRole('group', { name: 'Custom List' }).getByRole('button', { name: 'Import' }).click();
  const entries = await page.getByLabel('List entries').inputValue();
  check(entries === 'Low\nMedium\nHigh', `The cells gave the entries "${entries}", not Low, Medium, High`);
  const note = await page.locator('.og-sort-note').innerText();
  check(
    note === 'Entries that hold no text were left out: 2.',
    `The list taken from the cells says "${note}"`
  );
  await page.getByRole('button', { name: 'Use this list' }).click();
  const byList = await submit(page);
  check(
    byList === 'Sorted 3 rows by column K, by the list Low, Medium, High.',
    `The sort by a list of the cells says "${byList}"`
  );
  await expectRows(page, FIRST_COL, PRIORITIES_IN_ORDER, 'after the sort by a list of the cells');
  return 'a list comes out of the cells of the sheet: the legend of the statuses fills the editor, a number and an error among the cells stay out and are counted, and the sort takes the list the cells gave';
}

export const SORT_ACROSS_OBJECTIONS = [
  {
    id: 'BV-14',
    objection: 'A sort only runs from top to bottom, by A to Z',
    run: sortRunsBothWays,
  },
  {
    id: 'BV-15',
    objection: 'A custom list is typed by hand alone; the cells of the sheet cannot give one, and their numbers and errors would slip in',
    run: listFromTheCells,
  },
];
