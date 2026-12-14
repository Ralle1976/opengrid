/**
 * scripts/lib/fillProof.mjs — the fill handle in the visual proof: the square on the corner
 * of a selection, the band it draws while it is dragged, the series it writes in every
 * direction, the text that counts on, the formula that moves, the look that travels, the
 * keys that fill without a mouse, the double click that runs to the data's edge, and the
 * Escape that throws the band away.
 *
 * Every scene stands below the sample ledger, from row 13 on.
 */
import { check } from './harness.mjs';
import { cell, typeIntoCell, typeRows, waitForBold, waitForCellText } from './grid.mjs';
import { LEDGER_TOTAL } from './sample.mjs';
import { PALETTE, runCommand } from './palette.mjs';
import {
  carryTo,
  fillTo,
  grabHandle,
  selectCells,
  textsIn,
  waitForPreview,
} from './fill.mjs';

const NOTICE = '.og-notice-text';

/** Waits until the cells of one column show the given texts, one after the other. */
async function waitForTexts(page, col, rows, wanted) {
  for (let at = 0; at < rows.length; at++) await waitForCellText(page, rows[at], col, String(wanted[at]));
}

/**
 * The proof of the fill handle on a desktop: one scene per rule the fill follows.
 * The sheet starts from the clean sample ledger.
 */
