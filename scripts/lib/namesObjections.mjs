/**
 * scripts/lib/namesObjections.mjs — what a buyer fears of the defined names: that one is taken
 * which a formula could not read, that a form refuses one without a word, that its dialog is
 * cut on a phone; that a formula breaks when its name or its sheet is given other letters, that
 * a deletion takes figures away without a question and without a way back, and that a name of
 * one sheet is read by another. Each objection is refuted against the built app.
 */
import { check, clippedTexts, collectPageErrors, layoutOffenders, openSampleApp } from './harness.mjs';
import {
  cell,
  cellText,
  figureOf,
  formulaBarValue,
  typeIntoCell,
  waitForCellFigure,
  waitForCellText,
} from './grid.mjs';
import { LEDGER, LEDGER_TOTAL, openSheet } from './sample.mjs';
import {
  NAMES_ALERT,
  NAMES_PANEL,
  NAME_BOX,
  closeManager,
  listedNames,
  nameField,
  nameRow,
  openManager,
  openNameForm,
  saveNameForm,
  scopeField,
  selectPlanned,
} from './namesProof.mjs';

const MENU = '[role="menu"]';
const PHONE = { width: 390, height: 844 };

/** The names the list beside the Name Box offers, which are the ones the open sheet reads. */
async function offeredNames(page) {
  await page.locator('[data-menu="names"]').click();
  await page.locator(MENU).waitFor({ state: 'visible' });
  const offered = await page
    .locator(`${MENU} [data-name-item]`)
    .evaluateAll((items) => items.map((item) => item.dataset.nameItem));
  await page.keyboard.press('Escape');
  await page.locator(MENU).waitFor({ state: 'detached' });
  return offered;
}

/** Saves the form and waits for its refusal: the sentence, the one field marked, and the keys on it. */
async function refusedAt(page, field) {
  await page.locator(NAMES_PANEL).getByRole('button', { name: 'Save' }).click();
  await page.locator(NAMES_ALERT).waitFor({ state: 'visible' });
  const marked = await page.locator(`${NAMES_PANEL} [aria-invalid="true"]`).evaluateAll((inputs) =>
    inputs.map((input) => input.closest('.og-names-field')?.querySelector('span')?.textContent)
  );
  check(
    marked.length === 1 && marked[0] === field,
    `The form marks "${marked.join(', ')}" as refused instead of "${field}" alone`
  );
  const focused = await page.evaluate(() =>
    document.activeElement?.closest?.('.og-names-field')?.querySelector('span')?.textContent
  );
  check(focused === field, `After a refusal the keys are on "${focused}" instead of "${field}"`);
  return page.locator(NAMES_ALERT).textContent();
}

/** Types each text into a field: each is refused with its own sentence, and the form stays open. */
async function eachRefused(page, field, cases) {
  for (const [typed, sentence] of cases) {
    await nameField(page, field).fill(typed);
    check(
      (await page.locator(NAMES_ALERT).count()) === 0,
      `Typing into "${field}" leaves the sentence of the refusal before standing`
    );
    const said = await refusedAt(page, field);
    check(said === sentence, `"${typed.slice(0, 24)}" in "${field}" is refused with "${said}"`);
  }
  check(await page.locator(NAMES_PANEL).isVisible(), 'A refused name closes its form all the same');
}

/** That a dialog lies whole on the screen, and that none of its words is cut off by its box. */
async function hangsWhole(page, selector, what) {
  const offenders = await layoutOffenders(page, selector);
  check(offenders.length === 0, `${what}: ${offenders.join('; ')}`);
  const cut = await clippedTexts(page, `${selector} button, ${selector} th, ${selector} td, ${selector} p`);
  check(cut.length === 0, `${what} cuts off the words: ${cut.join(' | ')}`);
}

/** Gives a sheet other letters the way a user does: a double click on its tab types into its name. */
async function renameSheet(page, tab, to) {
  await page.locator('[role="tab"]', { hasText: tab }).dblclick();
  const field = page.locator('.og-sheet-tab input');
  await field.fill(to);
  await field.press('Enter');
  await field.waitFor({ state: 'detached' });
}

/**
 * BV-29: the form of a name takes none that a formula could not read, and says at the field
 * why; the form of the manager refuses the same way; on a phone every dialog of the names lies
 * whole on the screen.
 */
