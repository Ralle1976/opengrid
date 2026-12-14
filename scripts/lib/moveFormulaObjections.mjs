/**
 * scripts/lib/moveFormulaObjections.mjs — what a buyer fears of a move: that a formula
 * beside the moved block keeps reading the cells that were emptied, and that a cut over
 * a larger selection writes the same cells twice and empties them once.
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
import { LEDGER_TOTAL } from './sample.mjs';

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
 * BV-18: the formulas around a move follow the cells that left, the move is one step
 * of the history, and a cut lays its block down once - a larger selection is refused
 * with the cut standing.
 */
async function moveFormulasStay(page) {
  await page.waitForSelector(LEDGER_TOTAL);

  await typeIntoCell(page, ROW, COL, '10');
  await typeIntoCell(page, ROW + 1, COL, '20');
  await typeIntoCell(page, ROW + 2, COL, '30');
  await typeIntoCell(page, TOTAL, COL, '=SUM(A16:A18)');
  await waitForCellText(page, TOTAL, COL, '60');

  // Cut the block and paste it six rows lower, on a single clicked cell.
  await cell(page, ROW, COL).click();
  await cell(page, ROW + 2, COL).click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+x');
  await waitForCellClass(page, ROW, COL, 'is-cut-source');
  await cell(page, LANDING, COL).click();
  await page.keyboard.press('Control+v');
  await waitForCellText(page, LANDING, COL, '10');

  const total = await cellText(page, TOTAL, COL);
  check(total === '60', `the total reads "${total}" after the move instead of 60`);
  await cell(page, TOTAL, COL).click();
  const formula = await formulaBarValue(page);
  check(formula === '=SUM(A22:A24)', `the total reads "${formula}" instead of "=SUM(A22:A24)"`);
  const source = await blockFrom(page, ROW);
  check(source === '. . .', `the source of the move still shows "${source}"`);
  const landed = await blockFrom(page, LANDING);
  check(landed === '10 20 30', `the landing shows "${landed}"`);

  // One undo takes the whole move back, formula and cells alike.
  await page.keyboard.press('Control+z');
  await waitForCellText(page, LANDING, COL, '');
  await cell(page, TOTAL, COL).click();
  const undone = await formulaBarValue(page);
  check(undone === '=SUM(A16:A18)', `one undo left the total as "${undone}"`);
  const home = await blockFrom(page, ROW);
  check(home === '10 20 30', `one undo left the source as "${home}"`);

  // A cut lays its block down once: a selection twice as wide is refused, and nothing
  // is written twice or emptied.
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
  check(said.includes('own size'), `the refusal says "${said}" instead of naming the size`);
  const kept = await blockFrom(page, ROW);
  check(kept === '10 20 30', `the refused move left the source as "${kept}"`);
  const wrote = await cellText(page, REFUSE_ROW, COL);
  check(wrote === '', `the refused move wrote "${wrote}" into the selection`);
  await page.locator('.og-notice-dismiss').click();

  return 'a total beside a moved block reads the landing and keeps its value; the moved block leaves its source empty; one undo takes the block and the formula back; a cut over a larger selection is refused with the source standing and nothing written twice';
}

export const MOVE_FORMULA_OBJECTIONS = [
  {
    id: 'BV-18',
    objection:
      'A formula beside a moved block keeps reading the emptied cells, the move needs more than one undo, or a cut over a larger selection writes the same cells twice',
    run: moveFormulasStay,
  },
];
