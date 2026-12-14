/**
 * scripts/lib/cutMoveObjections.mjs — what a buyer fears of a cut: that a block loses cells
 * when it moves beside itself, that a move takes the cells between its source and its landing,
 * that a cut takes away the cells a sort put under it, that the source keeps standing after the
 * paste, that a bold cell leaves its bold behind, that the outline of the cut runs through its
 * block or never moves, that the paste special of a menu lands anywhere but on the cell that was
 * right clicked, and that the keys of the grid are dead after a click on the toolbar or a sheet tab.
 */
import { check } from './harness.mjs';
import {
  cell,
  cellText,
  cellTexts,
  formulaBarValue,
  typeIntoCell,
  typeRows,
  waitForBold,
  waitForCellClass,
  waitForCellText,
} from './grid.mjs';
import { LEDGER_TOTAL } from './sample.mjs';
import { blockFrom, cutBlock, fontWeight } from './cutMoveProof.mjs';

const PANEL = '.og-paste-panel';
const BOLD = 'button[title="Bold"]';
const SORT_ASC = 'button[aria-label="Sort ascending"]';
// The ledger by what was actually spent: what the sort button puts under a cut of its first row.
const BY_ACTUAL_SPEND = [
  'Documentation & QA',
  'Software Licenses',
  'Security Audits',
  'Infrastructure & Hosting',
  'Hardware & Lab Gear',
];
// The block of the proof sits in the rows 15 and 16 of the sheet, two below the sample.
const ROW = 14;
const COL = 1;

/** What one row shows from column `from` on, `width` cells wide; an empty cell is a dot. */
async function rowFrom(page, row, from, width) {
  const texts = await cellTexts(page, row + 1, from + width);
  return (texts[row] ?? []).slice(from, from + width).map((text) => text || '.').join(' ');
}

/** What one column shows from row `from` on, `height` cells down; an empty cell is a dot. */
async function columnFrom(page, col, from, height) {
  const texts = await cellTexts(page, from + height, col + 1);
  return Array.from({ length: height }, (_, index) => texts[from + index]?.[col] || '.');
}

/** Opens the paste special over the cell that is right clicked, and asks for the values only. */
async function pasteSpecialValuesOver(page, row, col) {
  await cell(page, row, col).click({ button: 'right' });
  await page.locator('.og-context-item', { hasText: 'Paste Special' }).click();
  const panel = page.locator(PANEL);
  await panel.waitFor({ state: 'visible' });
  await panel.locator('input[type="radio"][value="values"]').click();
  await panel.locator('button[type="submit"]').click();
  await panel.waitFor({ state: 'detached' });
}

/** Whether the cursor of the grid came to sit in a row, counted from 0, within the time a page gives. */
const cursorComesToRow = (page, row) =>
  page
    .waitForFunction(
      (row) =>
        Number(document.querySelector('.og-cell.is-active')?.closest('tr')?.getAttribute('aria-rowindex')) ===
        row + 1,
      row
    )
    .then(
      () => true,
      () => false
    );

/**
 * Clicks what sits around the grid, presses the keys of a list, and waits for the down arrow to
 * move the cursor from row `from` to the row under it: the keys reach the grid straight after
 * that click.
 */
async function keysReachGrid(page, click, pick, from, what) {
  await click();
  for (const key of pick) await page.keyboard.press(key);
  check(await cursorComesToRow(page, from), `${what}: the cursor did not sit in row ${from + 1}`);
  await page.keyboard.press('ArrowDown');
  check(await cursorComesToRow(page, from + 1), `${what}: the down arrow did not reach the grid`);
}

/**
 * BV-17: a cut moves its cells whole, takes nothing but its source, ends when a sort puts other
 * cells under it, leaves nothing behind, takes the look of its source along, is outlined once
 * around its source, and the paste special of a menu lands on the cell that was right clicked.
 */
