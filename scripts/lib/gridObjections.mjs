/**
 * scripts/lib/gridObjections.mjs — what a buyer tries first: typing into the grid, formulas that
 * recalculate, and a cursor that stays in view. Each objection is refuted against the built app.
 */
import { activeCellVisible, check } from './harness.mjs';
import { ERROR_PREFIX, activeCell, cell, cellTexts, formulaBarValue, typeIntoCell } from './grid.mjs';
import { runCommand } from './palette.mjs';
import {
  LEDGER,
  LEDGER_TOTAL,
  SAMPLE,
  checkAgainstEngine,
  expectCells,
  openSheet,
  readSample,
  referenceOf,
} from './sample.mjs';

/** BV-01: the grid is built from data, takes input and sums up a selection. */
async function gridIsReal(page) {
  const columns = Number(await page.locator('[role="grid"]').getAttribute('aria-colcount'));
  check(columns >= 16, `The grid has only ${columns} columns`);
  await page.waitForSelector(LEDGER_TOTAL);
  const shape = await page.evaluate(() =>
    [...document.querySelectorAll('[role="grid"] tbody tr')].map((tr) => [
      Number(tr.getAttribute('aria-rowindex')),
      tr.querySelectorAll('[role="gridcell"]').length,
    ])
  );
  check(shape.length >= 20, `The grid renders only ${shape.length} rows`);
  const crooked = shape.filter(([, cells]) => cells !== columns).map(([row]) => `row ${row}`);
  check(crooked.length === 0, `Rows without ${columns} cells: ${crooked.join(', ')}`);
  await expectCells(page, [[0, 0, 'Q4 Operating Ledger']], 'on first load');

  // A cell gives back what was typed into it, and Delete empties it again.
  await typeIntoCell(page, 11, 0, 'typed by the veto');
  await expectCells(page, [[11, 0, 'typed by the veto']], 'after typing');
  await cell(page, 11, 0).click();
  await page.keyboard.press('Delete');
  await expectCells(page, [[11, 0, '']], 'after Delete');

  // The status bar sums what is selected.
  await cell(page, 2, 1).click();
  await cell(page, 6, 1).click({ modifiers: ['Shift'] });
  const status = await page.locator('.og-statusbar').innerText();
  for (const line of ['Count 5', 'Sum 17,150', 'Avg 3,430', 'Min 1,400', 'Max 6,500']) {
    check(status.includes(line), `The status bar lacks "${line}" for B3:B7: ${JSON.stringify(status)}`);
  }
  return `${shape.length} rows of ${columns} cells; a typed value is shown and deleted; the status bar sums B3:B7 to 17,150`;
}

// Typed cell by cell into a new sheet. The first column's results are worked out by hand, so the
// reference engine is a second opinion rather than the only judge.
const FIXTURE = [
  ['Item', 'Qty', 'Price', 'Total'],
  ['Widget', '4', '2.5', '=B2*C2'],
  ['Gadget', '3', '10', '=B3*C3'],
  ['=SUM(D2:D3)'],
  ['=AVERAGE(B2:B3)'],
  ['=IF(A4>50,"big","small")'],
  ['=1/0'],
  ['=NoSuchName+1'],
  ['=B2+"x"'],
  ['=Summary!B4'],
  ['=B9+B2'],
];
const FIXTURE_RESULTS = ['40', '3.5', 'small', '#DIV/0!', '#NAME?', '#VALUE!', '17100', '4'];

