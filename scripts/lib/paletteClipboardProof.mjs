/**
 * scripts/lib/paletteClipboardProof.mjs — the clipboard of the command palette: the copy, the
 * cut and the paste stand in the palette beside the paste special, the copy moves a formula
 * the way a copy does, the cut keeps what its formula read the way a move does, and the keys
 * come back to the sheet when a command ran.
 */
import { check } from './harness.mjs';
import { cell, cellText, formulaBarValue } from './grid.mjs';
import { PALETTE, SEARCH } from './palette.mjs';

/** Runs a command of the palette by its query, and waits until the list names it. */
async function runPaletteCommand(page, query, optionText) {
  await page.keyboard.press('Control+k');
  await page.locator(SEARCH).fill(query);
  // The key runs the option the list marks: one that is only visible can still sit there
  // without the mark, and the Enter would read an index the shortened list does not hold.
  await page
    .locator('[role="option"][aria-selected="true"]')
    .filter({ hasText: optionText })
    .first()
    .waitFor({ state: 'visible' });
  await page.keyboard.press('Enter');
}

/**
 * The proof of the palette's clipboard. `shoot` takes the picture of the open palette; the
 * `prefix` and the `stage` name it.
 */
export async function paletteClipboardProof(page, shoot, prefix, stage) {
  // The total of the planned column is a formula, `=SUM(B3:B7)`, and its copy keeps it one:
  // pasted from B8 to A12 it reads the block one row further and one column to the left.
  await cell(page, 7, 1).click();
  await page.keyboard.press('Control+c');
  await cell(page, 11, 0).click();

  // The palette names the paste on top of its list, and running it pastes.
  await page.keyboard.press('Control+k');
  await page.locator(SEARCH).fill('paste');
  await page
    .locator('[role="option"][aria-selected="true"]')
    .filter({ hasText: 'Paste' })
    .first()
    .waitFor({ state: 'visible' });
  await shoot(page, `${prefix}palette-clipboard`, PALETTE);
  await page.keyboard.press('Enter');

  await cell(page, 11, 0).click();
  const raw = await formulaBarValue(page);
  check(raw === '=SUM(A7:A11)', `${stage}: the pasted cell holds "${raw}" instead of =SUM(A7:A11)`);

  // The cut of the palette marks its source: the cell keeps its formula until a paste
  // moves it, and the move is one step the undo brings home in full.
  await runPaletteCommand(page, 'cut', 'Cut');
  const kept = await cellText(page, 11, 0);
  check(kept === '$0.00', `${stage}: the cut of the palette leaves "${kept}" instead of the kept formula`);

  await cell(page, 11, 2).click();
  await page.keyboard.press('Control+v');
  await cell(page, 11, 2).click();
  const moved = await formulaBarValue(page);
  // A move is not a copy: the formula keeps the read it had, because the cells it names
  // did not travel with it.
  check(
    moved === '=SUM(A7:A11)',
    `${stage}: the landing of the move holds "${moved}" instead of the read it kept, =SUM(A7:A11)`
  );

  await page.keyboard.press('Control+z');
  const home = await cellText(page, 11, 0);
  check(home === '$0.00', `${stage}: the undo after the move leaves "${home}" instead of the formula at home`);
  const gone = await cellText(page, 11, 2);
  check(gone === '', `${stage}: the undo after the move leaves "${gone}" standing at the landing`);
}
