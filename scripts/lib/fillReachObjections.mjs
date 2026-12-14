/**
 * scripts/lib/fillReachObjections.mjs — what a buyer fears about the ways to a fill and how
 * far it reaches: that there is none without a mouse and that its keys are written down
 * nowhere, that a double click runs to the end of the sheet, and that a drag past the edge of
 * the sheet writes unchecked or destroys a merged cell.
 *
 * Every scene stands below the sample ledger, from row 13 on.
 */
import { check, collectPageErrors, openSampleApp } from './harness.mjs';
import { cell, cellText, typeIntoCell, typeRows, waitForCellText } from './grid.mjs';
import { PALETTE, SEARCH, commandLabels, runCommand } from './palette.mjs';
import { LEDGER_TOTAL } from './sample.mjs';
import { NAME_BOX } from './namesProof.mjs';
import {
  HANDLE,
  carryTo,
  cellsInRow,
  fillTo,
  grabHandle,
  previewCells,
  selectCells,
  sheetSize,
  textsIn,
  waitForPreview,
} from './fill.mjs';

const NOTICE = '.og-notice-text';
const UNDO = 'button[aria-label="Undo"]';
const DOWN = 'Fill Selection Down (Ctrl+D)';
const RIGHT = 'Fill Selection Right (Ctrl+R)';
const OFFERED = `${DOWN}|${RIGHT}`;

/** Searches the palette for the two fill commands and waits until the list has settled on them. */
async function offerTheFill(page) {
  await page.locator(SEARCH).fill('Fill Selection');
  await page.locator('[role="option"][aria-selected="true"]').first().waitFor({ state: 'visible' });
  const offered = (await commandLabels(page)).join('|');
  check(offered === OFFERED, `The palette offers "${offered}"`);
}

/**
 * BV-23: the keys fill without the handle, the palette names both commands, the shortcuts
 * modal names both keys, and a phone — which has no mouse for the handle — has the palette.
 */
async function theKeysAndThePalette(page, _input, browser, baseUrl, errors) {
  await page.waitForSelector(LEDGER_TOTAL);
  await typeIntoCell(page, 13, 0, '8');
  await selectCells(page, { row: 13, col: 0 }, { row: 15, col: 0 });
  await page.keyboard.press('Control+d');
  await waitForCellText(page, 15, 0, '8');
  // A cell on its own takes from the cell above it.
  await typeIntoCell(page, 16, 0, '7');
  await selectCells(page, { row: 16, col: 0 });
  await page.keyboard.press('Control+d');
  await waitForCellText(page, 16, 0, '8');

  await typeIntoCell(page, 12, 1, '9');
  await selectCells(page, { row: 12, col: 1 }, { row: 12, col: 3 });
  await page.keyboard.press('Control+r');
  await waitForCellText(page, 12, 3, '9');
  await typeIntoCell(page, 12, 4, '4');
  await selectCells(page, { row: 12, col: 4 });
  await page.keyboard.press('Control+r');
  await waitForCellText(page, 12, 4, '9');
  const down = (await textsIn(page, 0, [13, 14, 15, 16])).join();
  const right = [];
  for (const col of [1, 2, 3, 4]) right.push(await cellText(page, 12, col));
  check(down === '8,8,8,8', `After Ctrl+D A14:A17 read "${down}"`);
  check(right.join() === '9,9,9,9', `After Ctrl+R B13:E13 read "${right.join()}"`);

  // The palette keeps the selection it fills.
  await typeIntoCell(page, 12, 5, '5');
  await selectCells(page, { row: 12, col: 5 }, { row: 14, col: 5 });
  await page.keyboard.press('Control+k');
  await offerTheFill(page);
  await page.locator('[role="option"]', { hasText: DOWN }).first().click();
  await page.locator(PALETTE).waitFor({ state: 'detached' });
  await waitForCellText(page, 14, 5, '5');
  check((await page.locator(NAME_BOX).inputValue()) === 'F13:F15', 'The palette lost the selection it filled');

  await page.locator('button[aria-label="Help, keyboard shortcuts and formulas"]').click();
  const modal = page.locator('[role="dialog"]');
  await modal.waitFor({ state: 'visible' });
  for (const [name, key] of [
    ['Fill Selection Down', 'Ctrl+D'],
    ['Fill Selection Right', 'Ctrl+R'],
  ]) {
    const row = modal.locator('.og-popover-list li', { hasText: name });
    check(
      (await row.locator('.og-kbd').allInnerTexts()).includes(key),
      `The shortcuts modal names no ${key} at "${name}"`
    );
  }
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'detached' });

  // A phone has no mouse for the handle: the palette has both commands there, and they fill.
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'en-US',
    hasTouch: true,
  });
  const phone = await context.newPage();
  const phoneErrors = collectPageErrors(phone);
  try {
    await openSampleApp(phone, baseUrl);
    await phone.waitForSelector(LEDGER_TOTAL);
    await typeIntoCell(phone, 12, 0, '3');
    await cell(phone, 13, 0).tap();
    await phone.locator('button[aria-label="Open command palette"]').tap();
    await phone.locator(PALETTE).waitFor({ state: 'visible' });
    await offerTheFill(phone);
    await phone.locator('[role="option"]', { hasText: DOWN }).first().tap();
    await phone.locator(PALETTE).waitFor({ state: 'detached' });
    await waitForCellText(phone, 13, 0, '3');
  } finally {
    errors.push(...phoneErrors);
    await context.close();
  }

  return 'Ctrl+D filled A15:A16 from A14 and A17 from the cell above; Ctrl+R filled C13:D13 from B13 and E13 from its left; the palette lists both commands, and its "Fill Selection Down" filled F14:F15 with the selection kept; the shortcuts modal names both keys; at 390 px the palette lists both too, and one tap fills';
}

