/**
 * scripts/lib/fillObjections.mjs — what a buyer fears of the fill handle: that the square on
 * the corner is hard to catch and one that copies where a series should go on, that a formula
 * filled down keeps reading the row it came from, and that the look of the cells stays behind.
 *
 * Every scene stands below the sample ledger, from row 13 on.
 */
import { check } from './harness.mjs';
import { cell, typeIntoCell, typeRows, waitForCellClass, waitForCellText, waitForBold } from './grid.mjs';
import { LEDGER_TOTAL } from './sample.mjs';
import {
  HANDLE,
  carryTo,
  fillTo,
  grabHandle,
  handleBox,
  inputsOf,
  previewCells,
  selectCells,
  textsIn,
  waitForPreview,
} from './fill.mjs';

const UNDO = 'button[aria-label="Undo"]';

/** BV-19: the square on the corner of a selection previews its extension and fills in all four directions. */
async function theHandleFills(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  await typeRows(page, 0, [[12, ['1']], [13, ['2']]]);
  await selectCells(page, { row: 12, col: 0 }, { row: 13, col: 0 });

  // One square, lying on the corner at which the selection ends.
  check((await page.locator(HANDLE).count()) === 1, 'The selection is drawn with more than one fill handle');
  const corner = await cell(page, 13, 0).boundingBox();
  const handle = await handleBox(page);
  const dx = handle.x + handle.width / 2 - (corner.x + corner.width);
  const dy = handle.y + handle.height / 2 - (corner.y + corner.height);
  check(Math.abs(dx) <= 4 && Math.abs(dy) <= 4, `The handle lies ${dx}px and ${dy}px off the corner of A14`);

  // Down: the band names the cells before anything is written.
  await grabHandle(page);
  await carryTo(page, 17, 0);
  await waitForPreview(page, ['14:0', '15:0', '16:0', '17:0']);
  await page.mouse.up();
  await waitForCellText(page, 17, 0, '6');

  // Up: the band lies above the selection, and the release writes only there.
  await grabHandle(page);
  await carryTo(page, 10, 0);
  await waitForPreview(page, ['10:0', '11:0']);
  await page.mouse.up();
  await waitForCellText(page, 10, 0, '-1');

  // Right: each row of the block goes on along its own line.
  await grabHandle(page);
  await carryTo(page, 13, 2);
  await waitForPreview(page, ['12:1', '12:2', '13:1', '13:2']);
  await page.mouse.up();
  await waitForCellText(page, 13, 2, '2');

  // Left: from a block further down, back towards column A.
  await typeRows(page, 2, [[20, ['5']], [21, ['6']]]);
  await selectCells(page, { row: 20, col: 2 }, { row: 21, col: 2 });
  await grabHandle(page);
  await carryTo(page, 20, 1);
  await waitForPreview(page, ['20:1', '21:1']);
  await page.mouse.up();
  await waitForCellText(page, 21, 1, '6');

  const column = (await textsIn(page, 0, [10, 11, 12, 13, 14, 15, 16, 17])).join();
  check(column === '-1,0,1,2,3,4,5,6', `After the four drags A11:A18 read "${column}"`);
  const block = [await textsIn(page, 1, [12, 13]), await textsIn(page, 2, [12, 13]), await textsIn(page, 1, [20, 21])];
  const copied = block.map((pair) => pair.join()).join('|');
  check(copied === '1,2|1,2|5,6', `B13:C14 and B21:B22 read "${copied}"`);

  // Carried back into its own selection the band is empty, and the release writes nothing.
  await selectCells(page, { row: 12, col: 0 }, { row: 13, col: 0 });
  await grabHandle(page);
  await carryTo(page, 12, 0);
  // Nothing is to appear here, so there is no state to wait for: the band gets its time to show.
  await page.waitForTimeout(200);
  check((await previewCells(page)).length === 0, 'The band covers cells inside the selection');
  await page.mouse.up();
  const inside = (await textsIn(page, 0, [10, 11, 12, 13, 14, 15, 16, 17])).join();
  check(inside === column, `A drag that ends inside the selection left A11:A18 at "${inside}"`);

  // Escape calls a drag off: the band goes, and letting go overwrites nothing and writes nothing.
  await selectCells(page, { row: 12, col: 0 }, { row: 13, col: 0 });
  await grabHandle(page);
  await carryTo(page, 13, 5);
  await waitForPreview(page, ['12:1', '12:2', '12:3', '12:4', '12:5', '13:1', '13:2', '13:3', '13:4', '13:5']);
  await page.keyboard.press('Escape');
  await waitForPreview(page, []);
  await page.mouse.up();
  const spared = [];
  for (const col of [1, 2, 3, 4, 5]) spared.push((await textsIn(page, col, [12, 13])).join());
  check(spared.join('|') === '1,2|1,2|,|,|,', `After Escape B13:F14 read "${spared.join('|')}"`);

  return 'the square lies on the corner of A14; the band previewed A15:A18, A11:A12, B13:C14 and B21:B22, and the release wrote 3 to 6, −1 and 0, 1 and 2, and 5 and 6; a drag back into the selection wrote nothing; Escape dropped a band over B13:F14 and the release that followed left the 1 and 2 in B and C and D to F empty';
}

