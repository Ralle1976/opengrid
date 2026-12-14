/**
 * scripts/lib/sortObjections.mjs — what a buyer fears of a sort: that it tears the table apart,
 * loses its formulas, or cannot be taken back. Each objection is refuted against the built app.
 */
import { check } from './harness.mjs';
import { cell, cellText, cellTexts, formulaBarValue } from './grid.mjs';
import {
  LEDGER,
  LEDGER_TOTAL,
  SAMPLE,
  checkAgainstEngine,
  expectCells,
  openSheet,
  readSample,
  referenceOf,
} from './sample.mjs';

const SORT_ASC = 'button[aria-label="Sort ascending"]';
const SORT_DESC = 'button[aria-label="Sort descending"]';
const SORT_OPEN = 'button[aria-label="Open the sort dialog"]';
const PANEL = '.og-sort-panel';

const AS_IT_STANDS = [
  'Infrastructure & Hosting',
  'Software Licenses',
  'Hardware & Lab Gear',
  'Security Audits',
  'Documentation & QA',
];
const BY_ACTUAL_SPEND = [
  'Documentation & QA',
  'Software Licenses',
  'Security Audits',
  'Infrastructure & Hosting',
  'Hardware & Lab Gear',
];
// By status, then by name: the four lines on budget by their name, the one over last.
const BY_STATUS_AND_NAME = [
  'Documentation & QA',
  'Infrastructure & Hosting',
  'Security Audits',
  'Software Licenses',
  'Hardware & Lab Gear',
];
const BY_VARIANCE_PERCENT = [
  'Security Audits',
  'Documentation & QA',
  'Infrastructure & Hosting',
  'Software Licenses',
  'Hardware & Lab Gear',
];

const expectNames = (page, expected, when) =>
  expectCells(page, expected.map((name, index) => [index + 2, 0, name]), when);

/** What the grid shows, split into the five lines of data and everything around them. */
const splitLines = (shown) => [
  shown.slice(2, 7).map((line) => JSON.stringify(line)).sort(),
  shown.filter((_, index) => index < 2 || index > 6),
];

const booksOf = (raw) => {
  const reference = referenceOf(raw);
  return { reference, books: SAMPLE.map((sheet) => ({ ...sheet, sheet: reference.sheet(sheet.tab) })) };
};

/** BV-08: a sort keeps the table whole, and one undo takes it back. */
async function sortKeepsTableWhole(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  const shownBefore = await cellTexts(page, 10, 6);

  // The button sorts the block around the cursor by the column of the cursor.
  await cell(page, 2, 2).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator(SORT_ASC).click();
  await expectNames(page, BY_ACTUAL_SPEND, 'after the sort by the actual spend');
  const notice = await page.locator('.og-notice-text').innerText();
  check(
    notice.startsWith('Sorted 5 rows by Actual ($), ascending.'),
    `The sort says "${notice}"`
  );

  // The five lines are the same five, and nothing around them moved.
  const [linesBefore, aroundBefore] = splitLines(shownBefore);
  const [linesAfter, aroundAfter] = splitLines(await cellTexts(page, 10, 6));
  check(
    JSON.stringify(linesBefore) === JSON.stringify(linesAfter),
    `The sort changed what the five lines show: ${linesAfter.join(' / ')}`
  );
  check(
    JSON.stringify(aroundBefore) === JSON.stringify(aroundAfter),
    'The sort moved the title, the row of headers, the total or the average'
  );

  // Every formula of a line reads its own row after the line travelled.
  for (let row = 2; row <= 6; row++) {
    await cell(page, row, 3).click();
    const bar = await formulaBarValue(page);
    const expected = `=B${row + 1}-C${row + 1}`;
    check(bar === expected, `Row ${row + 1} carries "${bar}" as its variance, not "${expected}"`);
  }

  // What the sheets show agrees with HyperFormula in Node, fed with the formulas as they are now.
  const { reference, books } = booksOf(await readSample(page));
  await checkAgainstEngine(page, reference, books);
  await openSheet(page, LEDGER);

  // One undo takes the sort back.
  await cell(page, 2, 2).click();
  await page.keyboard.press('Control+z');
  await expectNames(page, AS_IT_STANDS, 'after Undo');

  // A selection narrower than its block is refused: the cells beside it would stay where they are.
  await cell(page, 2, 0).click();
  await cell(page, 6, 0).click({ modifiers: ['Shift'] });
  await page.locator(SORT_DESC).click();
  const refusal = await page.locator('.og-notice-text').innerText();
  check(
    refusal.includes('not the whole block A1:F8'),
    `A selection of one column says "${refusal}"`
  );
  await expectNames(page, AS_IT_STANDS, 'after the refused sort');

  // The dialog sorts by two columns: the status first, the name where the status ties.
  await cell(page, 2, 3).click();
  await page.locator(SORT_OPEN).click();
  await page.locator(PANEL).waitFor({ state: 'visible' });
  await page.getByLabel('Column of level 1').selectOption('5');
  await page.getByLabel('Column of level 2').selectOption('0');
  await page.locator(`${PANEL} button[type="submit"]`).click();
  await page.locator(PANEL).waitFor({ state: 'detached' });
  await expectNames(page, BY_STATUS_AND_NAME, 'after the sort by status and name');

  // The list of a filtered column sorts the table by that column, and steps aside on its own.
  await cell(page, 2, 0).click();
  await page.locator('button[aria-label="Filter"]').click();
  await page.locator('.og-filter-button').nth(4).click();
  await page.getByRole('button', { name: 'Sort by this column, descending' }).click();
  await page.locator('.og-filter-menu').waitFor({ state: 'detached' });
  await expectNames(page, BY_VARIANCE_PERCENT, 'after the sort from the list of a column');
  await expectCells(page, [[1, 4, 'Variance (%)'], [7, 1, '$17,150.00']], 'around the sorted lines');

  // A part of the filtered table is not sorted: the rows the filter shows would stand in no
  // order of their own. The refusal names the range to take, and the rows stay.
  await cell(page, 2, 0).click();
  await cell(page, 3, 5).click({ modifiers: ['Shift'] });
  await page.locator(SORT_ASC).click();
  const partial = await page.locator('.og-notice-text').innerText();
  check(
    partial.includes('Select the whole filtered range A1:F8 and sort again'),
    `A part of the filtered table says "${partial}"`
  );
  await expectNames(page, BY_VARIANCE_PERCENT, 'after the refused sort of a part of the filtered table');

  const cells = SAMPLE.reduce((sum, sheet) => sum + sheet.rows * sheet.cols, 0);
  return `the five lines take the order of a column and keep the formulas of their own row; ${cells} cells agree with HyperFormula in Node after the sort; the title, the row of headers, the total and the average stay; Undo and a refused selection of one column leave the rows as they were; two columns and the list of a filtered column sort too; a part of the filtered table is refused and the rows stay`;
}

export const SORT_OBJECTIONS = [
  { id: 'BV-08', objection: 'A sort tears my table apart', run: sortKeepsTableWhole },
];
