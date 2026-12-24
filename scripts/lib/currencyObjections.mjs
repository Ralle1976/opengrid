/**
 * scripts/lib/currencyObjections.mjs — what a buyer fears of a foreign file: that the yen it
 * kept in Excel comes back as the dollar of the interface, and that the export loses the money
 * on the way out again. Each objection is refuted against the built app.
 */
import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { ARTIFACTS_DIR, check } from './harness.mjs';
import { cellText } from './grid.mjs';
import { downloadFromClick, zipEntry } from './downloads.mjs';

// The codes the file brings: whole yen, and a pound with its decimals. The export writes the very
// code back, so the check asks for these two and never for another spelling (#56).
const YEN_FORMAT = '[$¥-411]#,##0';
const POUND_FORMAT = '[$£-809]#,##0.00';

/** A workbook that carries a yen and a pound the way Excel wrote them. */
function foreignWorkbook() {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([[1234.5], [99.5]]);
  ws['A1'].z = YEN_FORMAT;
  ws['A2'].z = POUND_FORMAT;
  XLSX.utils.book_append_sheet(wb, ws, 'Money');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

/**
 * BV-12: a foreign file names its money; the grid must show the yen and the pound it names
 * instead of the dollar of the interface, and the export must name both moneys again.
 */
async function foreignMoneySurvives(page) {
  const file = path.join(ARTIFACTS_DIR, 'foreign-currency.xlsx');
  fs.writeFileSync(file, foreignWorkbook());
  await page.locator('input[type="file"]').setInputFiles(file);
  await page.waitForFunction(() => document.body.innerText.includes('¥'));

  const yen = await cellText(page, 0, 0);
  const pound = await cellText(page, 1, 0);
  check(yen === '¥1,235', `A1 shows "${yen}" instead of the yen the file kept`);
  check(pound === '£99.50', `A2 shows "${pound}" instead of the pound the file kept`);

  // The way out keeps the codes: the export's styles part names both moneys again.
  const { bytes } = await downloadFromClick(page, () =>
    page.locator('button[title="Export workbook as XLSX"]').click()
  );
  const styles = zipEntry(bytes, 'xl/styles.xml');
  // The attribute as a whole: the code of the whole yen is the start of the same code with decimals.
  check(styles?.includes(`formatCode="${YEN_FORMAT}"`), `The export of the yen lost its format code ${YEN_FORMAT}`);
  check(styles?.includes(`formatCode="${POUND_FORMAT}"`), `The export of the pound lost its format code ${POUND_FORMAT}`);

  return 'a foreign file keeps its yen and its pound in the grid — whole amounts of yen, two decimals of the pound — and the export names both moneys again in its styles part';
}

export const CURRENCY_OBJECTIONS = [
  {
    id: 'BV-12',
    objection: 'The currency code of a foreign file is lost: the yen shows as dollars',
    run: foreignMoneySurvives,
  },
];
