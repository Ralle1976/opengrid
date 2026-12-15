/**
 * Walkthrough 6 — the export: the workbook as an Excel file and as an OpenDocument file,
 * both written on this device.
 */

import fs from 'node:fs';
import { typeBlock, typeIn, waitForCellText } from './_ui.mjs';

const TITLE = 'Bürobedarf';

export default {
  id: 'offline-export',
  async run(page, rec, { namePoster }) {
    await rec.wait(400);

    await rec.mark(
      'Eine kleine Tabelle: Artikel, Menge, Preis – und eine Formel für die Summe.',
      'A small table: article, quantity, price — and a formula for the total.'
    );
    await typeBlock(
      page,
      [
        [0, ['Artikel', 'Menge', 'Preis', 'Summe']],
        [1, ['Stuhl', '2', '120']],
        [2, ['Lampe', '3', '80']],
        [3, ['Tisch', '1', '540']],
      ],
      { delay: 14 }
    );
    await typeIn(page, 1, 3, '=B2*C2', { delay: 14 });
    await waitForCellText(page, 1, 3, '240');
    await rec.wait(500);

    await rec.mark(
      'Der Name oben ist der Name der Datei: Bürobedarf.',
      'The name at the top is the name of the file: Bürobedarf.'
    );
    await rec.click(page.locator('.og-doc-title'));
    await page.keyboard.press('Control+a');
    await page.keyboard.type(TITLE, { delay: 40 });
    await page.keyboard.press('Enter');
    await rec.wait(600);

    await rec.mark(
      'Export als Excel: die Schaltfläche .xlsx oben rechts. Die Datei entsteht auf diesem Gerät.',
      'Export as Excel: the .xlsx button at the top right. The file is written on this device.'
    );
    const xlsx = await exportTo(page, rec, 'xlsx');
    await rec.wait(900);

    await rec.mark(
      'Export als OpenDocument: die Schaltfläche .ods – dieselbe Mappe, ein anderes Format.',
      'Export as OpenDocument: the .ods button — the same workbook, another format.'
    );
    const ods = await exportTo(page, rec, 'ods');
    await rec.wait(900);

    await rec.mark(
      'Beide Dateien liegen jetzt auf diesem Gerät. Die Fußzeile sagt es: kein Konto, kein Upload.',
      'Both files are on this device now. The footer says it: no account, no upload.'
    );
    await rec.move(await rec.centreOf(page.locator('[data-test="app-footer"]')), 700);
    await rec.wait(1400);
    namePoster();
    await rec.wait(1200);

    if (!xlsx.endsWith('.xlsx') || !ods.endsWith('.ods')) {
      throw new Error(`The exports are named "${xlsx}" and "${ods}"`);
    }
  },
};

/**
 * Presses the export button of a format and waits for the file the browser writes.
 * The name of the file comes back, and with it the proof that the export ran.
 */
async function exportTo(page, rec, format) {
  const button = page.locator(`[data-export="${format}"]`);
  await rec.hover(button);
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const file = await download.path();
  if (!file || fs.statSync(file).size === 0) throw new Error(`The .${format} export wrote no bytes`);
  return download.suggestedFilename();
}
