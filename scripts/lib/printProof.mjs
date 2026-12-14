/**
 * scripts/lib/printProof.mjs — the page of the print in the visual proof: the form that sets
 * the paper, the margins, the scale and the cells; the @page rule the app writes for the
 * browser; the sheet as the paper will show it; and the page that comes back from an XLSX.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS_DIR, check } from './harness.mjs';
import { cell } from './grid.mjs';
import { LEDGER_TOTAL } from './sample.mjs';
import { downloadFromClick, zipEntry } from './downloads.mjs';
import { exportAs } from './topBar.mjs';
import { importFile } from './fileProof.mjs';

export const PRINT_PANEL = '.og-print-panel';
export const PAGE_STYLE = 'style[data-og-print-page]';

/** Opens the form that sets the page, the way Ctrl+P does. */
export async function openPrintDialog(page) {
  await page.keyboard.press('Control+p');
  await page.locator(PRINT_PANEL).waitFor({ state: 'visible' });
}

/** The rule the app wrote for the browser: its @page with paper, margins and scale. */
export const pageRule = (page) =>
  page.evaluate(() => document.head.querySelector('style[data-og-print-page]')?.textContent ?? '');

/** Selects the block of the sample ledger: A1:F8. */
export async function selectLedger(page) {
  await cell(page, 0, 0).click();
  await cell(page, 7, 5).click({ modifiers: ['Shift'] });
}

/** Lets the browser's print run into a counter instead of a dialog; returns the count. */
export async function countPrints(page) {
  return page.evaluate(() => window.__printed ?? 0);
}

/**
 * The proof on a desktop: a page set to portrait and wide margins, fitted to the width,
 * over the block of the ledger; the rule and the paper's view of the sheet; and the same
 * page read back out of an XLSX file.
 */
export async function printProof(page, shoot) {
  await page.waitForSelector(LEDGER_TOTAL);
  await selectLedger(page);
  await openPrintDialog(page);
  await shoot(page, 'print-setup');

  const panel = page.locator(PRINT_PANEL);
  await panel.getByLabel('Orientation', { exact: true }).selectOption('portrait');
  await panel.getByLabel('Margins', { exact: true }).selectOption('wide');
  await panel.getByLabel('Scaling', { exact: true }).selectOption('fitWidth');
  await panel.getByLabel('Print area', { exact: true }).selectOption('selection');
  await page.evaluate(() => {
    window.__printed = 0;
    window.print = () => {
      window.__printed += 1;
    };
  });
  await panel.getByRole('button', { name: 'Print', exact: true }).click();
  await page.locator(PRINT_PANEL).waitFor({ state: 'detached' });
  check((await countPrints(page)) === 1, `The print was asked for ${await countPrints(page)} times`);

  let rule = '';
  for (const until = Date.now() + 3000; ; await page.waitForTimeout(50)) {
    rule = await pageRule(page);
    if (rule.includes('size: 210mm 297mm')) break;
    if (Date.now() > until) break;
  }
  check(rule.includes('@page { size: 210mm 297mm; margin: 25mm 25mm 25mm 25mm; }'), `The @page rule reads "${rule}"`);
  check(/\.og-grid-table \{ zoom: 0\.\d+; \}/.test(rule), `The fitted page does not scale the table: "${rule}"`);

  // The paper's view: the rows outside the area are gone, the ones inside stand.
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(150);
  const outside = await cell(page, 10, 0).evaluate((td) => getComputedStyle(td.closest('tr')).display);
  const inside = await cell(page, 0, 0).evaluate((td) => getComputedStyle(td.closest('tr')).display);
  check(outside === 'none', `A row outside the print area is still drawn on the paper (${outside})`);
  check(inside !== 'none', 'A row inside the print area is missing from the paper');
  await shoot(page, 'print-preview');
  await page.emulateMedia({ media: 'screen' });

  // The page comes back from the file: exported, written out, imported and asked again.
  const { bytes } = await downloadFromClick(page, () => exportAs(page, 'xlsx'));
  const margins = zipEntry(bytes, 'xl/worksheets/sheet1.xml') ?? '';
  check(margins.includes('<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>'), 'The file does not carry the page setup of the sheet');
  check(/<pageMargins left="0\.9843"/.test(margins), 'The file does not carry the margins of the page');
  check(
    /_xlnm\.Print_Area/.test(zipEntry(bytes, 'xl/workbook.xml') ?? ''),
    'The file does not carry the print area'
  );
  const filePath = path.join(ARTIFACTS_DIR, 'page-setup.xlsx');
  fs.writeFileSync(filePath, bytes);
  await importFile(page, filePath);
  await page.waitForSelector(LEDGER_TOTAL);
  await openPrintDialog(page);
  await shoot(page, 'print-returned');
  const returned = page.locator(PRINT_PANEL);
  const orientation = await returned.getByLabel('Orientation', { exact: true }).inputValue();
  const scaling = await returned.getByLabel('Scaling', { exact: true }).inputValue();
  const area = await returned.getByLabel('Print area', { exact: true }).inputValue();
  check(orientation === 'portrait', `Read back from the file the page stands ${orientation}`);
  check(scaling === 'fitWidth', `Read back from the file the page is scaled "${scaling}"`);
  check(area === 'set', `Read back from the file the print area is "${area}"`);
  const options = await returned.getByLabel('Print area', { exact: true }).locator('option').allInnerTexts();
  check(options.some((text) => text.includes('A1:F8')), `Read back from the file the area options read ${options.join(' | ')}`);
  await page.keyboard.press('Escape');
  await page.locator(PRINT_PANEL).waitFor({ state: 'detached' });

  return 'the form set portrait, wide margins and a fit to the width over A1:F8; the @page rule read 210mm × 297mm with 25mm margins and scaled the table; the paper hid every cell outside the area; the XLSX carried pageSetup, pageMargins and _xlnm.Print_Area, and the page came back from it';
}
