import {
  FIRST_LOAD_TIMEOUT,
  activeCellVisible,
  check,
  collectPageErrors,
  coveredFraction,
  openApp,
  openSampleApp,
} from './harness.mjs';
import {
  DIALOG,
  FIND_BAR,
  LEDGER_TOTAL,
  closePanel,
  openPalette,
  openShortcuts,
  paletteNamesWhole,
} from './shootHelpers.mjs';
import { chartProof } from './chartProof.mjs';
import { sortProof } from './sortProof.mjs';
import { sortAcrossProof } from './sortAcrossProof.mjs';
import { proveFeatures } from './featureProof.mjs';
import { verifyVersionBadge } from './buildBadge.mjs';
import { paletteClipboardProof } from './paletteClipboardProof.mjs';
import { namesProof } from './namesProof.mjs';
import { fillProofMobile } from './fillProof.mjs';
import { fillForm, pivotProof, shootForm, shootRefused } from './pivotProof.mjs';
import { openPrintDialog } from './printProof.mjs';
import { conditionalG3Proof } from './conditionalG3Proof.mjs';
import { protectionProof } from './protectionProof.mjs';
import { loadSample as loadLedger } from './topBar.mjs';

// The same guard the proof itself holds: nothing the browser logged may stand.
const noBrowserErrors = (errors, stage) =>
  check(errors.length === 0, `Browser errors (${stage}):\n${errors.join('\n')}`);

/** The scenes of the visual proof beside the desktop: a phone, a small phone, and the tour. */
export async function mobileProof(browser, server, shoot, shootList, errors) {
  // ---------- Mobile: a phone that opens OpenGrid for the first time ----------
    const phoneContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US' });
    const phone = await phoneContext.newPage();
    const phoneErrors = collectPageErrors(phone);
    await openApp(phone, server.baseUrl);
    await phone.waitForSelector('[data-testid="empty-starter-hint"]');
    check(await activeCellVisible(phone), 'Mobile first load: the active cell is outside the viewport');
    await loadLedger(phone);
    await phone.waitForSelector(LEDGER_TOTAL);
    await shoot(phone, 'mobile');
    await verifyVersionBadge(phone, 'Mobile');
    // Below 768px the exports and the lesser commands hang in lists; the language always does.
    await shootList(phone, 'language', 'mobile-locale-dropdown');
    await shootList(phone, 'export', 'mobile-export-list');
    await shootList(phone, 'more', 'mobile-more-list');

    await openPalette(phone);
    await shoot(phone, 'mobile-palette', DIALOG);
    await paletteNamesWhole(phone);
    await closePanel(phone);

    // "Category" sits in the top data row: a bar floating over the grid would hide its own match.
    await phone.keyboard.press('Control+h');
    await phone.locator('input[aria-label="Find in sheet"]').fill('Category');
    await phone.waitForSelector('text=1 / 1');
    await shoot(phone, 'mobile-find', FIND_BAR);
    const hidden = await coveredFraction(phone, FIND_BAR, '.og-cell.is-find-current');
    check(hidden === 0, `Mobile Find bar covers ${Math.round(hidden * 100)}% of the match it points at`);
    await closePanel(phone);

    await openShortcuts(phone);
    await shoot(phone, 'mobile-shortcuts', DIALOG);
    await closePanel(phone);

    await phone.locator('.og-fx-button').click();
    await phone.locator('.og-fx-catalog').waitFor({ state: 'visible' });
    const fxBox = await phone.locator('.og-fx-catalog').boundingBox();
    check(fxBox !== null && fxBox.width >= 300, `Mobile function guide too narrow: ${fxBox?.width}px`);
    await shoot(phone, 'mobile-function-guide', '.og-fx-catalog');
    await phone.keyboard.press('Escape');
    await phone.locator('.og-fx-catalog').waitFor({ state: 'detached' });

    await phone.locator('[data-menu="more"]').click();
    await phone.locator('[data-rename-workbook]').click();
    await phone.locator('[role="dialog"][aria-label="Rename workbook"]').waitFor({ state: 'visible' });
    await shoot(phone, 'mobile-rename-workbook', DIALOG);
    await phone.keyboard.press('Escape');
    await phone.locator('[role="dialog"][aria-label="Rename workbook"]').waitFor({ state: 'detached' });

    const phoneChartPicture = await chartProof(phone, shoot, 'mobile-');
    // The charts were added to the ledger; the features below start from the clean sample again.
    await loadLedger(phone);
    await phone.waitForSelector(LEDGER_TOTAL);

    await proveFeatures(phone, shoot, 'mobile-', 'Mobile');
    await sortProof(phone, shoot, 'mobile-', 'Mobile');
    await sortAcrossProof(phone, shoot, 'mobile-', 'Mobile');
    await paletteClipboardProof(phone, shoot, 'mobile-', 'Mobile');
    // The names on a phone: the list beside the Name Box, the form, the manager and its question.
    await loadLedger(phone);
    await phone.waitForSelector(LEDGER_TOTAL);
    await namesProof(phone, shoot, 'mobile-');
    // A phone has no mouse for the square, so the fill goes through the palette there.
    await loadLedger(phone);
    await phone.waitForSelector(LEDGER_TOTAL);
    await fillProofMobile(phone, shoot);
    // The pivot and the file notices at a phone width too.
    await loadLedger(phone);
    await phone.waitForSelector(LEDGER_TOTAL);
    const phonePivotSaid = await pivotProof(phone, shoot, 'mobile-');
    // The page setup fits a phone too: its form stands inside 390px.
    await openPrintDialog(phone);
    await shoot(phone, 'mobile-print-setup', '[role="dialog"]');
    await phone.keyboard.press('Escape');
    await phone.locator('[role="dialog"][aria-label="Print and page setup"]').waitFor({ state: 'detached' });
    await loadLedger(phone);
    await phone.waitForSelector(LEDGER_TOTAL);
    await conditionalG3Proof(phone, shoot, 'mobile-', 'Mobile');
    // A locked sheet stays when its tab is asked to delete it, on a phone too.
    await protectionProof(phone, shoot, 'mobile-', 'Mobile');
    errors.push(...phoneErrors);
    await phoneContext.close();
  return { phoneChartPicture, phonePivotSaid };
}

