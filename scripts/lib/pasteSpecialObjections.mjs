/**
 * scripts/lib/pasteSpecialObjections.mjs — what a buyer fears of the paste special: that a copy
 * cannot be told apart from a plain paste, that the values of a formula come along as the
 * formula, that the mirror does nothing, and that a paste cannot be taken back.
 */
import { check } from './harness.mjs';
import { cell, cellText, formulaBarValue } from './grid.mjs';

const PANEL = '.og-paste-panel';

/** The choice of the dialog, by its name in the interface. */
const choice = (panel, value) => panel.locator(`input[type="radio"][value="${value}"]`);

/**
 * BV-10: the paste special writes what the user asks for, and one undo takes it back.
 */
async function pasteSpecialWorks(page) {
  await page.waitForSelector('[role="grid"]');

  // The chord of the paste special opens its dialog, and the dialog is a real one.
  await cell(page, 2, 3).click();
  await page.keyboard.press('Control+c');
  await cell(page, 11, 1).click();
  await page.keyboard.press('Control+Alt+v');
  const panel = page.locator(PANEL);
  await panel.waitFor({ state: 'visible' });
  check(
    (await panel.getAttribute('role')) !== null,
    'The paste special is not a dialog of its own'
  );

  // The values only: what the formula `=B3-C3` has come to, and not the formula.
  await choice(panel, 'values').click();
  await panel.locator('button[type="submit"]').click();
  await panel.waitFor({ state: 'detached' });
  check(
    (await cellText(page, 11, 1)) === '250',
    `The values of a formula do not land: the cell shows "${await cellText(page, 11, 1)}"`
  );
  await cell(page, 11, 1).click();
  const raw = await formulaBarValue(page);
  check(raw === '250', `The cell holds "${raw}" instead of the value of the formula`);

  // One undo takes the whole paste special back.
  await page.keyboard.press('Control+z');
  check(
    (await cellText(page, 11, 1)) === '',
    `After Undo the pasted cell still shows "${await cellText(page, 11, 1)}"`
  );

  // The mirror: a column becomes a row. The two names of the first two lines stood in a
  // column of two cells; after the mirror they stand side by side in A13 and B13.
  await cell(page, 2, 0).click();
  await cell(page, 3, 0).click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+c');
  await cell(page, 12, 0).click();
  await page.keyboard.press('Control+Alt+v');
  await panel.waitFor({ state: 'visible' });
  await panel.locator('input[type="checkbox"]').click();
  await panel.locator('button[type="submit"]').click();
  await panel.waitFor({ state: 'detached' });
  check(
    (await cellText(page, 12, 0)) === 'Infrastructure & Hosting',
    `The mirror writes "${await cellText(page, 12, 0)}" into the first cell of the row`
  );
  check(
    (await cellText(page, 12, 1)) === 'Software Licenses',
    `The mirror writes "${await cellText(page, 12, 1)}" into the second cell of the row`
  );
  check(
    (await cellText(page, 13, 0)) === '',
    `The mirror wrote "${await cellText(page, 13, 0)}" below the row it belongs to`
  );

  return 'the chord opens the paste special; the values of a formula land as the value and not as the formula; one undo takes the paste back; the mirror turns a row into a column';
}

export const PASTE_SPECIAL_OBJECTIONS = [
  {
    id: 'BV-10',
    objection: 'A copy cannot be told apart from a plain paste, and a paste cannot be taken back',
    run: pasteSpecialWorks,
  },
];
