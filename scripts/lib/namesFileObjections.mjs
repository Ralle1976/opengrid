/**
 * scripts/lib/namesFileObjections.mjs — what a buyer fears of the names once the workbook leaves
 * the grid: that an XLSX or an ODS file loses them, the comment of one or the sheet one belongs
 * to; and that a file made elsewhere keeps its names to itself, so that its formulas show #NAME?
 * where their figures were. The objection is refuted against the built app.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS_DIR, check } from './harness.mjs';
import { cell, cellText, figureOf, formulaBarValue, typeIntoCell, waitForCellFigure, waitForCellText } from './grid.mjs';
import { downloadFromClick, zipEntry } from './downloads.mjs';
import { LEDGER, LEDGER_TOTAL } from './sample.mjs';
import { exportAs } from './topBar.mjs';
import { importFile } from './fileProof.mjs';
import { WORTH, excelSpelled, libreofficeSpelled } from './namesFiles.mjs';
import {
  NAMES_PANEL,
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

const NOTICE = '.og-notice-text';
const COMMENT = 'the plan of the quarter';
const CELLS = '!$B$3:$B$7';

/** What a file has to hold of the names: the part of the package, and the text of the names in it. */
const CARRIED = {
  xlsx: [
    ['xl/workbook.xml', /<definedName name="Budget" comment="the plan of the quarter">/],
    ['xl/workbook.xml', /<definedName name="Figures" localSheetId="0">/],
    ['xl/worksheets/sheet1.xml', /<f[^>]*>SUM\(Budget\)<\/f>/],
  ],
  ods: [
    ['content.xml', /<table:named-(?:range|expression) table:name="Budget" og:comment="the plan of the quarter"/],
    ['content.xml', /<table:named-(?:range|expression) table:name="Figures"/],
    ['content.xml', /table:formula="of:=SUM\(Budget\)"/],
  ],
};

/** The names of the open workbook as the manager lists them after a file gave it back. */
async function listedAsFromFile(page, format, file, sum) {
  const listed = (await listedNames(page)).join('|');
  check(listed === 'Figures|Budget', `Read back from the ${format} file the manager lists "${listed}"`);
  const note = await nameRow(page, 'Budget').locator('.og-names-comment').textContent();
  check(note === COMMENT, `Read back from the ${format} file the comment of "Budget" is "${note}"`);
  const own = nameRow(page, 'Figures', true);
  const scope = await own.locator('.og-names-scope').textContent();
  check(scope === `Sheet: ${LEDGER}`, `Read back from the ${format} file "Figures" belongs to "${scope}"`);
  const stood = await own.locator('.og-names-refers').textContent();
  check(stood.endsWith(CELLS), `Read back from the ${format} file "Figures" stands for "${stood}"`);
  await closeManager(page);
  await cell(page, 8, 1).click();
  const formula = await formulaBarValue(page);
  check(formula === '=SUM(Budget)', `Read back from ${file} the formula reads "${formula}"`);
  await waitForCellFigure(page, 8, 1, sum);
  return `${format}: "Budget" with its comment and "Figures" with its sheet are written where the format keeps its names and read back, and the formula that reads "Budget" is worth ${sum} again`;
}

/** Gives the planned figures a name of the workbook and one of their sheet, and reads the first in a formula. */
async function named(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  await selectPlanned(page);
  await openNameForm(page);
  await nameField(page, 'Name').fill('Budget');
  await nameField(page, 'Comment').fill(COMMENT);
  await saveNameForm(page);
  await selectPlanned(page);
  await openNameForm(page);
  await nameField(page, 'Name').fill('Figures');
  await scopeField(page).selectOption({ label: `Sheet: ${LEDGER}` });
  await saveNameForm(page);
  await typeIntoCell(page, 8, 1, '=SUM(Budget)');
}

/**
 * BV-31: the names of a workbook are written into its XLSX and its ODS file where each format
 * keeps them, and read back with what they stand for; two files made elsewhere are read with
 * their name, which a new formula reads; a name that points into another file is left out with
 * a sentence, and the formula that read it shows #NAME?.
 */
async function carried(page) {
  await named(page);
  const sum = figureOf(await cellText(page, 7, 1));
  await waitForCellFigure(page, 8, 1, sum);
  const said = [];

  // The two files go by different names: an import counts as done once the title carries the
  // name of its file, which the title of the workbook read before would say too early.
  for (const [format, file] of [
    ['xlsx', 'names-kept.xlsx'],
    ['ods', 'names-returned.ods'],
  ]) {
    const { bytes } = await downloadFromClick(page, () => exportAs(page, format));
    for (const [entry, text] of CARRIED[format]) {
      check(text.test(zipEntry(bytes, entry) ?? ''), `The ${format} file does not carry in ${entry}: ${text}`);
    }
    const filePath = path.join(ARTIFACTS_DIR, file);
    fs.writeFileSync(filePath, bytes);
    await importFile(page, filePath);
    await openManager(page);
    said.push(await listedAsFromFile(page, format, file, sum));
  }

  for (const [file, bytes, elsewhere] of [
    ['excel-spelled.xlsx', excelSpelled(), 'Elsewhere'],
    ['libreoffice-spelled.ods', libreofficeSpelled(), null],
  ]) {
    const filePath = path.join(ARTIFACTS_DIR, file);
    fs.writeFileSync(filePath, bytes);
    await importFile(page, filePath);
    if (elsewhere) {
      const note = await page.locator(NOTICE).textContent();
      check(
        note ===
          `The name "${elsewhere}" of the file was not taken over, for what it stands for reaches out of the workbook. Formulas that use it show #NAME?.`,
        `A name that points into another file is left out with "${note}"`
      );
      await page.locator('.og-notice-dismiss').click();
    }
    await openManager(page);
    const listed = (await listedNames(page)).join('|');
    check(listed === 'Revenue', `Read from ${file} the manager lists "${listed}"`);
    const stood = await nameRow(page, 'Revenue').locator('.og-names-refers').textContent();
    check(stood.endsWith('!$A$1:$A$4'), `Read from ${file} "Revenue" stands for "${stood}"`);
    await closeManager(page);
    await cell(page, 4, 0).click();
    const formula = await formulaBarValue(page);
    check(formula === '=SUM(Revenue)', `Read from ${file} the formula reads "${formula}"`);
    // The file says 999 where the name is worth 1000: the figure is worked out, not taken over.
    await waitForCellFigure(page, 4, 0, WORTH);
    await typeIntoCell(page, 5, 0, '=SUM(Revenue)*2');
    await waitForCellFigure(page, 5, 0, WORTH * 2);
    if (elsewhere) {
      await waitForCellText(page, 4, 1, '#NAME?');
      said.push(`${file}: "Revenue" is read, its formula is worked out to ${WORTH} where the file says 999, a new formula reads the name, and "Elsewhere" is left out with a sentence while its formula shows #NAME?`);
    } else {
      said.push(`${file}: "Revenue" is read, its formula is worked out to ${WORTH} where the file says 999, and a new formula reads the name`);
    }
  }
  return said.join('; ');
}

export const NAMES_FILE_OBJECTIONS = [
  {
    id: 'BV-31',
    objection:
      'The names are lost on the way through an XLSX or an ODS file, or the names of a file made elsewhere show #NAME? once imported',
    run: carried,
  },
];