async function validated(_page, _input, browser, baseUrl, errors) {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
  const page = await desktop.newPage();
  const pageErrors = collectPageErrors(page);
  try {
    await openSampleApp(page, baseUrl);
    await page.waitForSelector(LEDGER_TOTAL);
    await selectPlanned(page);
    await openNameForm(page);
    await nameField(page, 'Name').fill('Planned');
    await eachRefused(page, 'Refers to', [
      ['   ', 'The name needs cells, a value or a formula to stand for.'],
      ['SUM(B:B)', 'A name cannot stand for whole columns; name the cells instead.'],
      ['=SUM(', '"Planned" cannot stand for this: it is not a formula, a value or a range of cells.'],
    ]);
    await nameField(page, 'Refers to').fill('B3:B7');
    await eachRefused(page, 'Name', [
      ['   ', 'The name is missing: type what the cells, the value or the formula should be called.'],
      [
        'Net Profit',
        '"Net Profit" is not a name a formula can read: letters, digits, underscores and dots only, and a letter or an underscore first.',
      ],
      ['B7', '"B7" spells a cell address, so it cannot be a name.'],
      ['n'.repeat(256), 'A name cannot be longer than 255 characters.'],
    ]);
    await nameField(page, 'Name').fill('Planned');
    await saveNameForm(page);

    // The letters of a name that exists are taken in this scope, whatever their case.
    await selectPlanned(page);
    await openNameForm(page);
    await nameField(page, 'Name').fill('planned');
    const taken = await refusedAt(page, 'Name');
    check(
      taken === '"planned" is already in use in this scope.',
      `A name of the letters of one that exists is refused with "${taken}"`
    );
    await page.locator(NAMES_PANEL).getByRole('button', { name: 'Cancel' }).click();
    await page.locator(NAMES_PANEL).waitFor({ state: 'detached' });

    // The form of the manager refuses the same way, and the list has not grown by what it refused.
    await openManager(page);
    const names = (await listedNames(page)).join('|');
    check(names === 'Planned', `After a refused name the manager lists "${names}"`);
    await page.locator(NAMES_PANEL).getByRole('button', { name: 'New name' }).click();
    await nameField(page, 'Name').fill('B7');
    await refusedAt(page, 'Name');
    await page.locator(NAMES_PANEL).getByRole('button', { name: 'Back to the list' }).click();
    await page.locator(`${NAMES_PANEL} table`).waitFor({ state: 'visible' });
    const kept = (await listedNames(page)).join('|');
    check(kept === 'Planned', `The manager refused a name and lists it all the same: "${kept}"`);
    await closeManager(page);
  } finally {
    errors.push(...pageErrors);
    await desktop.close();
  }

  const hand = await browser.newContext({ viewport: PHONE, locale: 'en-US' });
  const small = await hand.newPage();
  const smallErrors = collectPageErrors(small);
  try {
    await openSampleApp(small, baseUrl);
    await small.waitForSelector(LEDGER_TOTAL);
    await selectPlanned(small);
    await small.locator('[data-menu="names"]').click();
    await small.locator(MENU).waitFor({ state: 'visible' });
    await hangsWhole(small, MENU, 'On a phone the list beside the Name Box');

    await small.locator('[data-name-define]').click();
    await small.locator(NAMES_PANEL).waitFor({ state: 'visible' });
    await nameField(small, 'Name').fill('Net Profit');
    await refusedAt(small, 'Name');
    await hangsWhole(small, NAMES_PANEL, 'On a phone the form of a refused name');
    const save = await small.locator(`${NAMES_PANEL} button[type="submit"]`).boundingBox();
    check(
      save !== null && save.y >= 0 && save.y + save.height <= PHONE.height,
      'On a phone the form of a name keeps its Save below the screen'
    );
    await nameField(small, 'Name').fill('Planned');
    await saveNameForm(small);

    await openManager(small);
    await hangsWhole(small, NAMES_PANEL, 'On a phone the manager of the names');
    await small.getByRole('button', { name: 'Delete Planned' }).click();
    await small.locator(NAMES_ALERT).waitFor({ state: 'visible' });
    await hangsWhole(small, NAMES_PANEL, 'On a phone the question before a deletion');
    await small.locator(NAMES_PANEL).getByRole('button', { name: 'Keep' }).click();
    await closeManager(small);
  } finally {
    errors.push(...smallErrors);
    await hand.close();
  }
  return [
    'the form beside the Name Box refuses nothing, whole columns, a broken formula, two words, a cell address, 256 letters and the letters of a name that exists, each at its field, marked as the one refused, with the keys and a sentence on it, and stays open',
    'the form of the manager refuses the same way, and its list holds the one name that was taken',
    'on a phone of 390 the list beside the Name Box, the refused form with its Save on the screen, the manager and the question before a deletion lie whole on the screen',
  ].join('; ');
}

/**
 * BV-30: a formula that reads a name keeps its figure through the renaming of the sheet, of the
 * name and of the sheet again; a deletion asks, counts the formulas that break, which show
 * #NAME?, and one step back brings the name; a name of one sheet is offered there and nowhere else.
 */
