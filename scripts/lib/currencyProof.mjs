/**
 * scripts/lib/currencyProof.mjs — the money of a foreign file in the picture: a yen and a pound
 * that the grid shows the way the file named them, and the export that keeps both codes.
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

/**
 * Builds the foreign workbook, imports it through the file input, and takes the picture of the
 * grid that shows both moneys. `shoot` takes the pictures; `prefix` and `stage` name them.
 */
export async function currencyProof(page, shoot, prefix, stage) {
  const file = path.join(ARTIFACTS_DIR, 'foreign-currency-proof.xlsx');
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([[1234.5], [99.5]]);
  ws['A1'].z = YEN_FORMAT;
  ws['A2'].z = POUND_FORMAT;
  XLSX.utils.book_append_sheet(wb, ws, 'Money');
  fs.writeFileSync(file, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));

  await page.locator('input[type="file"]').setInputFiles(file);
  await page.waitForFunction(() => document.body.innerText.includes('¥'));
  const yen = await cellText(page, 0, 0);
  const pound = await cellText(page, 1, 0);
  check(yen.startsWith('¥'), `${stage}: A1 shows "${yen}" instead of the yen the file kept`);
  check(pound.startsWith('£'), `${stage}: A2 shows "${pound}" instead of the pound the file kept`);
  await shoot(page, `${prefix}currency-code`);

  // The way out keeps the codes as well: the export names both moneys again.
  const { bytes } = await downloadFromClick(page, () =>
    page.locator('button[title="Export workbook as XLSX"]').click()
  );
  const styles = zipEntry(bytes, 'xl/styles.xml');
  // The attribute as a whole: the code of the whole yen is the start of the same code with decimals.
  check(styles?.includes(`formatCode="${YEN_FORMAT}"`), `${stage}: the export of the yen lost its format code ${YEN_FORMAT}`);
  check(styles?.includes(`formatCode="${POUND_FORMAT}"`), `${stage}: the export of the pound lost its format code ${POUND_FORMAT}`);
  return `${stage}: the yen and the pound of a foreign file stand in the grid as the file named them, and the export names both moneys again`;
}
