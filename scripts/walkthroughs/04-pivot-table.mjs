/**
 * Walkthrough 4 — a pivot table: the source range, the form with its rows, columns and values,
 * the sheet it builds, and the refresh after a figure of the source changes.
 */

import { check } from '../lib/harness.mjs';
import { dragRange, enter, ribbonTab, t, typeBlock } from './_ui.mjs';

const DIALOG = '[role="dialog"][aria-label="Pivot-Tabelle"]';
const LIST = '.pivot-dialog__field-list';
const ITEM = '.pivot-dialog__field-item';
const ADD_MENU = '.pivot-dialog__add-menu-list';

export default {
  id: 'pivot-table',
  async run(page, rec, { namePoster }) {
    await rec.wait(400);

    await rec.mark(
      'Eine Liste mit Produkt, Region, Monat und Betrag: die Quelle der Pivot-Tabelle.',
      'A list of product, region, month and amount: the source of the pivot table.'
    );
    await typeBlock(
      page,
      [
        [0, ['Produkt', 'Region', 'Monat', 'Betrag']],
        [1, ['Apfel', 'Nord', 'Jan', '100']],
        [2, ['Apfel', 'Süd', 'Jan', '120']],
        [3, ['Birne', 'Nord', 'Jan', '80']],
        [4, ['Birne', 'Süd', 'Feb', '90']],
        [5, ['Apfel', 'Nord', 'Feb', '110']],
      ],
      { delay: 14 }
    );

    await rec.mark(
      'Den Quellbereich markieren, Kopfzeile mit dazu – dann Einfügen ▸ Pivot-Tabelle.',
      'Select the source range, the heading row included — then Insert ▸ Pivot table.'
    );
    await dragRange(rec, page, { row: 0, col: 0 }, { row: 5, col: 3 });
    await ribbonTab(rec, page, 'insert');
    await rec.click(page.locator('.og-ribbon-strip [data-pivot="insert"]'));
    await page.locator(DIALOG).waitFor();
    check((await page.locator('#pivot-source').inputValue()).endsWith('!A1:D6'), 'The form did not take the marked block as its source');
    await rec.wait(600);

    await rec.mark(
      'Die Felder zuordnen: Produkt in die Zeilen, Monat in die Spalten, Betrag in die Werte.',
      'Place the fields: product into rows, month into columns, amount into values.'
    );
    const addField = async (title, name) => {
      const list = page.locator(LIST, { hasText: title });
      await rec.click(list.locator(`button[aria-label="${t('pivot.field.add')}"]`));
      await rec.click(page.locator(`${ADD_MENU} [role="option"]`, { hasText: name }));
      await list.locator(ITEM, { hasText: name }).waitFor();
    };
    await addField(t('pivot.field.rows'), 'Produkt');
    await addField(t('pivot.field.columns'), 'Monat');
    await addField(t('pivot.field.values'), 'Betrag');
    await rec.wait(400);

    await rec.mark(
      'Zeilensummen und Spaltensummen anklicken – und „Pivot-Tabelle erstellen“.',
      'Tick row totals and column totals — and "Create pivot table".'
    );
    for (const name of [t('pivot.field.totalsRows'), t('pivot.field.totalsColumns')]) {
      await rec.click(page.getByRole('checkbox', { name }));
    }
    await rec.click(page.getByRole('button', { name: t('pivot.command.insert') }));
    await page.locator(DIALOG).waitFor({ state: 'detached' });
    await page.locator('[role="gridcell"][title="500"]').first().waitFor();
    await rec.wait(800);

    await rec.mark(
      'Die Pivot-Tabelle steht auf einem eigenen Blatt: Summen je Produkt und Monat, das Gesamt am Ende.',
      'The pivot table stands on a sheet of its own: totals per product and month, the grand total at the end.'
    );
    namePoster();
    await rec.wait(2000);

    await rec.mark(
      'Die Pivot-Tabelle liest ihre Quelle nur beim Bauen und beim Aktualisieren – nicht bei jeder Änderung.',
      'A pivot table reads its source when it is built and when it is refreshed — not on every change.'
    );
    await rec.click(page.getByRole('tab').first());
    await enter(page, rec, 1, 3, '200');
    await rec.click(page.getByRole('tab').nth(1));
    await rec.wait(600);
    check((await page.locator('[role="gridcell"][title="500"]').count()) > 0, 'The pivot changed before it was refreshed');

    await rec.mark(
      'Ein Wert der Quelle hat sich geändert: „Pivot aktualisieren“ holt die neue Summe.',
      'A figure of the source has changed: "Refresh pivot" brings the new total.'
    );
    const refresh = page.locator('[data-pivot="bar-refresh"]');
    if (await refresh.isVisible()) await rec.click(refresh);
    else {
      await ribbonTab(rec, page, 'insert');
      await rec.click(page.locator('.og-ribbon-strip [data-pivot="refresh"]'));
    }
    await page.locator('[role="gridcell"][title="600"]').first().waitFor();
    await rec.wait(2000);
  },
};
