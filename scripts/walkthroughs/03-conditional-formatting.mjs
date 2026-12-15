/**
 * Walkthrough 3 — conditional formatting: a rule for duplicate values, a colour scale, data bars,
 * and a rule on a cell value, on the sheet of one table.
 */

import { check } from '../lib/harness.mjs';
import { dragRange, enter, t } from './_ui.mjs';

const DIALOG = '[role="dialog"][aria-label="Bedingte Formatierung"]';

export default {
  id: 'conditional-formatting',
  async run(page, rec, { namePoster }) {
    await rec.wait(400);

    await rec.mark(
      'Eine Tabelle mit Kunden, Umsatz und Veränderung: gleich bekommt sie Regeln.',
      'A table of customers, revenue and change: rules are about to go onto it.'
    );
    await enter(page, rec, 0, 0, 'Kunde');
    await enter(page, rec, 0, 1, 'Umsatz');
    await enter(page, rec, 0, 2, 'Veränderung');
    await enter(page, rec, 1, 0, 'Alpha');
    await enter(page, rec, 1, 1, '92');
    await enter(page, rec, 1, 2, '-25');
    await enter(page, rec, 2, 0, 'Beta');
    await enter(page, rec, 2, 1, '65');
    await enter(page, rec, 2, 2, '40');
    await enter(page, rec, 3, 0, 'alpha');
    await enter(page, rec, 3, 1, '45');
    await enter(page, rec, 3, 2, '85');
    await enter(page, rec, 4, 0, 'Gamma');
    await enter(page, rec, 4, 1, '15');
    await enter(page, rec, 4, 2, '120');

    /** Marks a range and opens the rule dialog for it. */
    const openRules = async (from, to) => {
      await dragRange(rec, page, from, to);
      await rec.click(page.getByRole('button', { name: t('toolbar.conditional'), exact: true }));
      await page.locator(DIALOG).waitFor();
      await rec.wait(300);
    };
    const dialog = () => page.locator(DIALOG);
    const choose = async (kind) => {
      const select = dialog().locator('.og-cond-field select').first();
      await rec.hover(select);
      await select.selectOption(kind);
      await rec.wait(400);
    };
    const addRule = async () => {
      await rec.click(dialog().getByRole('button', { name: t('cond.add') }));
      await rec.wait(300);
    };
    const closeRules = async () => {
      await page.keyboard.press('Escape');
      await page.locator(DIALOG).waitFor({ state: 'detached' });
      await rec.wait(500);
    };

    await rec.mark(
      'Doppelte Werte: Bereich markieren, Start ▸ Bedingt, Regel „Doppelte Werte“, eine Farbe – und „Regel hinzufügen“.',
      'Duplicate values: select the range, Home ▸ Conditional, rule "Duplicate values", a colour — and "Add rule".'
    );
    await openRules({ row: 1, col: 0 }, { row: 4, col: 0 });
    await choose('duplicateValues');
    await rec.click(dialog().locator('[role="radio"][aria-label="#FCE4D6"]'));
    await addRule();
    await closeRules();

    await rec.mark(
      'Eine 2-Farben-Skala färbt die Umsätze vom kleinsten zum größten Wert.',
      'A two-colour scale tints the revenue from the smallest to the largest value.'
    );
    await openRules({ row: 1, col: 1 }, { row: 4, col: 1 });
    await choose('colorScale');
    await addRule();
    await closeRules();

    await rec.mark(
      'Datenbalken zeichnen die Veränderung in die Zelle: negativ nach links, positiv nach rechts.',
      'Data bars draw the change into the cell: negative to the left, positive to the right.'
    );
    await openRules({ row: 1, col: 2 }, { row: 4, col: 2 });
    await choose('dataBar');
    await addRule();
    await closeRules();

    await rec.mark(
      'Eine Bedingung auf den Zellwert: „mindestens 60“ bekommt eine eigene Füllung.',
      'A condition on the cell value: "at least 60" gets a fill of its own.'
    );
    await openRules({ row: 1, col: 1 }, { row: 4, col: 1 });
    await choose('cellValue');
    const operator = dialog().locator('.og-cond-field select').nth(1);
    await rec.hover(operator);
    await operator.selectOption('greaterOrEqual');
    await rec.wait(300);
    const value = dialog().locator('.og-cond-field input[type="text"]').first();
    await rec.click(value);
    await page.keyboard.type('60', { delay: 110 });
    await rec.click(dialog().locator('[role="radio"][aria-label="#FFF2CC"]'));
    await addRule();
    await rec.wait(500);

    await rec.mark(
      'Die Regeln des Blatts stehen in demselben Dialog: bearbeiten, umsortieren oder entfernen.',
      'The rules of the sheet stand in the same dialog: edit, reorder or remove them.'
    );
    const listed = dialog().getByRole('button', { name: new RegExp(t('cond.remove')) });
    check((await listed.count()) === 4, `The dialog lists ${await listed.count()} rules instead of 4`);
    await rec.wait(2200);
    await page.keyboard.press('Escape');
    await page.locator(DIALOG).waitFor({ state: 'detached' });

    await rec.mark(
      'Vier Regeln, live auf dem Blatt: die Werte bleiben, wie sie sind.',
      'Four rules, live on the sheet: the values stay as they are.'
    );
    namePoster();
    await rec.wait(2200);
  },
};