async function cutMovesWhole(page) {
  await page.waitForSelector(LEDGER_TOTAL);

  // One outline runs around the source: the corner cell carries the two sides that face out
  // and none towards the cell beside it. It pulses, and stands still only where the system
  // asks for less motion.
  await cutBlock(page);
  const drawn = await cell(page, ROW, COL).evaluate((td) => {
    const before = getComputedStyle(td, '::before');
    const after = getComputedStyle(td, '::after');
    return {
      sides: ['top', 'left', 'bottom', 'right'].filter((side) => td.classList.contains(`is-cut-${side}`)),
      top: before.borderTopWidth,
      bottom: before.borderBottomWidth,
      left: after.borderLeftWidth,
      right: after.borderRightWidth,
    };
  });
  check(
    drawn.sides.join(' ') === 'top left' &&
      `${drawn.top} ${drawn.right} ${drawn.bottom} ${drawn.left}` === '2px 0px 0px 2px',
    `The outline of the cut is drawn as ${JSON.stringify(drawn)} instead of around the block`
  );
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const marching = await cell(page, ROW, COL).evaluate(
    (td) => getComputedStyle(td, '::before').animationName
  );
  check(marching === 'og-cut-march', `The outline of the cut does not pulse: "${marching}"`);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const still = await cell(page, ROW, COL).evaluate(
    (td) => getComputedStyle(td, '::before').animationName
  );
  check(still === 'none', `The outline of the cut pulses under reduced motion: "${still}"`);
  await page.emulateMedia({ reducedMotion: null });

  // A block that lands one column beside its own source keeps every cell, and one undo
  // brings it home.
  await cell(page, ROW, COL - 1).click();
  await page.keyboard.press('Control+v');
  await waitForCellText(page, ROW, COL - 1, 'a');
  const beside = await blockFrom(page, COL - 1, 3);
  check(
    beside.join('|') === 'a b .|c d .',
    `The block moved beside its own source as "${beside.join(' / ')}"`
  );
  await page.keyboard.press('Control+z');
  await waitForCellText(page, ROW, COL - 1, '');
  const home = await blockFrom(page, COL - 1, 3);
  check(home.join('|') === '. a b|. c d', `One undo left "${home.join(' / ')}"`);

  // A block that moves away leaves its source empty.
  await cutBlock(page);
  await cell(page, ROW + 3, COL).click();
  await page.keyboard.press('Control+v');
  await waitForCellText(page, ROW + 3, COL, 'a');
  const source = await blockFrom(page, COL, 2);
  check(source.join('|') === '. .|. .', `The source of the move still shows "${source.join(' / ')}"`);
  const landed = [await rowFrom(page, ROW + 3, COL, 2), await rowFrom(page, ROW + 4, COL, 2)];
  check(landed.join('|') === 'a b|c d', `The landing of the move shows "${landed.join(' / ')}"`);

  // No cut stands after a move: the next paste is a copy and leaves the landing standing.
  await cell(page, ROW + 7, 0).click();
  await page.keyboard.press('Control+v');
  await waitForCellText(page, ROW + 7, 0, 'a');
  const copied = await rowFrom(page, ROW + 7, 0, 3);
  check(copied === 'a b .', `The paste after a move wrote "${copied}" instead of a copy`);
  const standing = await rowFrom(page, ROW + 3, COL, 2);
  check(standing === 'a b', `The copy took "${standing}" off the landing of the move`);

  // The look of a cell leaves its source with the cell, and the keys reach the grid straight
  // after a click on the toolbar: no cell is clicked again before the cut. The plain cell beside
  // it says what "plain" is drawn at.
  await typeIntoCell(page, ROW, COL + 3, 'b');
  await waitForCellText(page, ROW, COL + 3, 'b');
  const plain = await fontWeight(page, ROW, COL + 4);
  await cell(page, ROW, COL + 3).click();
  await page.locator(BOLD).click();
  await waitForBold(page, ROW, COL + 3);
  await page.keyboard.press('Control+x');
  await cell(page, ROW + 1, COL + 3).click();
  await page.keyboard.press('Control+v');
  await waitForCellText(page, ROW + 1, COL + 3, 'b');
  const arrived = `${await cellText(page, ROW + 1, COL + 3)} ${await fontWeight(page, ROW + 1, COL + 3)}`;
  check(arrived === 'b 600', `The bold cell arrived as "${arrived}" instead of "b 600"`);
  const leftBehind = `${await cellText(page, ROW, COL + 3)} ${await fontWeight(page, ROW, COL + 3)}`;
  check(leftBehind === ` ${plain}`, `The source of the moved cell shows "${leftBehind}" instead of nothing, plain`);

  // The paste special of the menu lands on the cell that was right clicked, and moves a cut:
  // the values of a formula come as the value, and the source stands empty.
  await typeIntoCell(page, ROW + 9, COL, '7');
  await typeIntoCell(page, ROW + 9, COL + 1, '=B24*2');
  await waitForCellText(page, ROW + 9, COL + 1, '14');
  await cell(page, ROW + 9, COL + 1).click();
  await page.keyboard.press('Control+x');
  await pasteSpecialValuesOver(page, ROW + 9, COL + 3);
  await waitForCellText(page, ROW + 9, COL + 3, '14');
  const value = await cellText(page, ROW + 9, COL + 3);
  check(value === '14', `The cell that was right clicked shows "${value}" instead of 14`);
  await cell(page, ROW + 9, COL + 3).click();
  const raw = await formulaBarValue(page);
  check(raw === '14', `The landing holds "${raw}" instead of the value of the formula`);
  const emptied = await cellText(page, ROW + 9, COL + 1);
  check(emptied === '', `The source of the formula still shows "${emptied}" after the move`);

  // One undo takes the whole move back.
  await page.keyboard.press('Control+z');
  await waitForCellText(page, ROW + 9, COL + 3, '');
  const formulaHome = await cellText(page, ROW + 9, COL + 1);
  const landingCleared = await cellText(page, ROW + 9, COL + 3);
  check(
    formulaHome === '14' && landingCleared === '',
    `One undo left "${formulaHome}" at the source and "${landingCleared}" at the landing`
  );

  // A move takes its source alone: the cells between the source and the landing stand, and
  // one undo brings the moved cell home.
  await typeRows(page, COL + 5, [
    [ROW + 3, ['top']],
    [ROW + 4, ['between']],
    [ROW + 5, ['neighbour']],
  ]);
  await cell(page, ROW + 3, COL + 5).click();
  await page.keyboard.press('Control+x');
  await waitForCellClass(page, ROW + 3, COL + 5, 'is-cut-source');
  await cell(page, ROW + 8, COL + 5).click();
  await page.keyboard.press('Control+v');
  await waitForCellText(page, ROW + 8, COL + 5, 'top');
  const column = await columnFrom(page, COL + 5, ROW + 3, 6);
  check(
    column.join('|') === '.|between|neighbour|.|.|top',
    `The move down its own column left "${column.join(' / ')}"`
  );
  await page.keyboard.press('Control+z');
  await waitForCellText(page, ROW + 3, COL + 5, 'top');
  const back = await columnFrom(page, COL + 5, ROW + 3, 6);
  check(back.join('|') === 'top|between|neighbour|.|.|.', `One undo left "${back.join(' / ')}"`);

  // A cut waits only while its source holds the cells that were cut. A sort puts other cells
  // under it: the outline goes, and the paste that follows is a copy that takes nothing away.
  await cell(page, 2, 0).click();
  await page.keyboard.press('Control+x');
  await waitForCellClass(page, 2, 0, 'is-cut-source');
  await cell(page, 2, 2).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator(SORT_ASC).click();
  await waitForCellText(page, 2, 0, BY_ACTUAL_SPEND[0]);
  const outlined = await page.locator('td.is-cut-source').count();
  check(outlined === 0, `${outlined} cells still carry the outline of the cut after a sort`);
  await cell(page, ROW + 7, COL + 3).click();
  await page.keyboard.press('Control+v');
  await waitForCellText(page, ROW + 7, COL + 3, 'Infrastructure & Hosting');
  const sorted = (await cellTexts(page, 7, 1)).slice(2).map((row) => row[0]);
  check(
    sorted.join('|') === BY_ACTUAL_SPEND.join('|'),
    `The paste after the sort left the ledger as "${sorted.join(' / ')}"`
  );

  // The keys reach the grid straight after the clicks around it. A sheet that is opened or chosen
  // puts its cursor at A1, so the arrow starts there; a list takes the focus to open and hands it
  // back after the choice.
  const TAB = page.locator('[role="tab"]').first();
  await keysReachGrid(page, () => page.locator('.og-sheet-tabs button').first().click(), [], 0, 'After adding a sheet');
  await keysReachGrid(page, () => TAB.click(), [], 0, 'After a click on a sheet tab');
  await keysReachGrid(
    page,
    async () => {
      await page.locator('[data-ribbon-tab="home"]').click();
      await page.locator('.og-toolbar select').first().click();
    },
    ['ArrowDown', 'Enter'],
    1,
    'After a choice in a list of the toolbar'
  );

  return 'the outline of the cut runs once around its source, pulses, and stands still under reduced motion; a block keeps every cell when it moves beside its own source; the source stands empty after a move and the next paste is a copy; the keys reach the grid straight after a click on the toolbar, on a sheet tab, on the button that adds a sheet, and after a choice made with the mouse in a list of the toolbar; a bold cell takes its bold along and leaves a plain source; the paste special of a menu lands on the cell that was right clicked and moves a cut; one undo takes a move back; a move down its own column leaves the cells between standing; a cut ends when a sort puts other cells under it, and the paste that follows is a copy';
}

export const CUT_MOVE_OBJECTIONS = [
  {
    id: 'BV-17',
    objection:
      'A cut loses cells when a block moves beside itself, takes the cells between its source and its landing or the cells a sort put under it, leaves its source standing behind, is outlined cell by cell, or the keys are dead after a click on the toolbar or on a sheet tab',
    run: cutMovesWhole,
  },
];
