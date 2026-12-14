/**
 * scripts/lib/keyboardObjections.mjs — what a buyer fears of the keyboard and of the money in
 * a file: that the keys do nothing, that the cursor gets lost, and that the sheet is written
 * in the wrong currency. Each objection is refuted against the built app.
 */
import { check } from './harness.mjs';
import { activeCell, cell, cellText } from './grid.mjs';
import { downloadFromClick, zipEntry } from './downloads.mjs';
import { LEDGER_TOTAL } from './sample.mjs';
import { chooseLanguage, exportAs } from './topBar.mjs';

const NAME_BOX = '.og-cell-badge';
const SORT_PANEL = '.og-sort-panel';

/** The cell the cursor stands on, as the name box names it. */
const named = (page) => page.locator(NAME_BOX).inputValue();

/** The cursor on a cell of the ledger, read from the grid itself. */
const cursorAt = async (page, row, col) => {
  const cursor = await activeCell(page);
  check(
    cursor?.row === row && cursor?.col === col,
    `The cursor stands on ${JSON.stringify(cursor)} instead of row ${row + 1}, column ${col + 1}`
  );
};

/**
 * BV-09: the keys take the cursor where a spreadsheet takes it, and a German sheet is
 * written in euros.
 */
async function keysAndMoney(page) {
  await page.waitForSelector(LEDGER_TOTAL);

  // Ctrl with an arrow jumps to the end of the block of data. The ledger holds a title,
  // a row of headers, five lines of data and a total: the block under A1 runs to A8.
  await cell(page, 0, 0).click();
  await page.keyboard.press('Control+ArrowDown');
  await cursorAt(page, 7, 0);
  check((await named(page)) === 'A8', `The name box reads "${await named(page)}" after the jump`);

  // The block ends there, so the next jump takes the next cell that holds something: A10
  // holds the average, A9 is empty.
  await page.keyboard.press('Control+ArrowDown');
  await cursorAt(page, 9, 0);
  await page.keyboard.press('Control+ArrowUp');
  await cursorAt(page, 7, 0);

  // Ctrl with A takes the block first, then the whole sheet on a second press.
  await page.keyboard.press('Control+a');
  check(
    (await named(page)) === 'A1:F8',
    `First Ctrl+A selected "${await named(page)}" instead of the block A1:F8`
  );
  await page.keyboard.press('Control+a');
  check(
    (await named(page)) === 'A1:P50',
    `Second Ctrl+A selected "${await named(page)}" instead of the whole sheet`
  );

  // The chord of the sort opens the sort dialog on the block around the cursor.
  await cell(page, 2, 0).click();
  await page.keyboard.press('Control+Alt+s');
  await page.locator(SORT_PANEL).waitFor({ state: 'visible' });
  const range = await page.locator(`${SORT_PANEL} .og-sort-range`).inputValue();
  check(range === 'A1:F8', `The sort dialog opened on "${range}" instead of the block A1:F8`);
  await page.keyboard.press('Escape');
  await page.locator(SORT_PANEL).waitFor({ state: 'detached' });

  // A refusal waits for an answer, and Escape gives it.
  await cell(page, 2, 0).click();
  await cell(page, 6, 0).click({ modifiers: ['Shift'] });
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator('button[aria-label="Sort descending"]').click();
  const refusal = await page.locator('.og-notice-text').innerText();
  check(refusal.includes('not the whole block A1:F8'), `A selection of one column says "${refusal}"`);
  await page.keyboard.press('Escape');
  check(
    (await page.locator('.og-notice').count()) === 0,
    'The refusal is still on the screen after Escape'
  );

  // The money of the sheet follows the language of the interface: a German sheet is
  // written in euros, and the file says so.
  await chooseLanguage(page, 'de');
  await page.waitForSelector('html[lang="de"]');
  const germanAmount = await cellText(page, 2, 1);
  check(
    germanAmount.includes('€'),
    `The planned amount reads "${germanAmount}" instead of an amount in euros`
  );

  const xlsx = await downloadFromClick(page, () => exportAs(page, 'xlsx'));
  const styles = zipEntry(xlsx.bytes, 'xl/styles.xml');
  check(
    styles?.includes('€'),
    'The .xlsx of a German sheet carries no euro: the currency of the file is not the currency of the screen'
  );
  const ods = await downloadFromClick(page, () => exportAs(page, 'ods'));
  const content = zipEntry(ods.bytes, 'content.xml');
  check(
    content?.includes('office:currency="EUR"'),
    'The .ods of a German sheet carries no euro: the currency of the file is not the currency of the screen'
  );

  // English is English: the same sheet is written in dollars.
  await chooseLanguage(page, 'en');
  await page.waitForSelector('html[lang="en"]');
  const english = await downloadFromClick(page, () => exportAs(page, 'xlsx'));
  const englishStyles = zipEntry(english.bytes, 'xl/styles.xml');
  check(
    englishStyles?.includes('formatCode="$#,##0.00"'),
    'The .xlsx of an English sheet does not carry dollars'
  );

  return 'Ctrl with an arrow jumps to the end of the block of data and to the next cell that holds something; Ctrl+A takes the whole sheet; the chord of the sort opens the sort dialog on the block; Escape ends a refusal; a German sheet shows euros and is written in euros, an English one in dollars';
}

export const KEYBOARD_OBJECTIONS = [
  { id: 'BV-09', objection: 'The keys do nothing and the file says the wrong money', run: keysAndMoney },
];