/** BV-20: a drag goes on with the pattern of what was selected, instead of copying it. */
async function aSeriesGoesOn(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  await typeRows(page, 0, [[12, ['10']], [13, ['20']]]);
  await selectCells(page, { row: 12, col: 0 }, { row: 13, col: 0 });
  await fillTo(page, { row: 16, col: 0 });
  await waitForCellText(page, 16, 0, '50');

  // The way of the drag decides where the trend goes.
  await typeRows(page, 2, [[14, ['5']], [15, ['3']]]);
  await selectCells(page, { row: 14, col: 2 }, { row: 15, col: 2 });
  await fillTo(page, { row: 12, col: 2 });
  await waitForCellText(page, 12, 2, '9');

  await typeIntoCell(page, 12, 4, 'Item 08');
  await selectCells(page, { row: 12, col: 4 });
  await fillTo(page, { row: 14, col: 4 });
  await waitForCellText(page, 14, 4, 'Item 10');

  await typeRows(page, 6, [[12, ['Red']], [13, ['Green']], [14, ['Blue']]]);
  await selectCells(page, { row: 12, col: 6 }, { row: 14, col: 6 });
  await fillTo(page, { row: 18, col: 6 });
  await waitForCellText(page, 18, 6, 'Red');

  await typeIntoCell(page, 12, 8, '7');
  await selectCells(page, { row: 12, col: 8 });
  await fillTo(page, { row: 14, col: 8 });
  await waitForCellText(page, 14, 8, '7');

  const shown = [
    await textsIn(page, 0, [12, 13, 14, 15, 16]),
    await textsIn(page, 2, [12, 13, 14, 15]),
    await textsIn(page, 4, [12, 13, 14]),
    await textsIn(page, 6, [12, 13, 14, 15, 16, 17, 18]),
    await textsIn(page, 8, [12, 13, 14]),
  ];
  const filled = shown.map((texts) => texts.join()).join('|');
  check(
    filled === '10,20,30,40,50|9,7,5,3|Item 08,Item 09,Item 10|Red,Green,Blue,Red,Green,Blue,Red|7,7,7',
    `The filled columns read "${filled}"`
  );
  return '10, 20 went on to 30, 40, 50; 5, 3 dragged upwards went on with 7 and 9; Item 08 went to Item 09 and Item 10; Red, Green, Blue came round to Red; a lone 7 repeated';
}

