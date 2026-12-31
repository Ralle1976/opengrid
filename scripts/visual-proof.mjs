#!/usr/bin/env node
/**
 * scripts/visual-proof.mjs — Playwright visual & interactive proof for OpenGrid
 *
 * Verifies desktop (1440x900) and mobile (390x844) layouts, zero console/page errors,
 * live formula rendering, browser-level .xlsx/.ods export -> re-import roundtrips,
 * a refused damaged import, and the CSV formula-injection guard.
 * Also proves the German interface (locale switch, =summe autocomplete) and the
 * first-visit tour (which every other context has suppressed via the harness).
 * The lists of the top bar are shot while they hang open, on a desktop and on phones.
 * A chart of every kind is added, formatted in place, saved as a picture and carried through
 * a file and back again.
 * The defined names are given to cells from the list beside the Name Box, read in a formula,
 * renamed and asked about before a deletion, and carried through a file and back again.
 * The notice at its longest is measured on a desktop, a tablet and a phone both ways round.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  check,
  collectPageErrors,
  launchChromium,
  layoutOffenders,
  openApp,
  startServer,
} from './lib/harness.mjs';
import { chartProof } from './lib/chartProof.mjs';
import { ALL_KINDS } from './lib/charts.mjs';
import { fileProof } from './lib/fileProof.mjs';
import { sortProof } from './lib/sortProof.mjs';
import { sortAcrossProof } from './lib/sortAcrossProof.mjs';
import { proveFeatures } from './lib/featureProof.mjs';
import { verifyVersionBadge } from './lib/buildBadge.mjs';
import { pasteSpecialProof } from './lib/pasteSpecialProof.mjs';
import { protectionProof } from './lib/protectionProof.mjs';
import { paletteClipboardProof } from './lib/paletteClipboardProof.mjs';
import { hiddenProof } from './lib/hiddenProof.mjs';
import { hiddenChordProof } from './lib/hiddenChordProof.mjs';
import { rowHeightProof } from './lib/rowHeightProof.mjs';
import { cutMoveProof } from './lib/cutMoveProof.mjs';
import { moveFormulaProof } from './lib/moveFormulaProof.mjs';
import { fillProof } from './lib/fillProof.mjs';
import { pivotProof } from './lib/pivotProof.mjs';
import { currencyProof } from './lib/currencyProof.mjs';
import { localeProof } from './lib/localeProof.mjs';
import { namesProof } from './lib/namesProof.mjs';
import { noticeProof } from './lib/noticeProof.mjs';
import { printProof } from './lib/printProof.mjs';
import { conditionalG3Proof } from './lib/conditionalG3Proof.mjs';
import { loadSample as loadLedger } from './lib/topBar.mjs';
import {
  DIALOG,
  FIND_BAR,
  LEDGER_TOTAL,
  cell,
  cellText,
  closePanel,
  makeShoot,
  makeShootList,
  openPalette,
  openShortcuts,
  paletteNamesWhole,
} from './lib/shootHelpers.mjs';
import { mobileProof, smallPhoneProof, tourProof, landscapeCatalogProof } from './lib/phoneProof.mjs';
import { helpCenterProof } from './lib/helpCenterProof.mjs';

const ROOT = process.cwd();
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts');
const PORT = 4179;

async function main() {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const server = await startServer('dev', PORT);
  const screenshots = [];

  const shoot = makeShoot({ artifactsDir: ARTIFACTS_DIR, root: ROOT, screenshots });
  const shootList = makeShootList(shoot);
  // Lives outside the try so a failure can say what the browser logged before it.
  const errors = [];
  const noBrowserErrors = (stage) =>
    check(errors.length === 0, `Browser errors (${stage}):\n${errors.join('\n')}`);

  let browser;
  try {

    browser = await launchChromium();

    // ---------- Desktop (1440x900) ----------
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
      locale: 'en-US',
    });
    const page = await context.newPage();
    // Read before the context closes: closing the page would itself count as an error.
    const pageErrors = collectPageErrors(page);
    await openApp(page, server.baseUrl);
    await page.waitForSelector('[data-testid="empty-starter-hint"]');
    await shoot(page, 'clean-start');

    // Load Sample Ledger to verify key ledger values & ODS/XLSX/CSV controls
    await loadLedger(page);
    await page.waitForSelector(LEDGER_TOTAL);
    const odsBtn = page.locator('button[title*="ODS"]');
    await odsBtn.waitFor({ state: 'visible' });
    await shoot(page, 'desktop');
    await verifyVersionBadge(page, 'Desktop');

    // The top bar has to hold at every width between a phone and a desktop, not only where
    // screenshots are taken: every breakpoint of the bar gets visited on both sides.
    for (const width of [
      320, 359, 360, 390, 479, 480, 500, 501, 569, 570, 639, 640, 641, 685, 686, 700, 767, 768,
      819, 820, 839, 841, 899, 901, 1023, 1024, 1279, 1281,
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(120);
      const offenders = await layoutOffenders(page);
      check(offenders.length === 0, `Broken layout at ${width}px: ${offenders.join('; ')}`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    // The languages hang in a list behind one button.
    await shootList(page, 'language', 'locale-dropdown');

    // Verify Ctrl+K Command Palette & capture screenshot
    await openPalette(page);
    await shoot(page, 'command-palette', DIALOG);
    await paletteNamesWhole(page);

    // Execute "Add New Sheet" from Command Palette via keyboard
    await page.locator('input[aria-label="Search commands"]').fill('Add New Sheet');
    await page.keyboard.press('Enter');
    await page.waitForSelector('[role="tab"]:has-text("Sheet3")');

    // The workbook is kept in the browser only when the user asks for it, so the proof
    // turns the keeping on the way a user does — the copy written now holds the sheet
    // that was just added — and puts the notice away before it goes on taking pictures.
    await page.locator('button:has-text("Keep local copy")').click();
    await page.locator('.og-notice-text').waitFor({ state: 'visible' });
    await page.locator('.og-notice-dismiss').click();

    // Wait for debounced autosave, reload page, and verify persistence of the kept copy
    await page.waitForTimeout(250);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[role="tab"]:has-text("Sheet3")');

    // Reset back to clean Sample Ledger before roundtrip test
    const loadSample = async () => {
      await loadLedger(page);
      await page.waitForSelector(LEDGER_TOTAL);
    };
    await loadSample();

    // Panels the base screenshot does not show: Find & Replace, chart rail, shortcut guide
    await page.keyboard.press('Control+h');
    await page.locator('input[aria-label="Find in sheet"]').fill('Hosting');
    await page.waitForSelector('text=1 / 1');
    await shoot(page, 'find-replace', FIND_BAR);
    await closePanel(page);

    // A chart of every kind, formatted in place, saved as a picture, and carried through an
    // XLSX and an ODS file and back. What follows starts from the clean sample again.
    const chartPicture = await chartProof(page, shoot);
    await loadSample();

    await openShortcuts(page);
    await shoot(page, 'shortcuts', DIALOG);
    await closePanel(page);

    await page.locator('.og-fx-button').click();
    await page.locator('.og-fx-catalog').waitFor({ state: 'visible' });
    await shoot(page, 'desktop-function-guide', '.og-fx-catalog');
    await page.keyboard.press('Escape');
    await page.locator('.og-fx-catalog').waitFor({ state: 'detached' });

    // The menu of a right click over a cell.
    await cell(page, 2, 1).click({ button: 'right' });
    await page.waitForSelector('.og-context-menu');
    await shoot(page, 'context-menu', '.og-context-menu');
    await page.keyboard.press('Escape');

    // Merged cells: the selection joins into one block and the anchor keeps its content.
    await page.locator('[data-ribbon-tab="home"]').click();
    await cell(page, 4, 0).click();
    await cell(page, 6, 2).click({ modifiers: ['Shift'] });
    await page.locator('button[aria-label="Merge cells"]').click();
    await shoot(page, 'merged-cells');
    await page.locator('button[aria-label="Merge cells"]').click();
    await loadSample();

    // A time of the day in a cell of its own format: the list of the formats offers it, and
    // the cell shows the time the language of the interface writes.
    await cell(page, 11, 0).click();
    await page.locator('select[aria-label="Number format"]').selectOption('time');
    await cell(page, 11, 0).click();
    await page.keyboard.type('14:30');
    await page.keyboard.press('Enter');
    const time = await cellText(page, 11, 0);
    check(time === '2:30 PM', `A cell formatted as a time shows "${time}" instead of "2:30 PM"`);
    await shoot(page, 'time-format');
    await loadSample();

    await proveFeatures(page, shoot, '', 'Desktop');
    // The sort starts from the clean sample itself, and undoes its sort.
    await sortProof(page, shoot, '', 'Desktop');
    // The other ways of a sort start from the clean sample too: from left to right, by a list.
    await loadSample();
    await sortAcrossProof(page, shoot, '', 'Desktop');
    // The paste special asks what of a copy is written, and undoes its paste.
    await loadSample();
    await pasteSpecialProof(page, shoot, '', 'Desktop');
    // A locked sheet stays when its tab is asked to delete it, and the notice says why. It added a
    // sheet and locked one, so the palette below starts from the clean sample again.
    await protectionProof(page, shoot, '', 'Desktop');
    await loadSample();
    // The palette copies, cuts and pastes, and the keys come back to the sheet.
    await paletteClipboardProof(page, shoot, '', 'Desktop');
    // The hidden rows and columns show the marker that brings them back with their content.
    await hiddenProof(page, shoot, '', 'Desktop');
    // The chords take rows out of view without the mouse, and say so when there is nothing to do.
    await loadSample();
    await hiddenChordProof(page, shoot, '', 'Desktop');
    // A row is pulled taller by the handle on its head, and one undo puts it back.
    await loadSample();
    await rowHeightProof(page, shoot, '', 'Desktop');
    // A cut waits for its paste under the marching outline, and the paste moves the block whole.
    await loadSample();
    await cutMoveProof(page, shoot, '', 'Desktop');
    // The formulas around a move follow the cells, and a cut over a larger selection is refused.
    await loadSample();
    await moveFormulaProof(page, shoot, '', 'Desktop');
    // The fill square: the band, the series in both directions, the text that counts, the
    // formula that moves, the look that travels, the keys, the double click and the Escape.
    await loadSample();
    await fillProof(page, shoot);
    // The pivot: the form over the block, the sheet with its totals, the refusal of a wrong
    // source; the secured export and the marked import that say what the files keep out.
    await loadSample();
    const pivotSaid = await pivotProof(page, shoot);
    // The file checks below start from the clean sample.
    await loadSample();

    const files = await fileProof(page, shoot);
    // The yen and the pound of a foreign file stand in the grid as the file named them.
    await currencyProof(page, shoot, '', 'Desktop');
    // The names of a workbook: given to cells from the selection, read in a formula, renamed,
    // asked about before a deletion, and carried through an XLSX and an ODS file and back.
    await loadSample();
    await namesProof(page, shoot);
    // The page of the print: the form, the rule for the browser, the paper's view and the
    // page that comes back from an XLSX file. It goes last; it sets the page of the sheet.
    await loadSample();
    await printProof(page, shoot);
    await loadSample();
    await conditionalG3Proof(page, shoot, '', 'Desktop');
    errors.push(...pageErrors);
    noBrowserErrors('desktop');
    await context.close();

    // ---------- Mobile: a phone that opens OpenGrid for the first time ----------
    const { phoneChartPicture, phonePivotSaid } = await mobileProof(browser, server, shoot, shootList, errors);

    // ---------- Small phone: 320px wide ----------
    const { docOverflow } = await smallPhoneProof(browser, server, shoot, shootList, errors);

    // ---------- Landscape phone: 844x390 function guide ----------
    await landscapeCatalogProof(browser, server, shoot, errors);

    // ---------- German UI: locale switch, =summe autocomplete, back to English ----------
    await localeProof(browser, server.baseUrl, shoot, shootList, errors);

    // ---------- Tour on demand from Help (never blocks startup) ----------
    await tourProof(browser, server, shoot, errors);

    // ---------- The help center, the manual beside it, and what a finger finds there ----------
    await helpCenterProof(browser, server, shoot, errors);

    // ---------- The notice at its longest: desktop, tablet and phone both ways ----------
    const noticeSaid = await noticeProof(browser, server, shoot, errors);

    console.log(
      JSON.stringify(
        {
          status: 'PASS',
          odsExportBytes: files.odsExportBytes,
          xlsxExportBytes: files.xlsxExportBytes,
          refusedImportMessage: files.refusedImportMessage,
          csvExport: files.csvExport,
          mobileHorizontalOverflow: docOverflow,
          charts: `${ALL_KINDS}: each added from its block on a desktop, the bar, the area and the doughnut chart on a phone; one formatted in place and saved as a picture never smaller than the full room of a chart at twice its size; on a desktop the eight carried through an XLSX and an ODS file and back`,
          chartPicture,
          phoneChartPicture,
          names:
            'a name defined from the selection, read in a formula, renamed with a comment, asked about before a deletion on desktop and phone; on a desktop the name carried through an XLSX and an ODS file and back',
          deLocaleSwitch: 'de and en persisted in localStorage',
          topBar:
            'one row from 320px to 1440px in English and in German, the lists of the language, the exports and the lesser commands shot open on a desktop, a 390px phone and a 320px phone',
          sheetFeatures: 'filter list, status note, rule builder and painted cells shot on desktop and phone',
          sort: 'the dialog on its block and the sorted rows shot on desktop and phone, one undo takes it back',
          sortAcross:
            'the dialog turned from left to right, the editor of a list and the sorted block shot on desktop and phone, one undo takes it back',
          moveFormula:
            'a total beside a moved block reads the landing and keeps its value, the source stands empty, and a cut over a larger selection is refused with the source standing',
          pivot: pivotSaid,
          phonePivot: phonePivotSaid,
          notice: noticeSaid,
          tourSkip: 'tour shown, Skip marks opengrid:tourSeen=1',
          screenshots,
        },
        null,
        2
      )
    );
  } catch (err) {
    throw new Error(errors.length ? `${err.message}\nBrowser log:\n${errors.join('\n')}` : err.message);
  } finally {
    if (browser) await browser.close();
    server.stop();
  }
}

// A page that dies mid-action leaves a stray rejection inside Playwright; keep it instead of crashing wordlessly.
const strayRejections = [];
process.on('unhandledRejection', (err) => strayRejections.push(err?.message ?? String(err)));
process.on('exit', () => {
  if (strayRejections.length > 0) {
    console.error(`[VISUAL-PROOF] FAIL: unhandled rejection: ${strayRejections.join(' | ')}`);
    process.exitCode = 1;
  }
});

main().catch((err) => {
  console.error('[VISUAL-PROOF] FAIL:', err.message);
  process.exit(1);
});