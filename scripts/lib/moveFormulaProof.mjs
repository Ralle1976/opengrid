/**
 * scripts/lib/moveFormulaProof.mjs — the formulas around a move in the visual proof:
 * a total under a block follows the cells when the block is cut and pasted, and a
 * cut over a larger selection is refused with its source standing.
 */
import { check } from './harness.mjs';
import {
  cell,
  cellText,
  formulaBarValue,
  typeIntoCell,
  waitForCellClass,
  waitForCellText,
} from './grid.mjs';

// Below the sample ledger, in rows no other proof writes into.
const COL = 0;
const ROW = 15;
const TOTAL = ROW + 3;
const LANDING = ROW + 6;
const REFUSE_ROW = ROW + 10;

/** What the three cells show from `row` on; an empty cell is a dot. */
async function blockFrom(page, row) {
  return [await cellText(page, row, COL), await cellText(page, row + 1, COL), await cellText(page, row + 2, COL)]
    .map((text) => text || '.')
    .join(' ');
}

/**
 * The proof of the move's formulas. `shoot` takes the pictures; `prefix` and `stage`
 * name them. The sheet is back as it was when the proof ends.
 */
export async function moveFormulaProof(page, shoot, prefix, stage) {
  await typeIntoCell(page, ROW, COL, '1');
  await typeIntoCell(page, ROW + 1, COL, '2');
  await typeIntoCell(page, ROW + 2, COL, '3');
  await typeIntoCell(page, TOTAL, COL, '=SUM(A16:A18)');
  await waitForCellText(page, TOTAL, COL, '6');

  // Cut the three cells and paste the block six rows lower, on one clicked cell.
  await cell(page, ROW, COL).click();
  await cell(page, ROW + 2, COL).click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+x');
  await waitForCellClass(page, ROW, COL, 'is-cut-source');
  await cell(page, LANDING, COL).click();
  await page.keyboard.press('Control+v');
  await waitForCellText(page, LANDING, COL, '1');

  // The total followed the cells: it reads the landing and still comes to six.
  const total = await cellText(page, TOTAL, COL);
  check(total === '6', `${stage}: the total reads "${total}" after the move instead of 6`);
  await cell(page, TOTAL, COL).click();
  const formula = await formulaBarValue(page);
  check(formula === '=SUM(A22:A24)', `${stage}: the total reads "${formula}" instead of "=SUM(A22:A24)"`);
  const left = await blockFrom(page, ROW);
  check(left === '. . .', `${stage}: the source of the move still shows "${left}"`);
  const landed = await blockFrom(page, LANDING);
  check(landed === '1 2 3', `${stage}: the landing shows "${landed}"`);
  await shoot(page, `${prefix}move-formula`);

  // One undo puts the block and the formula back.
  await page.keyboard.press('Control+z');
  await waitForCellText(page, LANDING, COL, '');
  await cell(page, TOTAL, COL).click();
  const undone = await formulaBarValue(page);
  check(undone === '=SUM(A16:A18)', `${stage}: one undo left the total as "${undone}"`);

  // A cut lays its block down once: a larger selection is refused and the cut stands.
  await cell(page, ROW, COL).click();
  await cell(page, ROW + 2, COL).click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+x');
  await waitForCellClass(page, ROW, COL, 'is-cut-source');
  await cell(page, REFUSE_ROW, COL).click();
  await cell(page, REFUSE_ROW + 1, COL + 1).click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+v');
  const notice = page.locator('.og-notice-text');
  await notice.waitFor({ state: 'visible' });
  const said = await notice.textContent();
  check(said.includes('own size'), `${stage}: the refusal says "${said}"`);
  const kept = await blockFrom(page, ROW);
  check(kept === '1 2 3', `${stage}: the refused move left the source as "${kept}"`);
  const refused = await cellText(page, REFUSE_ROW, COL);
  check(refused === '', `${stage}: the refused move wrote "${refused}" into the selection`);
  await shoot(page, `${prefix}move-refused`);

  // The refusal is dismissed with its own button, and the cut ends with Escape.
  await page.locator('.og-notice-dismiss').click();
  await page.keyboard.press('Escape');
}