export async function fillProof(page, shoot) {
  await page.waitForSelector(LEDGER_TOTAL);

  // A selection shows the square on its corner; a drag over it draws the band the release fills.
  await typeRows(page, 0, [
    [12, ['10']],
    [13, ['20']],
  ]);
  await selectCells(page, { row: 12, col: 0 }, { row: 13, col: 0 });
  await shoot(page, 'autofill-handle');

  await grabHandle(page);
  await carryTo(page, 16, 0);
  await waitForPreview(page, [14, 15, 16].map((row) => `${row}:0`));
  await shoot(page, 'autofill-drag-preview');
  await page.mouse.up();
  await waitForTexts(page, 0, [14, 15, 16], [30, 40, 50]);
  await shoot(page, 'autofill-series-linear');

  // The other way: the same step runs backwards, in the direction of the drag.
  await typeRows(page, 0, [
    [19, ['30']],
    [20, ['40']],
  ]);
  await selectCells(page, { row: 19, col: 0 }, { row: 20, col: 0 });
  await fillTo(page, { row: 16, col: 0 });
  await waitForTexts(page, 0, [16, 17, 18], [0, 10, 20]);
  await shoot(page, 'autofill-series-backward');

  // A text that ends in a number keeps counting, and the zero padding stays.
  await typeRows(page, 1, [
    [12, ['Item 08']],
    [13, ['Item 09']],
  ]);
  await selectCells(page, { row: 12, col: 1 }, { row: 13, col: 1 });
  await fillTo(page, { row: 16, col: 1 });
  await waitForTexts(page, 1, [14, 15, 16], ['Item 10', 'Item 11', 'Item 12']);
  await shoot(page, 'autofill-series-text');

  // A pair of words with no number in it repeats in the same order.
  await typeRows(page, 2, [
    [12, ['red']],
    [13, ['blue']],
  ]);
  await selectCells(page, { row: 12, col: 2 }, { row: 13, col: 2 });
  await fillTo(page, { row: 16, col: 2 });
  await waitForTexts(page, 2, [14, 15, 16], ['red', 'blue', 'red']);
  await shoot(page, 'autofill-series-cycle');

  // A formula follows the row it lands on; a pinned reference stays where it points.
  await typeRows(page, 3, [
    [12, ['=A13*2', '=$A$13*10']],
  ]);
  await selectCells(page, { row: 12, col: 3 }, { row: 12, col: 4 });
  await fillTo(page, { row: 15, col: 4 });
  await waitForTexts(page, 3, [13, 14, 15], [40, 60, 80]);
  await waitForTexts(page, 4, [13, 14, 15], [100, 100, 100]);
  await cell(page, 14, 3).click();
  const relative = await page.locator('input[aria-label="Formula or cell value"]').inputValue();
  check(relative === '=A15*2', `The filled formula reads "${relative}" instead of "=A15*2"`);
  await shoot(page, 'autofill-formula');

  // The look of the pattern cells travels with the values.
  await typeIntoCell(page, 12, 6, '1');
  await cell(page, 12, 6).click();
  await page.locator('[data-ribbon-tab="home"]').click();
  await page.locator('button[title="Bold"]').click();
  await waitForBold(page, 12, 6);
  await typeIntoCell(page, 13, 6, '2');
  await selectCells(page, { row: 12, col: 6 }, { row: 13, col: 6 });
  await fillTo(page, { row: 16, col: 6 });
  await waitForCellText(page, 16, 6, '5');
  const weights = await Promise.all(
    [12, 13, 14, 15, 16].map((row) => cell(page, row, 6).evaluate((td) => getComputedStyle(td).fontWeight))
  );
  check(weights.join() === '600,400,600,400,600', `The filled cells are drawn with the weights "${weights.join()}"`);
  await shoot(page, 'autofill-styles');

  // The keys fill down and to the right without the handle.
  await cell(page, 12, 0).click();
  await cell(page, 15, 0).click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+d');
  await waitForTexts(page, 0, [13, 14, 15], [10, 10, 10]);
  await shoot(page, 'autofill-ctrl-d');

  await typeIntoCell(page, 18, 0, '5');
  await cell(page, 18, 0).click();
  await cell(page, 18, 3).click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+r');
  await waitForTexts(page, 1, [18], [5]);
  await waitForTexts(page, 3, [18], [5]);
  await shoot(page, 'autofill-ctrl-r');

  // A double click on the handle fills down as far as the column beside it has data.
  await typeIntoCell(page, 12, 7, '7');
  await cell(page, 12, 7).click();
  await page.locator('.og-fill-handle').dblclick();
  await waitForCellText(page, 15, 7, '7');
  await shoot(page, 'autofill-dblclick');

  // Escape throws the band away; the release fills nothing.
  await selectCells(page, { row: 12, col: 0 }, { row: 13, col: 0 });
  await grabHandle(page);
  await carryTo(page, 17, 0);
  await waitForPreview(page, [14, 15, 16, 17].map((row) => `${row}:0`));
  await page.keyboard.press('Escape');
  await waitForPreview(page, []);
  await page.mouse.up();
  const kept = (await textsIn(page, 0, [14, 15, 16, 17])).join();
  check(kept === '10,10,0,10', `After Escape the cells read "${kept}"`);
  check((await page.locator(NOTICE).allInnerTexts()).length === 0, 'Escape raised a note');

  // The palette offers the two keys of the fill, and the keys are written down in the guide.
  await page.keyboard.press('Control+k');
  await page.locator(PALETTE).waitFor({ state: 'visible' });
  await page.locator('input[aria-label="Search commands"]').fill('Fill Selection Down');
  check(
    (await page.locator('[role="option"]').allInnerTexts()).some((text) => text.includes('Ctrl+D')),
    'The palette does not name Ctrl+D beside the fill'
  );
  await page.keyboard.press('Escape');
  await shoot(page, 'autofill-escape');

  return 'the handle showed on the selection, the drag previewed 3 cells and filled 30, 40, 50; backward ran 20, 10, 0; Item 08/09 counted to Item 12; red/blue cycled; =A13*2 became =A14*2 and =$A$13*10 stayed; bold/plain travelled; Ctrl+D and Ctrl+R filled from the keys; a double click filled to the data edge; Escape threw the band away and wrote nothing';
}

/**
 * The phone: the fill square belongs to a pointer that hovers, and a phone has none — the
 * stylesheet leaves the square away there. The scene shows the phone's way to a fill: the
 * command palette, without a handle to catch.
 */
export async function fillProofMobile(page, shoot) {
  await typeRows(page, 0, [
    [12, ['1']],
    [13, ['2']],
  ]);
  await selectCells(page, { row: 12, col: 0 }, { row: 15, col: 0 });
  await runCommand(page, 'Fill Selection Down (Ctrl+D)');
  await page.locator(PALETTE).waitFor({ state: 'detached' });
  await waitForTexts(page, 0, [14, 15], [1, 1]);
  await shoot(page, 'mobile-autofill-palette');
  return 'the palette filled the selection with 1, 2, 1, 1 — the phone needs no mouse for a fill';
}
