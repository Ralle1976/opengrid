/**
 * scripts/lib/namesProof.mjs — the defined names in the visual proof: the list beside the Name
 * Box, the form that gives the selected cells a name, a formula that reads the name, the manager
 * with its renaming and its question before a deletion, and the names of a workbook that comes
 * back from its XLSX and its ODS file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS_DIR, check, clippedTexts } from './harness.mjs';
import { cell, cellText, figureOf, formulaBarValue, typeIntoCell, waitForCellFigure } from './grid.mjs';
import { downloadFromClick, zipEntry } from './downloads.mjs';
import { exportAs } from './topBar.mjs';
import { importFile } from './fileProof.mjs';

const MENU = '[role="menu"]';
const NOTICE = '.og-notice-text';

/** The dialog of the names: the list of the manager or the form of one name, never both. */
export const NAMES_PANEL = '.og-names-panel';
/** The Name Box at the head of the formula bar. */
export const NAME_BOX = 'input[aria-label="Name box: defined name, cell address or range"]';
/** The sentence that says why a name was refused, or what a deletion asks. */
export const NAMES_ALERT = `${NAMES_PANEL} [role="alert"]`;

/**
 * The row of a name in the list of the manager: one of the workbook, or — asked for with
 * `ofSheet` — one that belongs to a sheet, whatever its sheet's key.
 */
export const nameRow = (page, name, ofSheet = false) =>
  page.locator(
    ofSheet
      ? `${NAMES_PANEL} tbody tr[data-name="${name}"]`
      : `${NAMES_PANEL} tr[data-name="${name}"][data-sheet=""]`
  );
/** The field of the form of a name, by the word it is labelled with. */
export const nameField = (page, label) => page.locator(NAMES_PANEL).getByLabel(label, { exact: true });
/** The list that says whether a name belongs to the workbook or to one sheet. */
export const scopeField = (page) => page.locator(`${NAMES_PANEL} select`);
/** The names the manager lists, one per row, in its order. */
export const listedNames = (page) =>
  page.locator(`${NAMES_PANEL} tbody tr[data-name]`).evaluateAll((rows) => rows.map((row) => row.dataset.name));

/** Selects the five planned figures of the ledger (B3:B7). */
export async function selectPlanned(page) {
  await cell(page, 2, 1).click();
  await cell(page, 6, 1).click({ modifiers: ['Shift'] });
}

/** Opens the form that gives the selected cells a name, from the list beside the Name Box. */
export async function openNameForm(page) {
  await page.locator('[data-menu="names"]').click();
  await page.locator('[data-name-define]').click();
  await page.locator(NAMES_PANEL).waitFor({ state: 'visible' });
}

/** Saves the form beside the Name Box; the panel goes, and the sheet has the name. */
export async function saveNameForm(page) {
  await page.locator(NAMES_PANEL).getByRole('button', { name: 'Save' }).click();
  await page.locator(NAMES_PANEL).waitFor({ state: 'detached' });
}

/** Opens the manager of the names with its keys. */
export async function openManager(page) {
  await page.keyboard.press('Control+F3');
  await page.locator(NAMES_PANEL).waitFor({ state: 'visible' });
}

/** Puts the manager away with its keys; the sheet has them back. */
export async function closeManager(page) {
  await page.keyboard.press('Escape');
  await page.locator(NAMES_PANEL).waitFor({ state: 'detached' });
}

/**
 * Gives the five planned figures of the ledger (B3:B7) a name from the list beside the Name
 * Box, reads the name in a formula, follows it through its renaming in the manager and asks
 * before its deletion. On a desktop the names travel through an XLSX and an ODS file and back.
 */
