/**
 * scripts/lib/hiddenProof.mjs — the manual hiding of the visual proof: a column and a row out of
 * the view, the marker on the head in front of them, and the view that is whole again.
 */
import { check } from './harness.mjs';
import { cellText } from './grid.mjs';

const COL_HEAD = '.og-col-header';
const CONTEXT_ITEM = '.og-context-item';
const MARKER = '.og-unhide-marker';

/**
 * The proof of hiding by hand. `shoot` takes the pictures; `prefix` and `stage` name them. The
 * sheet it works on is the clean sample the caller loads before it.
 */
export async function hiddenProof(page, shoot, prefix, stage) {
  // The content of B3 is the reference the hiding has to keep.
  const before = await cellText(page, 2, 1);

  // Column B leaves the view; the head of column A carries the marker that brings it back.
  await page.locator(COL_HEAD).nth(1).click({ button: 'right' });
  await page.locator(CONTEXT_ITEM, { hasText: /^Hide Columns$/ }).click();
  check(
    (await page.locator(COL_HEAD).count()) === 15,
    `${stage}: hiding column B left ${await page.locator(COL_HEAD).count()} heads instead of 15`
  );
  check(
    (await page.locator(`${COL_HEAD} ${MARKER}`).count()) === 1,
    `${stage}: no unhide marker on the head in front of the hidden column`
  );
  await shoot(page, `${prefix}hidden-column`);

  // Row 3 leaves the view as well; the row above it carries the marker.
  await page.locator('[role="grid"] tbody tr[aria-rowindex="3"] th').click({ button: 'right' });
  await page.locator(CONTEXT_ITEM, { hasText: /^Hide Rows$/ }).click();
  check(
    (await page.locator('[role="grid"] tbody tr[aria-rowindex="3"]').count()) === 0,
    `${stage}: row 3 is still rendered after it was hidden`
  );
  await shoot(page, `${prefix}hidden-rows`);

  // The two markers bring the column and the row back, content included.
  await page.locator(`${COL_HEAD} ${MARKER}`).click();
  await page.locator('[role="grid"] tbody tr[aria-rowindex="2"] th').locator(MARKER).click();
  check((await page.locator(COL_HEAD).count()) === 16, `${stage}: the marker did not bring column B back`);
  check(
    (await page.locator('[role="grid"] tbody tr[aria-rowindex="3"]').count()) === 1,
    `${stage}: the marker did not bring row 3 back`
  );
  check((await cellText(page, 2, 1)) === before, `${stage}: the content of B3 did not survive the hiding`);
  await shoot(page, `${prefix}unhidden`);

  // A run that begins at the first row: its marker hangs on the head behind it.
  await page.locator('[role="grid"] tbody tr[aria-rowindex="1"] th').click({ button: 'right' });
  await page.locator(CONTEXT_ITEM, { hasText: /^Hide Rows$/ }).click();
  check(
    (await page.locator('[role="grid"] tbody tr[aria-rowindex="2"] th').locator(`${MARKER}.is-leading`).count()) === 1,
    `${stage}: no marker on the head behind the hidden first row`
  );
  await shoot(page, `${prefix}hidden-leading-row`);
  await page
    .locator('[role="grid"] tbody tr[aria-rowindex="2"] th')
    .locator(`${MARKER}.is-leading`)
    .click();
  check(
    (await page.locator('[role="grid"] tbody tr[aria-rowindex="1"]').count()) === 1,
    `${stage}: the marker behind the hidden first row did not bring it back`
  );
}
