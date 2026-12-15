/**
 * Walkthrough 1 — the first steps in a sheet: typing, selecting, the name box, the formula bar,
 * the fill handle, formatting from the Home ribbon, a second sheet, and the help.
 */

import { check } from '../lib/harness.mjs';
import { addSheet, cell, dragFill, dragRange, t, waitForCellFigure, waitForCellMatch, waitForCellText } from './_ui.mjs';

const nameBox = (page) => page.getByLabel(t('formula.nameBoxAria'));
const formulaBar = (page) => page.getByLabel(t('formula.aria'));

/** Types into the cell that is active, the way a user does who never looks at the mouse. */
async function type(page, text) {
  await page.keyboard.type(text, { delay: 70 });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
}

export default {
  id: 'first-steps',
  async run(page, rec, { namePoster }) {
    await rec.wait(400);

    await rec.mark(
      'Ein Klick in eine Zelle, und Sie tippen. Tab geht nach rechts, Enter nach unten.',
      'Click a cell and type. Tab moves right, Enter moves down.'
    );
    await rec.pressAt(await rec.centreOf(cell(page, 0, 0)));
    await page.keyboard.type('Artikel', { delay: 70 });
    await page.keyboard.press('Tab');
    await page.keyboard.type('Preis', { delay: 70 });
    await page.keyboard.press('Tab');
    await page.keyboard.type('Anzahl', { delay: 70 });
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    for (const [col, text] of ['Artikel', 'Preis', 'Anzahl'].entries()) await waitForCellText(page, 0, col, text);

    await rec.mark(
      'Eine Liste wächst Spalte für Spalte: tippen, Enter, tippen, Enter.',
      'A list grows column by column: type, Enter, type, Enter.'
    );
    await rec.pressAt(await rec.centreOf(cell(page, 1, 0)), { after: 150 });
    await type(page, 'Notizbuch');
    await type(page, 'Stift');
    await type(page, 'Mappe');
    await rec.pressAt(await rec.centreOf(cell(page, 1, 1)), { after: 150 });
    await type(page, '4');
    await type(page, '2');
    await type(page, '6');
    await rec.pressAt(await rec.centreOf(cell(page, 1, 2)), { after: 150 });
    await type(page, '10');
    await type(page, '30');
    await type(page, '5');
    await waitForCellText(page, 3, 0, 'Mappe');
    await waitForCellFigure(page, 3, 2, 5);

    await rec.mark(
      'Ein Bereich wird mit der Maus markiert: anklicken, halten, ziehen.',
      'Select a range with the mouse: click, hold, drag.'
    );
    await dragRange(rec, page, { row: 1, col: 0 }, { row: 3, col: 2 });

    await rec.mark(
      'Das Namensfeld zeigt, was markiert ist. Eine Adresse eintippen und Enter springt hin.',
      'The name box shows the selection. Type an address and press Enter to jump there.'
    );
    await rec.click(nameBox(page));
    await page.keyboard.press('Control+a');
    await page.keyboard.type('D1', { delay: 90 });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    await type(page, 'Umsatz');

    await rec.mark(
      'Formeln stehen in der Bearbeitungszeile über dem Blatt, immer mit einem Gleichheitszeichen.',
      'Formulas go into the formula bar above the sheet, always starting with an equals sign.'
    );
    await rec.click(formulaBar(page));
    await page.keyboard.type('=B2*C2', { delay: 90 });
    await page.keyboard.press('Enter');
    await waitForCellFigure(page, 1, 3, 40);

    await rec.mark(
      'Das kleine Quadrat heißt Ausfüllkästchen: packen, ziehen, und die Formel passt sich an.',
      'The small square is the fill handle: grab it, drag it, and the formula adapts.'
    );
    await rec.pressAt(await rec.centreOf(cell(page, 1, 3)), { after: 150 });
    await dragFill(rec, page, { row: 3, col: 3 });
    await waitForCellFigure(page, 3, 3, 30);

    await rec.mark(
      'Markieren und im Register Start formatieren: Währung für die Preise.',
      'Select, then format on the Home ribbon: currency for the prices.'
    );
    const numFmt = page.locator(`select[aria-label="${t('toolbar.numFmtAria')}"]`);
    await dragRange(rec, page, { row: 1, col: 1 }, { row: 3, col: 1 });
    await rec.hover(numFmt);
    await numFmt.selectOption({ label: t('toolbar.fmtCurrency') });
    await waitForCellMatch(page, 1, 1, /^4,00\s*€$/);
    await dragRange(rec, page, { row: 1, col: 3 }, { row: 3, col: 3 });
    await rec.hover(numFmt);
    await numFmt.selectOption({ label: t('toolbar.fmtCurrency') });
    await waitForCellMatch(page, 1, 3, /^40,00\s*€$/);
    await rec.wait(400);

    await rec.mark('Eine Überschrift darf auffallen: markieren und Fett drücken.', 'A heading may stand out: select it and press Bold.');
    await dragRange(rec, page, { row: 0, col: 0 }, { row: 0, col: 3 });
    await rec.click(page.getByRole('button', { name: t('toolbar.bold'), exact: true }));
    await page.waitForTimeout(500);
    namePoster();

    await rec.mark(
      'Ein neues Blatt kommt mit dem Plus unter dem Tabellenblatt; ein Doppelklick auf den Reiter benennt es um.',
      'The plus sign below the sheet adds a sheet; a double-click on its tab renames it.'
    );
    await addSheet(page, rec, 'Berechnung');

    await rec.mark(
      'Hilfe gibt es jederzeit: F1 öffnet das Hilfe-Center mit Tastenkürzeln, Formeln, Videos und Glossar.',
      'Help is one key away: F1 opens the Help Center with shortcuts, formulas, videos and a glossary.'
    );
    await page.keyboard.press('F1');
    await page.locator('[role="dialog"]').first().waitFor();
    await rec.wait(1800);
  },
};
