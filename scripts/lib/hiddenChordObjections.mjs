/**
 * scripts/lib/hiddenChordObjections.mjs — what a buyer fears of the keyboard and of the hiding:
 * that rows and columns can only be taken out of view with the mouse, that a chord takes a row
 * away that nobody can bring back, and that a chord does something silent when there is nothing
 * to do. Each objection is refuted against the built app.
 */
import { check } from './harness.mjs';
import { cell, cellText } from './grid.mjs';
import { runCommand } from './palette.mjs';
import { LEDGER_TOTAL } from './sample.mjs';

const COL_HEAD = '.og-col-header';
const NAME_BOX = '.og-cell-badge';
const NOTICE = '.og-notice-text';

/** The cell the cursor stands on, as the name box names it. */
const named = (page) => page.locator(NAME_BOX).inputValue();

/** The sheet rows that are still rendered. */
const renderedRows = (page) =>
  page.locator('[role="grid"] tbody tr').evaluateAll((rows) =>
    rows.map((row) => Number(row.getAttribute('aria-rowindex')) - 1)
  );

/**
 * BV-13: the chords take the rows and the columns of the selection out of view and bring them
 * back, the palette does the same without a key, and a chord that has nothing to do says so.
 */
async function chordsHideAndUnhide(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  const before = await cellText(page, 2, 1);
  check(before !== '', 'The sample cell B3 is empty, so the hiding proves nothing');

  // The row of the cursor leaves the view; the cursor does not stay inside it.
  await cell(page, 2, 0).click();
  await page.keyboard.press('Control+Alt+h');
  let rows = await renderedRows(page);
  check(!rows.includes(2), `The chord did not hide row 3: ${rows.join(', ')}`);
  check(
    (await named(page)) === 'A2',
    `The cursor stands on "${await named(page)}" inside the hidden row instead of A2`
  );

  // The chord with Shift brings it back with its content.
  await page.keyboard.press('Control+Alt+Shift+h');
  rows = await renderedRows(page);
  check(rows.includes(2), `The chord with Shift did not bring row 3 back: ${rows.join(', ')}`);
  check((await cellText(page, 2, 1)) === before, 'The content of B3 did not survive the hiding');

  // A selection of several rows goes out of view as a whole.
  await cell(page, 3, 0).click();
  await cell(page, 5, 0).click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+Alt+h');
  rows = await renderedRows(page);
  check(
    !rows.includes(3) && !rows.includes(4) && !rows.includes(5),
    `The chord hid ${rows.join(', ')} instead of the three rows of the selection`
  );

  // The palette brings every hidden row back, wherever it stands.
  await runCommand(page, 'Show Every Row Hidden by Hand');
  rows = await renderedRows(page);
  check(
    rows.includes(3) && rows.includes(4) && rows.includes(5),
    `The palette left rows hidden: ${rows.join(', ')}`
  );

  // The column of the cursor leaves the view and comes back the same way.
  const heads = await page.locator(COL_HEAD).count();
  await cell(page, 2, 1).click();
  await page.keyboard.press('Control+Alt+j');
  check(
    (await page.locator(COL_HEAD).count()) === heads - 1,
    `The chord left ${await page.locator(COL_HEAD).count()} column heads instead of ${heads - 1}`
  );
  check(
    (await named(page)) === 'A3',
    `The cursor stands on "${await named(page)}" inside the hidden column instead of A3`
  );
  await page.keyboard.press('Control+Alt+Shift+j');
  check(
    (await page.locator(COL_HEAD).count()) === heads,
    'The chord with Shift did not bring column B back'
  );
  check((await cellText(page, 2, 1)) === before, 'The content of B3 did not survive the hiding of the column');

  // A chord with nothing to do says so instead of changing the sheet in silence.
  await cell(page, 2, 0).click();
  await page.keyboard.press('Control+Alt+Shift+h');
  check(
    (await page.locator(NOTICE).innerText()) === 'No row hidden by hand touches the selection.',
    `The chord with nothing to do said "${await page.locator(NOTICE).innerText()}"`
  );
  await page.keyboard.press('Escape');

  // The palette reaches the same hiding without a key.
  await runCommand(page, 'Hide the Rows of the Selection');
  rows = await renderedRows(page);
  check(!rows.includes(2), `The palette did not hide row 3: ${rows.join(', ')}`);
  await runCommand(page, 'Show the Hidden Rows the Selection Touches');
  rows = await renderedRows(page);
  check(rows.includes(2), `The palette did not bring row 3 back: ${rows.join(', ')}`);

  return 'the chords Ctrl+Alt+H / Ctrl+Alt+Shift+H and Ctrl+Alt+J / Ctrl+Alt+Shift+J take the rows and the columns of the selection out of view and bring them back with their content, the cursor leaves a hidden row and column, the palette does the same without a key, and a chord with nothing to do says so';
}

export const HIDDEN_CHORD_OBJECTIONS = [
  {
    id: 'BV-13',
    objection: 'Rows and columns can only be hidden with the mouse',
    run: chordsHideAndUnhide,
  },
];
