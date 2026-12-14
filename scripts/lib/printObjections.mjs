/**
 * scripts/lib/printObjections.mjs — what a buyer fears of the print: that the page setup is
 * a dialog that changes nothing, that the paper still shows every cell, that the page is
 * forgotten on the way through a file, and that an honest limit is left unsaid.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS_DIR, check } from './harness.mjs';
import { cell } from './grid.mjs';
import { LEDGER_TOTAL } from './sample.mjs';
import { downloadFromClick, zipEntry } from './downloads.mjs';
import { exportAs } from './topBar.mjs';
import { importFile } from './fileProof.mjs';
import { PRINT_PANEL, countPrints, openPrintDialog, pageRule, selectLedger } from './printProof.mjs';

/** The fields of the form, read back by their labels. */
const field = (page, label) => page.locator(PRINT_PANEL).getByLabel(label, { exact: true });

/** BV-32: the dialog changes the printed page, the paper shows only the area, and the file keeps it. */
async function thePageReachesThePaper(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  await selectLedger(page);
  await openPrintDialog(page);
  const panel = page.locator(PRINT_PANEL);
  const title = await panel.getByRole('heading').textContent();
  check(title === 'Print and page setup', `The print form is titled "${title}"`);

  await field(page, 'Orientation').selectOption('portrait');
  await field(page, 'Paper').selectOption('a4');
  await field(page, 'Margins').selectOption('narrow');
  await field(page, 'Scaling').selectOption('fitPage');
  await field(page, 'Print area').selectOption('selection');

  // The browser's own print is counted instead of opened; the app has to ask for it once.
  await page.evaluate(() => {
    window.__printed = 0;
    window.print = () => {
      window.__printed += 1;
    };
  });
  await panel.getByRole('button', { name: 'Print', exact: true }).click();
  await page.locator(PRINT_PANEL).waitFor({ state: 'detached' });
  for (const until = Date.now() + 3000; (await countPrints(page)) === 0 && Date.now() <= until; ) {
    await page.waitForTimeout(50);
  }
  check((await countPrints(page)) === 1, `The print was asked for ${await countPrints(page)} times`);

  let rule = '';
  for (const until = Date.now() + 3000; ; await page.waitForTimeout(50)) {
    rule = await pageRule(page);
    if (rule.includes('size: 210mm 297mm')) break;
    if (Date.now() > until) break;
  }
  check(rule.includes('margin: 6mm 6mm 6mm 6mm'), `The @page margins are not the narrow ones: "${rule}"`);
  check(/\.og-grid-table \{ zoom: 0\.\d+; \}/.test(rule), `The page is not fitted to one page: "${rule}"`);

  // The paper leaves out what the area leaves out, and keeps what it covers.
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(150);
  const outside = await cell(page, 10, 0).evaluate((td) => getComputedStyle(td.closest('tr')).display);
  const inside = await cell(page, 0, 0).evaluate((td) => getComputedStyle(td.closest('tr')).display);
  check(outside === 'none', 'A row outside the print area still stands on the paper');
  check(inside !== 'none', 'A row inside the print area is missing from the paper');
  const columnOutside = await page
    .locator('[role="grid"] thead th')
    .nth(7)
    .evaluate((th) => getComputedStyle(th).display);
  check(columnOutside === 'none', 'A column outside the print area still stands on the paper');
  await page.emulateMedia({ media: 'screen' });

  // The form keeps what it was given.
  await openPrintDialog(page);
  const kept = [
    await field(page, 'Orientation').inputValue(),
    await field(page, 'Margins').inputValue(),
    await field(page, 'Scaling').inputValue(),
    await field(page, 'Print area').inputValue(),
  ].join('|');
  check(kept === 'portrait|narrow|fitPage|set', `The form reopened on "${kept}"`);
  await page.keyboard.press('Escape');
  await page.locator(PRINT_PANEL).waitFor({ state: 'detached' });

  // The XLSX carries the page; the ODS does not, and the form says so before anyone looks.
  const { bytes } = await downloadFromClick(page, () => exportAs(page, 'xlsx'));
  const sheetXml = zipEntry(bytes, 'xl/worksheets/sheet1.xml') ?? '';
  check(
    sheetXml.includes('<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/>'),
    'The XLSX does not carry the fitted portrait page'
  );
  check(/<pageMargins left="0\.2362"/.test(sheetXml), 'The XLSX does not carry the narrow margins');
  check(/_xlnm\.Print_Area/.test(zipEntry(bytes, 'xl/workbook.xml') ?? ''), 'The XLSX does not carry the print area');
  const filePath = path.join(ARTIFACTS_DIR, 'print-page.xlsx');
  fs.writeFileSync(filePath, bytes);
  await importFile(page, filePath);
  await page.waitForSelector(LEDGER_TOTAL);
  await openPrintDialog(page);
  const returned = [
    await field(page, 'Orientation').inputValue(),
    await field(page, 'Scaling').inputValue(),
    await field(page, 'Print area').inputValue(),
  ].join('|');
  check(returned === 'portrait|fitPage|set', `Read back from the file the page is "${returned}"`);
  const limits = await page.locator('.og-print-limits').textContent();
  check(limits?.includes('ODS export does not write it yet'), `The form does not name its limit: "${limits}"`);
  await page.keyboard.press('Escape');
  await page.locator(PRINT_PANEL).waitFor({ state: 'detached' });

  const { bytes: ods } = await downloadFromClick(page, () => exportAs(page, 'ods'));
  const odsContent = zipEntry(ods, 'content.xml') ?? '';
  check(
    !/page-layout|print-orientation/.test(odsContent),
    'The ODS export carries a page layout although the form says it does not'
  );

  return 'the form set portrait, narrow margins, a fit to one page over A1:F8; the browser was asked to print once with a 210mm × 297mm @page rule at 6mm margins and a zoom that fits the page; the paper hid the rows and columns outside the area; the form reopened with its values; the XLSX carried pageSetup, pageMargins and _xlnm.Print_Area and gave the page back; the ODS carries none, as the form says';
}

export const PRINT_OBJECTIONS = [
  {
    id: 'BV-32',
    objection:
      'The page setup is a dialog that changes nothing, the paper shows every cell, and the page is forgotten on the way through a file',
    run: thePageReachesThePaper,
  },
];