/** BV-24: a double click on the handle fills down as far as the column beside it holds data, and stops there. */
async function aDoubleClickStops(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  await typeRows(page, 0, [[12, ['1']], [13, ['2']], [14, ['3']], [15, ['4']], [16, ['5']]]);
  await typeIntoCell(page, 12, 1, '=A13*10');
  await selectCells(page, { row: 12, col: 1 });
  await page.locator(HANDLE).first().dblclick();
  await waitForCellText(page, 16, 1, '50');

  // The column on the left counts first; one on the right counts when the left one is empty.
  await typeRows(page, 11, [[12, ['x']], [13, ['x']], [14, ['x']]]);
  await typeIntoCell(page, 13, 10, '=L14');
  await selectCells(page, { row: 13, col: 10 });
  await page.locator(HANDLE).first().dblclick();
  await waitForCellText(page, 14, 10, 'x');

  const beside = (await textsIn(page, 1, [12, 13, 14, 15, 16, 17])).join();
  const right = (await textsIn(page, 10, [13, 14, 15, 16])).join();
  check(beside === '10,20,30,40,50,', `After the double click B13:B18 read "${beside}"`);
  check(right === 'x,x,,', `After the double click K14:K17 read "${right}"`);

  return 'a double click on the handle of B13 filled =A13*10 down to B17 beside A13:A17 and left B18 alone; K14, with its x to the right, filled down to K15 only';
}

/**
 * BV-25: a drag stops where the sheet ends and writes only inside, a fill over merged cells is
 * refused before anything is written, and the limits of a sheet are the engine's to keep.
 */