async function lasts(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  await selectPlanned(page);
  await openNameForm(page);
  await nameField(page, 'Name').fill('Planned');
  await saveNameForm(page);
  await typeIntoCell(page, 8, 1, '=SUM(Planned)');
  await typeIntoCell(page, 8, 2, '=SUM(Planned)/2');
  const sum = figureOf(await cellText(page, 7, 1));
  const half = sum / 2;
  await waitForCellFigure(page, 8, 1, sum);
  await waitForCellFigure(page, 8, 2, half);

  // The sheet is given other letters: the name stands for the same cells under them.
  await renameSheet(page, LEDGER, 'Ledger');
  await openManager(page);
  const refers = await nameRow(page, 'Planned').locator('.og-names-refers').textContent();
  check(
    /(?:^|')Ledger(?:'|)!/.test(refers) && refers.endsWith('!$B$3:$B$7'),
    `Given other letters, the sheet's name is spelled "${refers}" in what the name stands for`
  );

  // The name is given other letters: its formulas read the new ones.
  await page.getByRole('button', { name: 'Edit Planned' }).click();
  await nameField(page, 'Name').fill('Budget');
  await page.locator(NAMES_PANEL).getByRole('button', { name: 'Save' }).click();
  await nameRow(page, 'Budget').waitFor({ state: 'visible' });
  await closeManager(page);
  const read = async (col) => {
    await cell(page, 8, col).click();
    return formulaBarValue(page);
  };
  for (const [col, formula] of [[1, '=SUM(Budget)'], [2, '=SUM(Budget)/2']]) {
    const kept = await read(col);
    check(kept === formula, `After the renaming the formula in column ${col + 1} reads "${kept}"`);
  }
  await waitForCellFigure(page, 8, 1, sum);
  await waitForCellFigure(page, 8, 2, half);

  // The deletion asks first and counts what breaks; what breaks shows #NAME?; one step back mends it.
  await openManager(page);
  await page.getByRole('button', { name: 'Delete Budget' }).click();
  const asked = await page.locator(NAMES_ALERT).textContent();
  check(
    asked === 'Delete the name "Budget"? 2 formulas read it and show #NAME? from then on.',
    `Before a deletion the manager asks "${asked}"`
  );
  await page.locator(NAMES_PANEL).getByRole('button', { name: 'Delete', exact: true }).click();
  await nameRow(page, 'Budget').waitFor({ state: 'detached' });
  await closeManager(page);
  await waitForCellText(page, 8, 1, '#NAME?');
  await waitForCellText(page, 8, 2, '#NAME?');
  await cell(page, 8, 1).click();
  await page.keyboard.press('Control+z');
  await waitForCellFigure(page, 8, 1, sum);
  await waitForCellFigure(page, 8, 2, half);
  const again = await formulaBarValue(page);
  check(again === '=SUM(Budget)', `After the step back the formula reads "${again}" instead of "=SUM(Budget)"`);

  // A name of one sheet is listed with its sheet, offered there, and nowhere else.
  await selectPlanned(page);
  await openNameForm(page);
  await nameField(page, 'Name').fill('Figures');
  await scopeField(page).selectOption({ label: 'Sheet: Ledger' });
  await saveNameForm(page);
  await openManager(page);
  const own = nameRow(page, 'Figures', true);
  const scope = await own.locator('.og-names-scope').textContent();
  check(scope === 'Sheet: Ledger', `The manager says of a name of the sheet that it belongs to "${scope}"`);
  const stood = await own.locator('.og-names-refers').textContent();
  check(stood.endsWith('!$B$3:$B$7'), `The manager says a name of the sheet stands for "${stood}"`);
  await closeManager(page);
  const here = (await offeredNames(page)).join('|');
  check(here === 'Figures|Budget', `On its own sheet the list beside the Name Box offers "${here}"`);
  await openSheet(page, 'Summary');
  const elsewhere = (await offeredNames(page)).join('|');
  check(elsewhere === 'Budget', `On another sheet the list beside the Name Box offers "${elsewhere}"`);
  await openSheet(page, 'Ledger');
  const back = (await offeredNames(page)).join('|');
  check(back === 'Figures|Budget', `Back on its own sheet the list beside the Name Box offers "${back}"`);

  // The Name Box takes a name by its letters, in lower case as in upper, and goes to its cells.
  await page.locator(NAME_BOX).fill('figures');
  await page.locator(NAME_BOX).press('Enter');
  const shown = await page.locator(NAME_BOX).inputValue();
  check(shown === 'Figures', `After the way to a name the Name Box shows "${shown}"`);

  // The sheet is given other letters again: the name of the sheet follows.
  await renameSheet(page, 'Ledger', 'Books');
  await openManager(page);
  check(
    (await nameRow(page, 'Figures', true).locator('.og-names-scope').textContent()) === 'Sheet: Books',
    'The sheet of a name does not follow the sheet into its new letters'
  );
  await closeManager(page);
  await waitForCellFigure(page, 8, 1, sum);
  return [
    'two formulas read a name and keep their figures through the renaming of the sheet, of the name and of the sheet again',
    'the manager says which sheet a name belongs to, and the list beside the Name Box offers a name of one sheet there and nowhere else',
    'a deletion asks first and counts the formulas that break, which show #NAME?; one step back brings the name and the figures',
    'the Name Box goes to a name by its letters, in lower case as in upper',
  ].join('; ');
}

export const NAMES_OBJECTIONS = [
  {
    id: 'BV-29',
    objection: 'A name that breaks a rule is taken, or the form of a name refuses one without a word, or its dialog is cut on a phone',
    run: validated,
    ownContexts: true,
  },
  {
    id: 'BV-30',
    objection: 'A formula that reads a name breaks when the name or its sheet is changed, or a deletion takes figures away without a word',
    run: lasts,
  },
];