/** BV-21: a filled formula reads the cells beside its own, and what was pinned stays pinned. */
async function aFormulaMoves(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  await typeRows(page, 0, [[12, ['1']], [13, ['2']], [14, ['3']]]);
  await typeIntoCell(page, 12, 1, '=A13*2');
  await selectCells(page, { row: 12, col: 1 });
  await fillTo(page, { row: 14, col: 1 });
  await waitForCellText(page, 14, 1, '6');
  const moved = (
    await inputsOf(page, [
      { row: 12, col: 1 },
      { row: 13, col: 1 },
      { row: 14, col: 1 },
    ])
  ).join('|');
  check(moved === '=A13*2|=A14*2|=A15*2', `B13:B15 read "${moved}"`);

  await typeIntoCell(page, 12, 3, '=$A$13*10');
  await selectCells(page, { row: 12, col: 3 });
  await fillTo(page, { row: 14, col: 3 });
  await waitForCellText(page, 14, 3, '10');
  const pinned = (
    await inputsOf(page, [
      { row: 12, col: 3 },
      { row: 13, col: 3 },
      { row: 14, col: 3 },
    ])
  ).join('|');
  check(pinned === '=$A$13*10|=$A$13*10|=$A$13*10', `D13:D15 read "${pinned}"`);

  // A reference pushed past the edge of the sheet is broken, and says so.
  await typeIntoCell(page, 1, 7, '=H1');
  await selectCells(page, { row: 1, col: 7 });
  await fillTo(page, { row: 0, col: 7 });
  await waitForCellText(page, 0, 7, '#REF!');
  await waitForCellClass(page, 0, 7, 'is-error');
  const broken = (await inputsOf(page, [{ row: 0, col: 7 }]))[0];
  check(broken === '=#REF!', `H1 reads "${broken}" instead of "=#REF!"`);

  return '=A13*2 became =A14*2 and =A15*2, worth 4 and 6; =$A$13*10 stayed as it was in all three cells; =H1 dragged up onto H1 became =#REF!, shown as an error';
}

/** BV-22: the look of the pattern cells travels with the values, and comes back with them on Undo. */
async function theLookTravels(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  await typeIntoCell(page, 12, 10, '1');
  await cell(page, 12, 10).click();
  await page.locator('button[title="Bold"]').click();
  await waitForBold(page, 12, 10);
  await typeIntoCell(page, 13, 10, '2');
  await selectCells(page, { row: 12, col: 10 }, { row: 13, col: 10 });
  await fillTo(page, { row: 17, col: 10 });
  await waitForCellText(page, 17, 10, '6');

  const rows = [12, 13, 14, 15, 16, 17];
  const weights = () =>
    Promise.all(rows.map((row) => cell(page, row, 10).evaluate((td) => getComputedStyle(td).fontWeight)));
  const filled = (await weights()).join();
  check(filled === '600,400,600,400,600,400', `K13:K18 are drawn with the weights "${filled}"`);

  // One step of the history: the one undo takes the values and the look of the fill together.
  await page.locator(UNDO).click();
  await waitForCellText(page, 17, 10, '');
  const values = (await textsIn(page, 10, rows)).join();
  const undone = (await weights()).join();
  check(
    values === '1,2,,,,' && undone === '600,400,400,400,400,400',
    `After one undo K13:K18 read "${values}" with the weights "${undone}"`
  );

  return 'bold 1 and plain 2 filled on as bold 3, plain 4, bold 5, plain 6; one undo took the values and the look of the fill together';
}

export const FILL_OBJECTIONS = [
  {
    id: 'BV-19',
    objection: 'The fill handle is hard to catch and drops a copy where a series should go on, and a drag that goes astray cannot be called off',
    run: theHandleFills,
  },
  {
    id: 'BV-20',
    objection: 'A drag of the handle only copies, so a numbered list has to be typed by hand and a text that counts does not count on',
    run: aSeriesGoesOn,
  },
  {
    id: 'BV-21',
    objection: 'A formula filled down keeps reading the row it came from, and a pinned reference drifts',
    run: aFormulaMoves,
  },
  {
    id: 'BV-22',
    objection: 'A fill leaves the look of the cells behind, and one undo brings its values back but not its look',
    run: theLookTravels,
  },
];