export async function namesProof(page, shoot, prefix = '') {
  await selectPlanned(page);

  // The list beside the Name Box offers the two ways to a name, with nothing cut off.
  await page.locator('[data-menu="names"]').click();
  await page.locator(MENU).waitFor({ state: 'visible' });
  const offered = await page.locator(`${MENU} [role="menuitem"]`).allTextContents();
  check(
    offered.join('|') === 'Define a name…|Manage names…',
    `The list beside the Name Box offers "${offered.join('|')}" instead of its two ways to a name`
  );
  const cut = await clippedTexts(page, '.og-menu-item');
  check(cut.length === 0, `The list of the names cuts off an entry: ${cut.join(', ')}`);
  await shoot(page, `${prefix}names-list`, MENU);

  // The form takes the selection as what the name stands for.
  await page.locator('[data-name-define]').click();
  await page.locator(NAMES_PANEL).waitFor({ state: 'visible' });
  const refers = await nameField(page, 'Refers to').inputValue();
  check(refers === 'B3:B7', `The form of a new name opens on "${refers}" instead of the selection "B3:B7"`);
  await nameField(page, 'Name').fill('Planned');
  await shoot(page, `${prefix}namedrange-define`, NAMES_PANEL);
  await saveNameForm(page);
  const said = await page.locator(NOTICE).textContent();
  check(said === 'The name "Planned" is defined.', `After a name is saved the note says "${said}"`);
  check((await page.locator(NAME_BOX).inputValue()) === 'Planned', 'The Name Box does not show the name of the cells it selected');

  // A formula reads the name, and is worth what the figures are together. The new cell wears
  // no format, where the total of the sheet does: the figure is compared, not its dress.
  await typeIntoCell(page, 8, 1, '=SUM(Planned)');
  const total = figureOf(await cellText(page, 7, 1));
  await waitForCellFigure(page, 8, 1, total);
  await cell(page, 8, 1).click();
  check(
    (await formulaBarValue(page)) === '=SUM(Planned)',
    `The formula bar shows "${await formulaBarValue(page)}" instead of "=SUM(Planned)"`
  );
  await shoot(page, `${prefix}namedrange-use`);

  // The manager lists the name, and the keys reach it.
  await page.keyboard.press('Escape');
  await openManager(page);
  const scope = await nameRow(page, 'Planned').locator('.og-names-scope').textContent();
  check(scope === 'Workbook', `A name without a sheet of its own is listed as "${scope}" instead of "Workbook"`);
  const shown = await nameRow(page, 'Planned').locator('.og-names-refers').textContent();
  check(
    shown.endsWith('!$B$3:$B$7'),
    `The manager says the name stands for "${shown}" instead of the cells with their sheet in front`
  );
  await shoot(page, `${prefix}namedrange-list`, NAMES_PANEL);

  // A renaming follows the name into its formulas, and a comment travels with it.
  await page.getByRole('button', { name: 'Edit Planned' }).click();
  await nameField(page, 'Name').fill('Budget');
  await nameField(page, 'Comment').fill('the plan of the quarter');
  await shoot(page, `${prefix}namedrange-rename`, NAMES_PANEL);
  await page.locator(NAMES_PANEL).getByRole('button', { name: 'Save' }).click();
  await nameRow(page, 'Budget').waitFor({ state: 'visible' });
  check((await nameRow(page, 'Planned').count()) === 0, 'After its renaming the manager still lists the name under its old letters');
  check(
    (await nameRow(page, 'Budget').locator('.og-names-comment').textContent()) === 'the plan of the quarter',
    'The manager does not show the comment of a name'
  );

  // The deletion asks first, and counts the formulas that break.
  await page.getByRole('button', { name: 'Delete Budget' }).click();
  const asked = await page.locator(NAMES_ALERT).textContent();
  check(
    asked === 'Delete the name "Budget"? One formula reads it and shows #NAME? from then on.',
    `Before a name is deleted the manager asks "${asked}"`
  );
  await shoot(page, `${prefix}namedrange-delete`, NAMES_PANEL);
  await page.locator(NAMES_PANEL).getByRole('button', { name: 'Keep' }).click();
  await closeManager(page);
  await cell(page, 8, 1).click();
  check((await formulaBarValue(page)) === '=SUM(Budget)', `After the renaming the formula reads "${await formulaBarValue(page)}" instead of "=SUM(Budget)"`);
  check(
    figureOf(await cellText(page, 8, 1)) === total,
    `After the renaming the formula is worth "${await cellText(page, 8, 1)}" instead of ${total}`
  );

  // On a phone the files are not the point here; the names of a file are proven on the desktop.
  if (prefix) return;

  // The two files go by different names: an import counts as done once the title carries
  // the name of its file, which the title of the workbook read before would say too early.
  for (const [format, entry, file] of [
    ['xlsx', 'xl/workbook.xml', 'names-as.xlsx'],
    ['ods', 'content.xml', 'names-back.ods'],
  ]) {
    const { bytes } = await downloadFromClick(page, () => exportAs(page, format));
    const xml = zipEntry(bytes, entry) ?? '';
    check(xml.includes('Budget'), `The ${format} file does not carry the name "Budget" in ${entry}`);
    const filePath = path.join(ARTIFACTS_DIR, file);
    fs.writeFileSync(filePath, bytes);
    await importFile(page, filePath);
    await page.keyboard.press('Control+F3');
    await nameRow(page, 'Budget').waitFor({ state: 'visible' });
    const again = await nameRow(page, 'Budget').locator('.og-names-refers').textContent();
    check(again.endsWith('!$B$3:$B$7'), `Read back from the ${format} file the name stands for "${again}"`);
    await shoot(page, `namedrange-${format}`, NAMES_PANEL);
    await closeManager(page);
    await cell(page, 8, 1).click();
    const formula = await formulaBarValue(page);
    check(formula === '=SUM(Budget)', `Read back from the ${format} file the formula reads "${formula}" instead of "=SUM(Budget)"`);
    await waitForCellFigure(page, 8, 1, total);
  }
}
