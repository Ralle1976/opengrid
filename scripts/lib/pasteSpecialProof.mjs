/**
 * scripts/lib/pasteSpecialProof.mjs — the paste special of the visual proof: the dialog that asks
 * what of a copy is written, the values of a formula instead of the formula, and the undo that
 * puts them back.
 */
import { check } from './harness.mjs';
import { cell, cellText, formulaBarValue } from './grid.mjs';

const PANEL = '.og-paste-panel';

/**
 * The proof of the paste special. `shoot` takes the picture of the open dialog; `prefix` and
 * `stage` name it.
 */
export async function pasteSpecialProof(page, shoot, prefix, stage) {
  // The variance of the first line is a formula, `=B3-C3`, and comes to 250.
  await cell(page, 2, 3).click();
  await page.keyboard.press('Control+c');
  // The target is an empty cell of the sheet, so the value is plainly visible.
  await cell(page, 11, 1).click({ button: 'right' });
  await page.locator('.og-context-item', { hasText: 'Paste Special' }).click();
  const panel = page.locator(PANEL);
  await panel.waitFor({ state: 'visible' });
  await shoot(page, `${prefix}paste-special`, PANEL);

  // The values only: what the formula has come to, and not the formula.
  await panel.locator('input[type="radio"][value="values"]').click();
  await panel.locator('button[type="submit"]').click();
  await panel.waitFor({ state: 'detached' });
  const shown = await cellText(page, 11, 1);
  check(shown === '250', `${stage}: the pasted value shows "${shown}" instead of 250`);
  await cell(page, 11, 1).click();
  const raw = await formulaBarValue(page);
  check(raw === '250', `${stage}: the pasted cell holds "${raw}" instead of the value 250`);
  await shoot(page, `${prefix}paste-special-done`);

  // One undo takes the whole paste special back.
  await page.keyboard.press('Control+z');
  const undone = await cellText(page, 11, 1);
  check(undone === '', `${stage}: after Undo the pasted cell shows "${undone}" instead of nothing`);
}