/** BV-02: formulas are evaluated, follow their inputs across sheets, and Undo restores them. */
async function formulasAreEvaluated(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  const reference = referenceOf(await readSample(page));
  const books = SAMPLE.map((sheet) => ({ ...sheet, sheet: reference.sheet(sheet.tab) }));
  await checkAgainstEngine(page, reference, books);

  await runCommand(page, 'Add New Sheet');
  await page.waitForSelector('[role="tab"]:has-text("Sheet3")');
  const sheet3 = reference.addSheet('Sheet3');
  for (let r = 0; r < FIXTURE.length; r++) {
    for (let c = 0; c < FIXTURE[r].length; c++) {
      await typeIntoCell(page, r, c, FIXTURE[r][c]);
      reference.set(sheet3, r, c, FIXTURE[r][c]);
    }
  }
  const typed = { tab: 'Sheet3', rows: FIXTURE.length, cols: 4, sheet: sheet3 };
  const columnA = (await cellTexts(page, FIXTURE.length, 1)).map((line) =>
    (line?.[0] ?? '').replace(ERROR_PREFIX, '')
  );
  check(
    JSON.stringify(columnA.slice(3)) === JSON.stringify(FIXTURE_RESULTS),
    `The typed formulas show ${JSON.stringify(columnA.slice(3))} instead of ${JSON.stringify(FIXTURE_RESULTS)}`
  );
  await checkAgainstEngine(page, reference, [...books, typed]);

  // One changed input runs through every formula that reads it.
  await typeIntoCell(page, 1, 1, '10');
  reference.set(sheet3, 1, 1, '10');
  await expectCells(
    page,
    [
      [1, 3, '25'],
      [3, 0, '55'],
      [4, 0, '6.5'],
      [5, 0, 'big'],
      [10, 0, '10'],
    ],
    'after B2 = 10'
  );
  await page.keyboard.press('Control+z');
  reference.set(sheet3, 1, 1, '4');
  await expectCells(
    page,
    [
      [1, 3, '10'],
      [3, 0, '40'],
      [5, 0, 'small'],
    ],
    'after Undo'
  );

  // A changed actual on the ledger reaches its variance, its total, the summary and our own sheet.
  await openSheet(page, LEDGER);
  await typeIntoCell(page, 2, 2, '5000');
  reference.set(books[0].sheet, 2, 2, '5000');
  await expectCells(
    page,
    [
      [2, 3, '-$800.00'],
      [2, 5, 'Over'],
      [7, 4, '-5.8%'],
      [7, 5, 'Over Plan'],
    ],
    'after C3 = 5000'
  );
  await checkAgainstEngine(page, reference, [books[1], typed, books[0]]);
  await openSheet(page, 'Summary');
  await expectCells(
    page,
    [
      [3, 1, '$18,150.00'],
      [4, 1, '-$1,000.00'],
      [5, 1, '105.8%'],
    ],
    'on the Summary after C3 = 5000'
  );
  const cells = SAMPLE.reduce((sum, sheet) => sum + sheet.rows * sheet.cols, 0) + FIXTURE.flat().length;
  return `${cells} cells agree with HyperFormula in Node, errors included; B2 4 → 10 recalculates five cells; C3 3,950 → 5,000 updates three sheets; Undo restores`;
}

const CURSOR_PATH = [
  { keys: ['Control+End'], row: 49, col: 15 },
  { keys: ['PageUp'], row: 39, col: 15 },
  { keys: ['Control+Home'], row: 0, col: 0, bar: 'Q4 Operating Ledger' },
  { keys: ['Tab'], row: 0, col: 1 },
  { keys: Array(7).fill('ArrowDown'), row: 7, col: 1, bar: '=SUM(B3:B7)' },
  { keys: ['End'], row: 7, col: 15 },
  { keys: ['Home'], row: 7, col: 0, bar: 'Total Operating Spend' },
  { keys: Array(4).fill('PageDown'), row: 47, col: 0 },
];

/** BV-03: wherever the keyboard sends the cursor, the cursor stays on screen. */
async function cursorStaysVisible(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  for (const step of CURSOR_PATH) {
    for (const key of step.keys) await page.keyboard.press(key);
    const cursor = await activeCell(page);
    check(
      cursor?.row === step.row && cursor?.col === step.col,
      `After ${step.keys.at(-1)} the cursor is at ${JSON.stringify(cursor)}, not at row ${step.row + 1} column ${step.col + 1}`
    );
    check(await activeCellVisible(page), `After ${step.keys.at(-1)} the cursor is off screen`);
    if (step.bar) {
      const shown = await formulaBarValue(page);
      check(shown === step.bar, `The formula bar shows "${shown}" instead of "${step.bar}"`);
    }
  }
  await page.keyboard.press('Control+End');
  await page.keyboard.type('corner');
  await page.keyboard.press('Enter');
  await expectCells(page, [[49, 15, 'corner']], 'when typing into the last cell');
  return `${CURSOR_PATH.length} keyboard jumps land on the expected cell and keep it on screen; the last cell of the sheet takes input`;
}

export const GRID_OBJECTIONS = [
  { id: 'BV-01', objection: 'The grid is just a picture', run: gridIsReal },
  { id: 'BV-02', objection: 'The formulas are hard-coded', run: formulasAreEvaluated },
  { id: 'BV-03', objection: 'The cursor gets lost when I jump around', run: cursorStaysVisible },
];
