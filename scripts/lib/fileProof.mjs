/**
 * scripts/lib/fileProof.mjs — the file checks of the visual proof: an ODS and an XLSX round trip,
 * a refused damaged import, and the CSV formula-injection guard.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ARTIFACTS_DIR, check } from './harness.mjs';
import { zipEntry } from './downloads.mjs';
import { runCommand } from './palette.mjs';
import { LEDGER_TOTAL } from './sample.mjs';

const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

/** Opens a file the way a user does. An import names the workbook after its file, so the title tells when it has landed. */
export async function importFile(page, filePath) {
  await page.locator('input[type="file"]').setInputFiles(filePath);
  await page.waitForFunction(
    (title) => document.querySelector('input[aria-label="Workbook title"]')?.value === title,
    path.basename(filePath).replace(/\.[^.]*$/, '')
  );
}

async function expectSampleValues(page) {
  await page.waitForSelector(LEDGER_TOTAL);
  await page.waitForSelector('[role="tab"]:has-text("Operating Ledger")');
  await page.waitForSelector('[role="tab"]:has-text("Summary")');
}

/** `shoot` takes the screenshot of the refused import; the other steps leave no picture. */
export async function fileProof(page, shoot) {
  const odsBtn = page.locator('button[title*="ODS"]');

  // Browser-level .ods export -> re-import roundtrip
  const [download] = await Promise.all([page.waitForEvent('download'), odsBtn.click()]);
  const downloadedOdsPath = path.join(ARTIFACTS_DIR, 'roundtrip-test.ods');
  await download.saveAs(downloadedOdsPath);
  const odsSize = fs.statSync(downloadedOdsPath).size;
  check(odsSize >= 1000, `Exported .ods file unexpectedly small (${odsSize} bytes)`);
  await importFile(page, downloadedOdsPath);
  await expectSampleValues(page);

  // The frozen band travels in the package's settings.xml and returns with the file (K11):
  // pin the first row, export again, and the re-imported workbook opens with the band pinned.
  await runCommand(page, 'Freeze First Row');
  await page.waitForSelector('[role="gridcell"].is-frozen-row');
  const [freezeDownload] = await Promise.all([page.waitForEvent('download'), odsBtn.click()]);
  const freezeOdsPath = path.join(ARTIFACTS_DIR, 'freeze-band.ods');
  await freezeDownload.saveAs(freezeOdsPath);
  const freezeOdsBytes = fs.readFileSync(freezeOdsPath);
  const settingsXml = zipEntry(freezeOdsBytes, 'settings.xml');
  check(
    Boolean(settingsXml?.includes('config:name="VerticalSplitMode" config:type="short">2<')),
    'The .ods download carries no frozen band in its settings.xml'
  );
  check(
    Boolean(zipEntry(freezeOdsBytes, 'META-INF/manifest.xml')?.includes('full-path="settings.xml"')),
    'The .ods download does not declare settings.xml in its manifest'
  );
  await importFile(page, freezeOdsPath);
  await expectSampleValues(page);
  await page.waitForSelector('[role="gridcell"].is-frozen-row');
  await shoot(page, 'ods-freeze');
  // The later checks run on an unfrozen workbook.
  await runCommand(page, 'Unfreeze Panes');
  await page.waitForSelector('[role="gridcell"].is-frozen-row', { state: 'detached' });

  // A damaged file is refused and the open workbook stays as it is (K2)
  const brokenPath = path.join(ARTIFACTS_DIR, 'broken-import.ods');
  fs.writeFileSync(brokenPath, Buffer.from([0xde, 0xad, 0xbe, 0xef, 1, 2, 3, 4]));
  await page.locator('input[type="file"]').setInputFiles(brokenPath);
  const alert = page.locator('[role="alert"]');
  await alert.waitFor({ state: 'visible' });
  const refusal = (await alert.textContent()) ?? '';
  check(refusal.includes('not changed'), `Refused import does not say that the workbook is safe: "${refusal}"`);
  await expectSampleValues(page);
  await shoot(page, 'refused-import', '[role="alert"]');
  await page.getByRole('button', { name: /Dismiss message/i }).click();

  // .xlsx export -> re-import roundtrip: a real ZIP archive that carries values and formats
  const [xlsxDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('button[title="Export workbook as XLSX"]').click(),
  ]);
  check(
    xlsxDownload.suggestedFilename().endsWith('.xlsx'),
    `Unexpected .xlsx download name: ${xlsxDownload.suggestedFilename()}`
  );
  const downloadedXlsxPath = path.join(ARTIFACTS_DIR, 'roundtrip-check.xlsx');
  await xlsxDownload.saveAs(downloadedXlsxPath);
  const xlsxBytes = fs.readFileSync(downloadedXlsxPath);
  check(
    xlsxBytes.length >= 1000 && xlsxBytes.subarray(0, 4).equals(ZIP_MAGIC),
    `Exported .xlsx is not a ZIP archive (${xlsxBytes.length} bytes)`
  );
  await importFile(page, downloadedXlsxPath);
  await expectSampleValues(page);

  // CSV export neutralises text that another spreadsheet would run as a formula (K6)
  const injectionPath = path.join(ARTIFACTS_DIR, 'formula-cells.csv');
  fs.writeFileSync(injectionPath, 'Name,Note\nEve,+1+1\nAdam,@SUM(A1)\nPlain,hello\n');
  await importFile(page, injectionPath);
  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('button[title="Export active sheet as CSV"]').click(),
  ]);
  const exportedCsv = fs.readFileSync(await csvDownload.path(), 'utf8');
  const neutralisedCsv = "Name,Note\nEve,'+1+1\nAdam,'@SUM(A1)\nPlain,hello\n";
  check(
    exportedCsv === neutralisedCsv,
    `CSV export does not neutralise formula-like text: ${JSON.stringify(exportedCsv)}`
  );
  // Re-importing the neutralised CSV inside OpenGrid restores the original text without the guard apostrophe.
  const roundtripCsvPath = path.join(ARTIFACTS_DIR, 'formula-cells-roundtrip.csv');
  fs.writeFileSync(roundtripCsvPath, exportedCsv);
  await importFile(page, roundtripCsvPath);
  const b2 = (await page.locator('[role="gridcell"][data-row="1"][data-col="1"]').textContent()) ?? '';
  check(b2 === '+1+1', `CSV round-trip altered B2: expected "+1+1", got ${JSON.stringify(b2)}`);
  const b3 = (await page.locator('[role="gridcell"][data-row="2"][data-col="1"]').textContent()) ?? '';
  check(b3 === '@SUM(A1)', `CSV round-trip altered B3: expected "@SUM(A1)", got ${JSON.stringify(b3)}`);

  // A file of one column keeps its column on the way back: a field that holds a separator
  // candidate is quoted, or the reader would take it for the separator (#63)
  const oneColumnPath = path.join(ARTIFACTS_DIR, 'one-column.csv');
  fs.writeFileSync(oneColumnPath, 'Note\n"\t=cmd"\n"a;b"\n"x|y"\n');
  await importFile(page, oneColumnPath);
  const [oneColumnDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('button[title="Export active sheet as CSV"]').click(),
  ]);
  const oneColumnCsv = fs.readFileSync(await oneColumnDownload.path(), 'utf8');
  const quotedCsv = 'Note\n"\'\t=cmd"\n"a;b"\n"x|y"\n';
  check(
    oneColumnCsv === quotedCsv,
    `CSV export leaves a separator candidate unquoted: ${JSON.stringify(oneColumnCsv)}`
  );
  const oneColumnBackPath = path.join(ARTIFACTS_DIR, 'one-column-roundtrip.csv');
  fs.writeFileSync(oneColumnBackPath, oneColumnCsv);
  await importFile(page, oneColumnBackPath);
  const back = [];
  for (const row of [1, 2, 3]) {
    back.push((await page.locator(`[role="gridcell"][data-row="${row}"][data-col="0"]`).textContent()) ?? '');
  }
  check(back.join('|') === '\t=cmd|a;b|x|y', `One-column CSV did not round-trip: ${JSON.stringify(back)}`);
  // Unquoted, the reader split the first cell here and ran the rest as a formula.
  const splitCell = page.locator('[role="gridcell"][data-row="1"][data-col="1"]');
  const splitText = (await splitCell.count()) > 0 ? ((await splitCell.textContent()) ?? '') : '';
  check(splitText === '', `One-column CSV came back split into a second column: ${JSON.stringify(splitText)}`);

  return {
    odsExportBytes: odsSize,
    xlsxExportBytes: xlsxBytes.length,
    refusedImportMessage: refusal,
    csvExport: exportedCsv,
  };
}
