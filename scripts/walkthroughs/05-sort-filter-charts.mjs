/**
 * Walkthrough 5 — order and overview: the sort dialog, a chart over the figures, and a filter
 * that hides rows by a value of a column.
 */

import { cell, dragRange, ribbonTab, selectByText, t, typeBlock, waitForCellText } from './_ui.mjs';

const PANEL = '.og-sort-panel';

export default {
  id: 'sort-filter-charts',
  async run(page, rec, { namePoster }) {
    await rec.wait(400);

    await rec.mark(
      'Eine Liste mit Artikel, Kategorie und Umsatz – unsortiert, wie sie getippt wurde.',
      'A list of article, category and revenue — unsorted, the way it was typed.'
    );
    await typeBlock(
      page,
      [
        [0, ['Artikel', 'Kategorie', 'Umsatz']],
        [1, ['Stift', 'Büro', '120']],
        [2, ['Lampe', 'Wohnen', '340']],
        [3, ['Block', 'Büro', '90']],
        [4, ['Stuhl', 'Wohnen', '610']],
        [5, ['Tasse', 'Küche', '210']],
        [6, ['Tisch', 'Wohnen', '540']],
      ],
      { delay: 14 }
    );
    await rec.wait(500);

    await rec.mark(
      'Sortieren: eine Zelle in die Tabelle, Daten ▸ Sortieren, Spalte und Reihenfolge wählen.',
      'Sort: click into the table, Data ▸ Sort, choose the column and the order.'
    );
    await rec.pressAt(await rec.centreOf(cell(page, 2, 2)), { after: 150 });
    await ribbonTab(rec, page, 'data');
    await rec.click(page.getByRole('button', { name: t('toolbar.sortOpen'), exact: true }));
    await page.locator(PANEL).waitFor();
    await rec.wait(500);
    const column = page.locator(PANEL).locator('select').nth(0);
    await rec.hover(column);
    await selectByText(column, 'Umsatz');
    await rec.wait(300);
    const order = page.locator(PANEL).locator('select').nth(1);
    await rec.hover(order);
    await order.selectOption({ label: t('sort.desc') });
    await rec.wait(300);
    await rec.click(page.locator(`${PANEL} button[type="submit"]`));
    await waitForCellText(page, 1, 0, 'Stuhl');
    await rec.wait(800);

    await rec.mark(
      'Diagramm: die Zahlen mit ihren Überschriften markieren, Einfügen ▸ Diagramme, eine Art wählen.',
      'Chart: select the figures with their headings, Insert ▸ Charts, pick a kind.'
    );
    await dragRange(rec, page, { row: 0, col: 1 }, { row: 6, col: 2 });
    await ribbonTab(rec, page, 'insert');
    await rec.click(page.locator(`button[title="${t('toolbar.chartTitle')}"]`));
    await rec.click(page.locator('[data-menu="chart-add"]'));
    await rec.click(page.locator('[role="menu"] [data-kind="bar"]'));
    await page.locator('svg.og-chart-svg').first().waitFor();
    await rec.wait(1200);
    namePoster();
    await rec.wait(1500);

    await rec.mark(
      'Filter: Daten ▸ Filter setzt an jede Überschrift einen Pfeil. Ein Klick listet die Werte der Spalte.',
      'Filter: Data ▸ Filter puts an arrow on every heading. A click lists the values of the column.'
    );
    // The filter takes the block the selection names, so the whole table is marked first.
    await dragRange(rec, page, { row: 0, col: 0 }, { row: 6, col: 2 });
    await ribbonTab(rec, page, 'data');
    await rec.click(page.locator(`button[aria-label="${t('toolbar.filter')}"]`));
    const filterOfKategorie = page.getByRole('button', { name: t('filter.aria', { column: 'B' }) });
    await filterOfKategorie.waitFor();
    await rec.wait(400);
    await rec.click(filterOfKategorie);
    await page.locator('.og-filter-menu').waitFor();
    await rec.wait(700);

    await rec.mark(
      'Einen Wert abwählen: die Zeilen mit „Wohnen” verschwinden. Die Fußzeile zählt, was übrig bleibt.',
      'Untick a value: the rows with “Wohnen” disappear. The footer counts what is left.'
    );
    await rec.click(page.getByLabel('Wohnen', { exact: true }));
    // The rows that are hidden keep their number: the first row that is left stands at row 5.
    await waitForCellText(page, 4, 0, 'Tasse');
    await rec.wait(600);
    await page.keyboard.press('Escape');
    await page.locator('.og-filter-menu').waitFor({ state: 'detached' });
    await rec.wait(1800);
  },
};