async function aDragStopsAtTheEdge(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  const { rows, cols } = await sheetSize(page);
  check(rows > 20 && cols > 4, `The sample sheet is drawn with ${rows} rows and ${cols} columns`);
  const frame = () => page.locator('.og-grid-viewport').boundingBox();

  // Down to the last row: the mouse goes on under the grid, the band stays on it.
  await page.locator(NAME_BOX).fill(`A${rows - 1}`);
  await page.locator(NAME_BOX).press('Enter');
  await typeIntoCell(page, rows - 2, 0, '41');
  await selectCells(page, { row: rows - 2, col: 0 });
  await grabHandle(page);
  await carryTo(page, rows - 1, 0);
  await waitForPreview(page, [`${rows - 1}:0`]);
  const last = await cell(page, rows - 1, 0).boundingBox();
  const viewport = await frame();
  await page.mouse.move(last.x + last.width / 2, viewport.y + viewport.height + 30, { steps: 8 });
  // Nothing is to change here, so there is no state to wait for: a change gets its time to show.
  await page.waitForTimeout(200);
  const band = (await previewCells(page)).join();
  check(band === `${rows - 1}:0`, `With the mouse under the grid the band covers "${band}"`);
  await page.mouse.up();
  await waitForCellText(page, rows - 1, 0, '41');

  // On to the last column: the mouse goes on past it, the band stays on it.
  const edge = cols - 1;
  await cell(page, rows - 1, edge).scrollIntoViewIfNeeded();
  await typeIntoCell(page, rows - 1, edge - 1, '42');
  await selectCells(page, { row: rows - 1, col: edge - 1 });
  await grabHandle(page);
  await carryTo(page, rows - 1, edge);
  await waitForPreview(page, [`${rows - 1}:${edge}`]);
  const corner = await cell(page, rows - 1, edge).boundingBox();
  await page.mouse.move(corner.x + corner.width + 6, corner.y + corner.height / 2, { steps: 8 });
  await page.waitForTimeout(200);
  const side = (await previewCells(page)).join();
  check(side === `${rows - 1}:${edge}`, `With the mouse past the sheet the band covers "${side}"`);
  await page.mouse.up();
  await waitForCellText(page, rows - 1, edge, '42');
  check((await page.locator(NOTICE).allInnerTexts()).length === 0, 'A drag to the edge of the sheet raised a note');

  // The sheet grew by its buffer, the way it does for any write in its last row: a typed one too.
  const grown = await sheetSize(page);
  check(
    grown.rows > rows && grown.cols > cols,
    `After the two fills the sheet is drawn with ${grown.rows} rows and ${grown.cols} columns`
  );
  await page.locator(NAME_BOX).fill(`A${grown.rows}`);
  await page.locator(NAME_BOX).press('Enter');
  await typeIntoCell(page, grown.rows - 1, 0, '43');
  const typed = await sheetSize(page);
  check(typed.rows > grown.rows, `A typed cell in the last row left the sheet at ${typed.rows} rows`);

  // Over merged cells the fill is refused with a sentence, and leaves nothing behind.
  await page.locator(NAME_BOX).fill('A1');
  await page.locator(NAME_BOX).press('Enter');
  await typeRows(page, 0, [[12, ['1', '3']], [13, ['2', '4']]]);
  await typeIntoCell(page, 12, 2, 'x');
  await selectCells(page, { row: 12, col: 2 }, { row: 13, col: 2 });
  await runCommand(page, 'Merge Cells');
  await page.locator(PALETTE).waitFor({ state: 'detached' });
  const whole = await cellsInRow(page, 12);
  check((await cellsInRow(page, 13)) === whole - 1, 'The merge did not cover the cell C14');

  // Had the fill gone part of the way, B13:B14 would read 1 and 2.
  await selectCells(page, { row: 12, col: 0 }, { row: 13, col: 1 });
  await fillTo(page, { row: 12, col: 2 });
  await page.locator(NOTICE).waitFor({ state: 'visible' });
  const said = await page.locator(NOTICE).textContent();
  check(
    said === 'Filling is not available over merged cells. Unmerge them first.',
    `Over merged cells the fill says "${said}"`
  );
  const kept = [(await textsIn(page, 0, [12, 13])).join(), (await textsIn(page, 1, [12, 13])).join()];
  check(kept.join('|') === '1,2|3,4', `After the refused fill A13:B14 read "${kept.join('|')}"`);

  // No step of it in the history: the one undo takes the merge back, not a fill.
  await page.locator('.og-notice-dismiss').click();
  await page.locator(UNDO).click();
  for (const until = Date.now() + 3000; (await cellsInRow(page, 13)) !== whole; ) {
    if (Date.now() > until) {
      throw new Error(`One undo after the refused fill left row 14 with ${await cellsInRow(page, 13)} cells, not ${whole}`);
    }
    await page.waitForTimeout(50);
  }

  return `a drag stopped at the last row and the last column of the ${rows}×${cols} sheet and wrote only inside (41, 42); the sheet grew by its buffer to ${grown.rows}×${grown.cols}, as it does for a typed cell in its last row (${typed.rows}); over merged cells the fill was refused with its sentence, nothing was written and Undo has no step of it; the limits of 10000 rows and 256 columns are the engine's, which refuses a fill with its message before anything is written (fillSheet.test.ts)`;
}

export const FILL_REACH_OBJECTIONS = [
  {
    id: 'BV-23',
    objection: 'Without a mouse for the handle there is no way to fill, and the keys that do it are written down nowhere',
    run: theKeysAndThePalette,
  },
  {
    id: 'BV-24',
    objection: 'A double click on the handle runs to the end of the sheet and fills ten thousand cells',
    run: aDoubleClickStops,
  },
  {
    id: 'BV-25',
    objection: 'A drag past the edge of the sheet writes unchecked, and a fill over merged cells destroys what they hold',
    run: aDragStopsAtTheEdge,
  },
];
