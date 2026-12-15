/**
 * Walkthrough 2 — formulas: a formula typed into a cell, the completion in the formula bar, the
 * fill handle with relative references, a format on a result, the formula guide (fx), and a
 * reference to another sheet.
 */

import { check } from '../lib/harness.mjs';
import { addSheet, cell, dragFill, dragRange, enter, t, waitForCellMatch, waitForCellText } from './_ui.mjs';

const formulaBar = (page) => page.getByLabel(t('formula.aria'));

export default {
  id: 'formulas',
  async run(page, rec, { namePoster }) {
    await rec.wait(400);

    await rec.mark(
      'Drei Monate mit Umsatz: die Grundlage für die ersten Formeln.',
      'Three months of revenue: the ground for the first formulas.'
    );
    await enter(page, rec, 0, 0, 'Monat');
    await enter(page, rec, 0, 1, 'Umsatz');
    await enter(page, rec, 1, 0, 'Januar');
    await enter(page, rec, 1, 1, '1200');
    await enter(page, rec, 2, 0, 'Februar');
    await enter(page, rec, 2, 1, '950');
    await enter(page, rec, 3, 0, 'März');
    await enter(page, rec, 3, 1, '1400');
    await enter(page, rec, 4, 0, 'Summe');
    await waitForCellText(page, 3, 1, '1400');

    await rec.mark(
      'Eine Formel beginnt mit =. SUMME addiert einen Bereich; die deutschen Namen gelten.',
      'A formula starts with =. SUMME adds a range; the German names count.'
    );
    await rec.pressAt(await rec.centreOf(cell(page, 4, 1)), { after: 150 });
    await page.keyboard.type('=SUMME(B2:B4)', { delay: 80 });
    await rec.wait(500);
    await page.keyboard.press('Enter');
    await waitForCellText(page, 4, 1, '3550');

    await rec.mark(
      'Die Bearbeitungszeile vervollständigt den Funktionsnamen: Tab übernimmt den Vorschlag.',
      'The formula bar completes the name of a function: Tab takes the suggestion.'
    );
    await enter(page, rec, 0, 2, 'Pro Tag');
    await rec.click(formulaBar(page));
    await page.keyboard.type('=rund', { delay: 110 });
    await page.locator('.og-formula-suggest').waitFor();
    await rec.wait(700);
    await page.keyboard.press('Tab');
    await page.keyboard.type('B2/30;2)', { delay: 80 });
    await rec.wait(400);
    await page.keyboard.press('Enter');
    await waitForCellText(page, 1, 2, '40');

    await rec.mark(
      'Das Ausfüllkästchen nimmt die Formel mit: aus B2 wird B3, dann B4.',
      'The fill handle carries the formula along: B2 becomes B3, then B4.'
    );
    await rec.pressAt(await rec.centreOf(cell(page, 1, 2)), { after: 150 });
    await dragFill(rec, page, { row: 3, col: 2 });
    await waitForCellText(page, 3, 2, '46.67');

    await rec.mark(
      'Wachstum gegenüber dem Vormonat: geteilt, minus eins – und als Prozent formatiert.',
      'Growth against the month before: divided, minus one — and formatted as a percent.'
    );
    await enter(page, rec, 0, 3, 'Wachstum');
    await enter(page, rec, 2, 3, '=B3/B2-1');
    await enter(page, rec, 3, 3, '=B4/B3-1');
    await dragRange(rec, page, { row: 2, col: 3 }, { row: 3, col: 3 });
    const numFmt = page.locator(`select[aria-label="${t('toolbar.numFmtAria')}"]`);
    await rec.hover(numFmt);
    await numFmt.selectOption({ label: t('toolbar.fmtPercent') });
    await waitForCellMatch(page, 2, 3, /^-20\.8%$/);
    await rec.wait(400);
    namePoster();

    await rec.mark(
      'Der Formelführer (fx) erklärt jede Funktion. „Beispiel einfügen“ schreibt die Formel des Beispiels in die aktive Zelle.',
      'The formula guide (fx) explains every function. "Insert example" writes the example into the active cell.'
    );
    await rec.pressAt(await rec.centreOf(cell(page, 5, 2)), { after: 150 });
    await rec.click(page.locator('.og-fx-button'));
    const search = page.getByLabel(t('formula.catalogSearch'));
    await rec.click(search);
    await page.keyboard.type('summe', { delay: 90 });
    await rec.wait(300);
    await rec.click(page.locator('button.og-fx-cat-chip', { hasText: t('formula.cat.math') }));
    await rec.wait(300);
    await rec.click(page.getByRole('button', { name: t('formula.insertExample') }).first());
    await waitForCellText(page, 5, 2, '5900');

    await rec.mark(
      'Der Bereich passt noch nicht? In der Bearbeitungszeile ändern und Enter.',
      'The range does not fit yet? Change it in the formula bar and press Enter.'
    );
    check((await formulaBar(page).inputValue()) === '=SUMME(B3:B7)', 'The example is not the one the scenario knows');
    await rec.click(formulaBar(page));
    await page.keyboard.press('Control+a');
    await page.keyboard.type('=SUMME(B2:B4)', { delay: 80 });
    await page.keyboard.press('Enter');
    await waitForCellText(page, 5, 2, '3550');

    await rec.mark(
      'Ein Bezug auf ein anderes Blatt nennt das Blatt vor dem Ausrufezeichen: =Sheet1!B5.',
      'A reference to another sheet names the sheet before the exclamation mark: =Sheet1!B5.'
    );
    await addSheet(page, rec, 'Auswertung');
    await enter(page, rec, 0, 0, '=Sheet1!B5');
    await waitForCellText(page, 0, 0, '3550');
    await rec.wait(800);
  },
};