export async function smallPhoneProof(browser, server, shoot, shootList, errors) {
    // ---------- Small phone: 320px wide ----------
    const smallContext = await browser.newContext({ viewport: { width: 320, height: 640 }, locale: 'en-US' });
    const small = await smallContext.newPage();
    const smallErrors = collectPageErrors(small);
    await openSampleApp(small, server.baseUrl);
    check(await activeCellVisible(small), '320px first load: the active cell is outside the viewport');
    await shoot(small, 'mobile-320');
    await verifyVersionBadge(small, 'Mobile 320px');
    await shootList(small, 'language', 'mobile-320-locale-dropdown');
    await shootList(small, 'export', 'mobile-320-export-list');
    // The pivot form is the tallest of the wave, and this is the shortest window it is shot in:
    // its end has to stand in sight, filled as well as refused.
    await loadLedger(small);
    await small.waitForSelector(LEDGER_TOTAL);
    await fillForm(small);
    await shootForm(small, shoot, 'mobile-320-');
    await shootRefused(small, shoot, 'mobile-320-');
    await small.keyboard.press('Escape');
    await small.locator(DIALOG).waitFor({ state: 'detached' });
    const docOverflow = await small.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    errors.push(...smallErrors);
    noBrowserErrors(errors, 'mobile');
    await smallContext.close();
  return { docOverflow };
}

export async function tourProof(browser, server, shoot, errors) {
    // ---------- Tour on demand from Help (never blocks startup) ----------
    const tourContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-US' });
    const tourPage = await tourContext.newPage();
    const tourErrors = collectPageErrors(tourPage);
    await tourPage.goto(server.baseUrl, { waitUntil: 'domcontentloaded', timeout: FIRST_LOAD_TIMEOUT });
    await tourPage.waitForSelector('[data-testid="empty-starter-hint"]');
    check(
      (await tourPage.locator('[data-test="onboarding-tour"]').count()) === 0,
      'OnboardingTour auto-opened on startup instead of staying unobtrusive'
    );
    await tourPage.locator('button[aria-label="Help, keyboard shortcuts and formulas"]').click();
    await tourPage.locator('[data-start-tour]').click();
    await tourPage.waitForSelector('[data-test="onboarding-tour"]');
    await shoot(tourPage, 'tour', '[data-test="onboarding-tour"]');
    await tourPage.locator('button:has-text("Skip tour")').click();
    await tourPage.waitForSelector('[data-test="onboarding-tour"]', { state: 'detached' });
    check(
      (await tourPage.evaluate(() => window.localStorage.getItem('opengrid:tourSeen'))) === '1',
      'Skip tour did not mark the visit in localStorage'
    );
    errors.push(...tourErrors);
    noBrowserErrors(errors, 'tour');
    await tourContext.close();
}

export async function landscapeCatalogProof(browser, server, shoot, errors) {
    const context = await browser.newContext({ viewport: { width: 844, height: 390 }, locale: 'en-US' });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);
    await openApp(page, server.baseUrl);
    await page.locator('.og-fx-button').click();
    await page.locator('.og-fx-catalog').waitFor({ state: 'visible' });
    await shoot(page, 'landscape-function-guide', '.og-fx-catalog');
    await page.keyboard.press('Escape');
    await page.locator('.og-fx-catalog').waitFor({ state: 'detached' });
    errors.push(...pageErrors);
    noBrowserErrors(errors, 'landscape-function-guide');
    await context.close();
}
