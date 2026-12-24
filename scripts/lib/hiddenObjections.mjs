/**
 * scripts/lib/hiddenObjections.mjs — what a buyer fears of taking rows and columns out of view by
 * hand: that the content is gone for good, that the cursor lands in a hole, and that the undo
 * does not put the sheet back. Each objection is refuted against the built app.
 */
import { check } from './harness.mjs';
import { cell, cellText, placed } from './grid.mjs';
import { LEDGER_TOTAL } from './sample.mjs';

const COL_HEAD = '.og-col-header';
const NAME_BOX = '.og-cell-badge';
const CONTEXT_ITEM = '.og-context-item';
const MARKER = '.og-unhide-marker';

/** The cell the cursor stands on, as the name box names it. */
const named = (page) => page.locator(NAME_BOX).inputValue();

/**
 * BV-11: hiding a column or a row by hand takes it out of the view, the cursor steps over
 * it, the marker on the head in front of it brings it back with its content, and one undo
 * takes the hiding back.
 */
async function hiddenByHand(page) {
  await page.waitForSelector(LEDGER_TOTAL);

  // The content of B3 is the reference the hiding has to keep.
  const before = await cellText(page, 2, 1);
  check(before !== '', 'The sample cell B3 is empty, so the hiding proves nothing');

  // A right click on the head of column B hides it: its head and its cells leave the view.
  await page.locator(COL_HEAD).nth(1).click({ button: 'right' });
  await page.locator(CONTEXT_ITEM, { hasText: /^Hide Columns$/ }).click();
  check(
    (await page.locator(COL_HEAD).count()) === 15,
    `Column B is still in the view: ${await page.locator(COL_HEAD).count()} column heads`
  );
  check(
    (await page.locator('[role="grid"] tbody tr[aria-rowindex="3"] [role="gridcell"]').count()) === 15,
    'The cells of column B are still rendered in a data row'
  );

  // The cursor steps over the hidden column: from A3 a right arrow lands on C3.
  await cell(page, 2, 0).click();
  await page.keyboard.press('ArrowRight');
  check(
    (await named(page)) === 'C3',
    `After the right arrow the cursor stands on "${await named(page)}" instead of C3, so it rested inside the hidden column`
  );
  // The cell carries the sheet's third column; the view counts the cells it renders, and B is not among them.
  const place = await placed(page);
  check(
    place === 1,
    place === -1
      ? 'The grid shows no active cell to count'
      : `The cursor on C3 is not the second cell of its row as the view counts it, but the ${place + 1}.`
  );

  // The marker on the head in front of the hidden run brings column B back, content included.
  const marker = page.locator(`${COL_HEAD} ${MARKER}`);
  check((await marker.count()) === 1, `The column head carries ${await marker.count()} unhide markers instead of one`);
  await marker.click();
  check((await page.locator(COL_HEAD).count()) === 16, 'The marker did not bring column B back into the view');
  check((await cellText(page, 2, 1)) === before, 'The content of B3 did not survive the hiding');

  // The same for a row: the head of row 4 hides it, the marker of row 3 brings it back.
  await page.locator('[role="grid"] tbody tr[aria-rowindex="4"] th').click({ button: 'right' });
  await page.locator(CONTEXT_ITEM, { hasText: /^Hide Rows$/ }).click();
  check(
    (await page.locator('[role="grid"] tbody tr[aria-rowindex="4"]').count()) === 0,
    'Row 4 is still rendered after it was hidden'
  );
  const rowMarker = page.locator('[role="grid"] tbody tr[aria-rowindex="3"] th').locator(MARKER);
  check((await rowMarker.count()) === 1, 'The row above the hidden one carries no unhide marker');
  await rowMarker.click();
  check(
    (await page.locator('[role="grid"] tbody tr[aria-rowindex="4"]').count()) === 1,
    'The row marker did not bring row 4 back into the view'
  );

  // One undo takes a hiding back: B goes away and the undo brings it back.
  await page.locator(COL_HEAD).nth(1).click({ button: 'right' });
  await page.locator(CONTEXT_ITEM, { hasText: /^Hide Columns$/ }).click();
  await page.keyboard.press('Control+z');
  check((await page.locator(COL_HEAD).count()) === 16, 'One undo did not take the hiding of column B back');
  check((await cellText(page, 2, 1)) === before, 'The undo left B3 with the wrong content');

  // A run that begins at the first row has no head in front of it: the marker that brings
  // it back hangs on the head behind it.
  await page.locator('[role="grid"] tbody tr[aria-rowindex="1"] th').click({ button: 'right' });
  await page.locator(CONTEXT_ITEM, { hasText: /^Hide Rows$/ }).click();
  check(
    (await page.locator('[role="grid"] tbody tr[aria-rowindex="1"]').count()) === 0,
    'Row 1 is still rendered after it was hidden'
  );
  const leading = page
    .locator('[role="grid"] tbody tr[aria-rowindex="2"] th')
    .locator(`${MARKER}.is-leading`);
  check(
    (await leading.count()) === 1,
    'The head behind the hidden first row carries no marker that points back at it'
  );
  await leading.click();
  check(
    (await page.locator('[role="grid"] tbody tr[aria-rowindex="1"]').count()) === 1,
    'The marker behind the hidden first row did not bring it back'
  );

  // Two runs apart: the entry of the menu shows the run beside the head it was opened
  // over, and leaves the other run hidden.
  await page.locator('[role="grid"] tbody tr[aria-rowindex="1"] th').click({ button: 'right' });
  await page.locator(CONTEXT_ITEM, { hasText: /^Hide Rows$/ }).click();
  await page.locator('[role="grid"] tbody tr[aria-rowindex="6"] th').click({ button: 'right' });
  await page.locator(CONTEXT_ITEM, { hasText: /^Hide Rows$/ }).click();
  check(
    (await page.locator('[role="grid"] tbody tr[aria-rowindex="6"]').count()) === 0,
    'Row 6 is still rendered after it was hidden'
  );
  await page.locator('[role="grid"] tbody tr[aria-rowindex="2"] th').click({ button: 'right' });
  await page.locator(CONTEXT_ITEM, { hasText: /^Unhide Rows$/ }).click();
  check(
    (await page.locator('[role="grid"] tbody tr[aria-rowindex="1"]').count()) === 1,
    'The menu of row 2 did not bring row 1 back'
  );
  check(
    (await page.locator('[role="grid"] tbody tr[aria-rowindex="6"]').count()) === 0,
    'The menu of row 2 brought row 6 back as well, although it stands nowhere near it'
  );
  await page.locator('[role="grid"] tbody tr[aria-rowindex="5"] th').click({ button: 'right' });
  await page.locator(CONTEXT_ITEM, { hasText: /^Unhide Rows$/ }).click();
  check(
    (await page.locator('[role="grid"] tbody tr[aria-rowindex="6"]').count()) === 1,
    'The menu of row 5 did not bring row 6 back'
  );

  // A row the filter takes out carries no marker: it comes back through the filter, and a
  // marker that did nothing would be a lie.
  await cell(page, 2, 0).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator('button[aria-label="Filter"]').click();
  await page.locator('.og-filter-button').nth(5).waitFor({ state: 'visible' });
  await page.locator('.og-filter-button').nth(5).click();
  await page.locator('.og-filter-menu').waitFor({ state: 'visible' });
  await page.getByLabel('Over', { exact: true }).click();
  await page.keyboard.press('Escape');
  await page.locator('.og-filter-menu').waitFor({ state: 'detached' });
  const filterMarkers = await page.locator(`[role="grid"] tbody tr th ${MARKER}`).count();
  check(
    filterMarkers === 0,
    `A row the filter hides carries ${filterMarkers} unhide markers, although the filter is what brings it back`
  );
  await page.locator('button[aria-label="Filter"]').click();

  return 'hiding a column or a row by hand takes it out of the view, the cursor steps over it, the marker beside the run brings it back with its content — the head in front of it, or the one behind a run that starts at the first row — the menu shows the run next to its head and no other, a row the filter hides carries no marker, and one undo takes the hiding back';
}

export const HIDDEN_OBJECTIONS = [
  { id: 'BV-11', objection: 'Hiding rows and columns by hand loses content and the cursor', run: hiddenByHand },
];
