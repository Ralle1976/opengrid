/**
 * scripts/lib/featureProof.mjs — the auto-filter and the rules of a sheet, met the way a user
 * meets them: the buttons in the head row, the list of a column, the note in the status bar,
 * the builder and its colour.
 */
import { check } from './harness.mjs';
import { cell } from './grid.mjs';
import { verifyVersionBadge } from './buildBadge.mjs';

/**
 * The proof of the filter and of the rules. `shoot` takes the picture of the open panels;
 * `prefix` and `stage` name them.
 */
export async function proveFeatures(page, shoot, prefix, stage) {
  await cell(page, 2, 0).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator('button[aria-label="Filter"]').click();
  await page.locator('.og-filter-button').nth(5).waitFor({ state: 'visible' });
  // The list of the status column hangs at its button and stays inside the window.
  await page.locator('.og-filter-button').nth(5).click();
  await page.locator('.og-filter-menu').waitFor({ state: 'visible' });
  const listed = await page.locator('.og-filter-menu-list span').allInnerTexts();
  check(
    ['On Budget', 'Over', 'Under Plan'].every((value) => listed.includes(value)),
    `${stage}: the list of the status column offers ${listed.join(', ')}`
  );
  // The boxes are the list: under the sort commands and the search at least three of them
  // stand in view, not a strip to scroll blindly.
  const boxesInView = await page.evaluate(() => {
    const list = document.querySelector('.og-filter-menu-list').getBoundingClientRect();
    return [...document.querySelectorAll('.og-filter-menu-list .og-filter-check')].filter((row) => {
      const box = row.getBoundingClientRect();
      return box.top >= list.top && box.bottom <= list.bottom + 0.5;
    }).length;
  });
  check(boxesInView >= 3, `${stage}: only ${boxesInView} boxes of the filter list are in view`);
  await shoot(page, `${prefix}filter-menu`, '.og-filter-menu');

  // The lines that are over budget leave the grid, and the status bar counts what is left.
  await page.getByLabel('Over', { exact: true }).click();
  const note = await page.locator('.og-filter-note').innerText();
  check(note === '6 of 7 rows shown', `${stage}: the status bar says "${note}" with one line turned away`);
  await page.keyboard.press('Escape');
  await page.locator('.og-filter-menu').waitFor({ state: 'detached' });
  const onScreen = await page.evaluate(() =>
    [...document.querySelectorAll('[role="grid"] tbody tr')].map(
      (tr) => Number(tr.getAttribute('aria-rowindex')) - 1
    )
  );
  check(!onScreen.includes(4), `${stage}: the line that is over budget is still on screen`);
  await shoot(page, `${prefix}filter-on`);

  // A rule over the planned amounts paints the lines above $4,000.
  await cell(page, 2, 1).click();
  await cell(page, 6, 1).click({ modifiers: ['Shift'] });
  await page.locator('[data-ribbon-tab="home"]').click();
  await page.locator('button[aria-label="Conditional"]').click();
  await page.locator('.og-cond-panel input').first().fill('4000');
  await page.locator('.og-cond-panel [role="radio"][aria-label="#FFF2CC"]').click();
  await page.getByRole('button', { name: 'Add rule' }).click();
  await page.locator('.og-cond-rules li').first().waitFor({ state: 'visible' });
  await shoot(page, `${prefix}conditional-rules`, '.og-cond-panel');
  await page.keyboard.press('Escape');
  await page.locator('.og-cond-panel').waitFor({ state: 'detached' });
  const colourAt = (row, col) =>
    cell(page, row, col).evaluate((el) => getComputedStyle(el).backgroundColor);
  check(
    (await colourAt(2, 1)) === 'rgb(255, 242, 204)',
    `${stage}: the rule did not paint the line with $4,200 planned`
  );
  check(
    (await colourAt(6, 1)) !== 'rgb(255, 242, 204)',
    `${stage}: the rule painted the line with $1,400 planned`
  );
  await shoot(page, `${prefix}conditional-on`);
}
