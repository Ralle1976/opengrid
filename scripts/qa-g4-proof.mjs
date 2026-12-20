#!/usr/bin/env node
/**
 * scripts/qa-g4-proof.mjs — QA audit E2E for the Wave G4 Excel Pro parity change (3981348).
 *
 * Drives the new features in a real Chromium against the Vite dev server and records
 * screenshots plus DOM bounding-box layout checks (no OmniParser on this node):
 * list validation with in-cell dropdown and stop-mode rejection, cell comments with
 * the comments drawer, internal hyperlinks, goal seek, sheet protection, duplicates
 * and text-to-columns, and the row-virtualized grid past 600 rows (window size,
 * spacer rows, row-header alignment, elementFromPoint hits, navigation past the
 * window edge). Each dialog is re-shot on a 390x844 phone and a 320px phone.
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

const ROOT = process.cwd();
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts');
const PORT = 4181;
const DIALOG = '[role="dialog"]';

const screenshots = [];
let stage = 'start';
const at = (name) => {
  stage = name;
  console.log(`[stage] ${name}`);
};
async function shoot(page, name, overlay = null) {
  await page.waitForTimeout(250);
  const offenders = await layoutOffenders(page, overlay);
  check(offenders.length === 0, `Broken layout in "${name}": ${offenders.join('; ')}`);
  const file = path.join(ARTIFACTS_DIR, `qa-g4-${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  screenshots.push(path.relative(ROOT, file).replace(/\\/g, '/'));
}

const cell = (page, row, col) =>
  page.locator(`[role="grid"] tbody tr[aria-rowindex="${row + 1}"] [role="gridcell"]`).nth(col);

async function typeIntoCell(page, row, col, value) {
  await cell(page, row, col).dblclick();
  const editor = page.locator('.og-cell-editor');
  await editor.fill(value);
  await editor.press('Enter');
}

/** The active cell keeps its highlight while the rows window moves. */
async function assertActiveRendered(page) {
  const ok = await page.evaluate(() => {
    const active = document.querySelector('[role="gridcell"].is-active');
    if (!active) return 'no active cell';
    const row = active.closest('tr');
    if (!row || row.parentElement === null) return 'active row detached';
    const r = active.getBoundingClientRect();
    const vp = document.querySelector('.og-grid-viewport').getBoundingClientRect();
    return r.top >= vp.top - 1 && r.bottom <= vp.bottom + 1 ? null : 'active cell outside viewport';
  });
  check(ok === null, `Active cell after windowing: ${ok}`);
}

async function main() {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const server = await startServer('dev', PORT);
  const errors = [];
  let browser;
  try {
    browser = await launchChromium();

    // ---------- Desktop 1440x900 ----------
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'en-US',
    });
    const page = await context.newPage();
    errors.push(...collectPageErrors(page));
    await openApp(page, server.baseUrl);

    // --- Validation: list rule, in-cell dropdown, stop-mode rejection ---
    at('validation-dialog');
    await cell(page, 0, 0).click();
    await page.locator('[data-ribbon-tab="data"]').click();
    await page.locator('button[aria-label="Validation"]').click();
    await page.locator(DIALOG).waitFor({ state: 'visible' });
    await shoot(page, 'validation-dialog', DIALOG);
    await page.locator(DIALOG).getByRole('button', { name: 'Add' }).click();
    await page.locator(DIALOG).getByPlaceholder(/A,B,C/).fill('Alpha,Beta,Gamma');
    await page.locator(DIALOG).getByRole('button', { name: 'Save' }).click();
    await page.locator(DIALOG).getByText('Close', { exact: true }).click();
    await page.locator(DIALOG).waitFor({ state: 'detached' });

    at('validation-dropdown');
    await cell(page, 0, 0).click();
    await page.keyboard.press('Alt+ArrowDown');
    await page.locator('[role="listbox"]').waitFor({ state: 'visible' });
    await shoot(page, 'validation-dropdown', '[role="listbox"]');
    await page.locator('[role="listbox"]').getByRole('option', { name: 'Beta' }).click();
    check(
      (await cell(page, 0, 0).getAttribute('title'))?.includes('Beta') ?? false,
      'Picking "Beta" from the validation dropdown did not write the cell'
    );

    await cell(page, 0, 0).dblclick();
    await page.locator('.og-cell-editor').fill('InvalidOption');
    await page.locator('.og-cell-editor').press('Enter');
    await page.locator('[role="alert"]').waitFor({ state: 'visible' });
    check(
      (await page.locator('.og-cell-editor').count()) > 0,
      'A stop-rule rejection let the editor close'
    );
    await shoot(page, 'validation-rejected', '[role="alert"]');
    await page.keyboard.press('Escape');

    // --- Comments: Shift+F2, mark, popover, drawer ---
    at('comments');
    await cell(page, 1, 1).click();
    await page.keyboard.press('Shift+F2');
    await page.locator('textarea[placeholder="Write a note for this cell…"]').fill('Check Q4 variance');
    await page.locator(DIALOG).getByRole('button', { name: 'Save' }).click();
    await page.locator('.og-cell-comment-mark').waitFor({ state: 'visible' });
    await shoot(page, 'comment-mark');
    await page.locator('.og-cell-comment-mark').click();
    await page.getByText('Check Q4 variance').waitFor({ state: 'visible' });
    await shoot(page, 'comment-popover');
    await page.keyboard.press('Escape');

    await page.locator('[data-ribbon-tab="insert"]').click();
    await page.locator('button[aria-label="All comments"]').click();
    await page.locator(DIALOG).waitFor({ state: 'visible' });
    await shoot(page, 'comments-drawer', DIALOG);
    await page.locator(DIALOG).getByText('Close', { exact: true }).click().catch(() => page.keyboard.press('Escape'));
    await page.locator(DIALOG).waitFor({ state: 'detached' }).catch(() => {});

    // --- Hyperlink: internal link, follow jump ---
    // C3 and not A1: A1 carries the stop-mode list rule from the validation stage, which
    // (correctly) refuses "Go to Sheet2" and keeps the editor open, swallowing the chord.
    at('hyperlink');
    await page.locator('button[aria-label="Add sheet"]').click();
    await page.locator('.og-sheet-tab').first().click();
    await cell(page, 2, 2).click();
    await typeIntoCell(page, 2, 2, 'Go to Sheet2');
    await cell(page, 2, 2).click();
    await page.keyboard.press('Control+Shift+KeyK');
    await page.locator(DIALOG).waitFor({ state: 'visible' });
    await shoot(page, 'hyperlink-dialog', DIALOG);
    await page.locator(DIALOG).getByRole('button', { name: 'Cell in This Workbook' }).click();
    await page.locator(DIALOG).getByLabel('Cell Reference').fill('Sheet2!C4');
    await page.locator(DIALOG).getByRole('button', { name: 'Insert' }).click();
    const linkClass = (await cell(page, 2, 2).getAttribute('class')) ?? '';
    check(linkClass.includes('og-cell-link'), 'The internal hyperlink did not style the cell as a link');
    await cell(page, 2, 2).click();
    await page.getByRole('button', { name: 'Open link' }).click();
    await page
      .locator('.og-sheet-tab.is-active')
      .filter({ hasText: 'Sheet2' })
      .waitFor({ state: 'visible' });
    check(
      ((await cell(page, 3, 2).getAttribute('class')) ?? '').includes('is-active'),
      'Following the link did not activate the target cell Sheet2!C4'
    );
    await shoot(page, 'hyperlink-followed');

    // --- Goal Seek ---
    at('goal-seek');
    await page.locator('.og-sheet-tab').first().click();
    await cell(page, 4, 0).click();
    await typeIntoCell(page, 4, 0, '10');
    await cell(page, 4, 1).click();
    await typeIntoCell(page, 4, 1, '=A5*3');
    await cell(page, 4, 1).click();
    await page.locator('[data-ribbon-tab="data"]').click();
    await page.locator('button[aria-label="Goal Seek"]').click();
    await page.locator(DIALOG).waitFor({ state: 'visible' });
    await shoot(page, 'goal-seek', DIALOG);
    await page.locator(DIALOG).getByLabel('To value').fill('60');
    await page.locator(DIALOG).getByLabel('By changing cell').fill('A5');
    await page.locator(DIALOG).getByRole('button', { name: 'OK' }).click();
    check(
      (await cellText(page, 4, 0)).includes('20'),
      `Goal Seek left A5 at "${await cellText(page, 4, 0)}" instead of 20`
    );
    // The goal seek dialog keeps reporting its result until the user closes it (by design),
    // so dismiss it before the next stage.
    await page.keyboard.press('Escape');
    await page.locator(DIALOG).waitFor({ state: 'detached' });

    // --- Sheet protection blocks edits, unprotect restores them ---
    at('protection');
    await page.locator('button[aria-label="Protect"]').click();
    await page.locator(DIALOG).waitFor({ state: 'visible' });
    await shoot(page, 'protection-dialog', DIALOG);
    await page.locator(DIALOG).getByRole('button', { name: 'Protect Sheet' }).click();
    await page.locator('.og-protected-badge').waitFor({ state: 'visible' });
    await shoot(page, 'protected-badge');
    await cell(page, 6, 2).dblclick();
    await page.locator('.og-cell-editor').fill('Blocked');
    await page.locator('.og-cell-editor').press('Enter');
    await page.locator('[role="alert"]').waitFor({ state: 'visible' });
    check((await cellText(page, 6, 2)).trim() === '', 'A protected sheet accepted an edit');
    await page.keyboard.press('Escape');
    await page.locator('button[aria-label="Protect"]').click();
    await page.locator(DIALOG).waitFor({ state: 'visible' });
    await page.locator(DIALOG).getByRole('button', { name: 'Unprotect Sheet' }).click();
    await typeIntoCell(page, 6, 2, 'Now allowed');
    check((await cellText(page, 6, 2)).includes('Now allowed'), 'Unprotecting did not restore editing');

    // --- Duplicates & Text to Columns ---
    at('duplicates-ttc');
    await typeIntoCell(page, 10, 0, 'Name');
    await typeIntoCell(page, 11, 0, 'Ada');
    await typeIntoCell(page, 12, 0, 'Ada');
    await typeIntoCell(page, 13, 0, 'Linus');
    await cell(page, 10, 0).click();
    await cell(page, 13, 0).click({ modifiers: ['Shift'] });
    await page.locator('button[aria-label="Duplicates"]').click();
    await page.locator(DIALOG).waitFor({ state: 'visible' });
    await page.locator(DIALOG).getByRole('button', { name: 'OK' }).click();
    check((await cellText(page, 12, 0)).includes('Linus'), 'Removing duplicates left the wrong rows');

    await cell(page, 10, 1).click();
    await typeIntoCell(page, 10, 1, 'Red,Green,Blue');
    await cell(page, 10, 1).click();
    await page.locator('button[aria-label="Text to Cols"]').click();
    await page.locator(DIALOG).waitFor({ state: 'visible' });
    await page.locator(DIALOG).getByRole('button', { name: 'Next' }).click();
    await page.locator(DIALOG).getByRole('button', { name: 'Finish' }).click();
    check((await cellText(page, 10, 1)).includes('Red'), 'Text to Columns did not split B11');
    check((await cellText(page, 10, 2)).includes('Green'), 'Text to Columns did not fill C11');
    check((await cellText(page, 10, 3)).includes('Blue'), 'Text to Columns did not fill D11');

    // --- Virtualization: 600 pasted rows, spacers, alignment, edge navigation ---
    at('virtualization');
    await page.evaluate(() => {
      const grid = document.querySelector('.og-grid-viewport');
      const dt = new DataTransfer();
      dt.setData('text/plain', Array.from({ length: 600 }, (_, i) => `Row${i + 1}`).join('\n'));
      grid.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await page.waitForTimeout(400);
    const v = await page.evaluate(() => ({
      rendered: document.querySelectorAll('[role="grid"] tbody tr[data-row]').length,
      spacers: document.querySelectorAll('[role="grid"] tbody tr.og-row-spacer').length,
    }));
    check(v.rendered < 100, `Virtualization renders ${v.rendered} rows for a 600-row sheet`);
    check(v.spacers >= 1, 'No spacer rows keep the scroll height of the virtualized sheet');
    await shoot(page, 'virtualized');

    // Row header and cells of every rendered row stand on the same top edge.
    const misaligned = await page.evaluate(() => {
      let worst = 0;
      for (const tr of document.querySelectorAll('[role="grid"] tbody tr[data-row]')) {
        const head = tr.querySelector('th');
        const first = tr.querySelector('[role="gridcell"]');
        if (!head || !first) continue;
        const d = Math.abs(head.getBoundingClientRect().top - first.getBoundingClientRect().top);
        if (d > worst) worst = d;
      }
      return worst;
    });
    check(misaligned <= 1.5, `Row header misaligned with its cells by ${misaligned}px`);

    // Scroll deep and check what is under the pointer is the cell it should be.
    await page.locator('.og-grid-viewport').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.waitForTimeout(400);
    const deep = await page.evaluate(() => {
      const rows = [
        ...document.querySelectorAll('[role="grid"] tbody tr[data-row]'),
      ].map((tr) => Number(tr.getAttribute('data-row')));
      return {
        maxRow: Math.max(...rows),
        rendered: rows.length,
      };
    });
    check(deep.maxRow >= 599, `After scrolling to the bottom the deepest rendered row is ${deep.maxRow}`);
    const hit = await page.evaluate(() => {
      const cells = [...document.querySelectorAll('[role="gridcell"].is-active, [role="gridcell"]')];
      const target = cells[Math.floor(cells.length / 2)];
      if (!target) return 'no cell';
      const r = target.getBoundingClientRect();
      const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return target.contains(el) || el === target ? null : `elementFromPoint hit ${el?.className ?? 'nothing'}`;
    });
    check(hit === null, `Scrolled grid hit-test: ${hit}`);
    await shoot(page, 'virtualized-bottom');

    // Arrow-key navigation must keep the active cell inside the rendered window.
    // Start from the deepest row the bottom scroll actually renders (the window sits
    // right at the sheet end, so hard-coded row 580 is above the window).
    const lastRendered = await page.evaluate(() => {
      const rows = [
        ...document.querySelectorAll('[role="grid"] tbody tr[data-row]'),
      ].map((tr) => Number(tr.getAttribute('data-row')));
      return Math.max(...rows);
    });
    await page
      .locator(`[role="grid"] tbody tr[aria-rowindex="${lastRendered + 1}"] [role="gridcell"]`)
      .first()
      .click();
    for (let i = 0; i < 15; i += 1) {
      await page.keyboard.press('ArrowDown');
    }
    await page.waitForTimeout(200);
    await assertActiveRendered(page);
    await shoot(page, 'virtualized-edge-nav');

    // Undo the paste so later checks run on a small sheet.
    await page.keyboard.press('Control+z');

    // ---------- Phone 390x844: the new dialogs ----------
    at('phone-dialogs');
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US' });
    const ppage = await phone.newPage();
    errors.push(...collectPageErrors(ppage));
    await openApp(ppage, server.baseUrl);
    for (const [label, name] of [
      ['Validation', 'phone-validation-dialog'],
      ['Goal Seek', 'phone-goal-seek'],
      ['Protect', 'phone-protection-dialog'],
    ]) {
      await ppage.locator('[data-ribbon-tab="data"]').click();
      await ppage.locator(`button[aria-label="${label}"]`).click();
      await ppage.locator(DIALOG).waitFor({ state: 'visible' });
      await shoot(ppage, name, DIALOG);
      await ppage.keyboard.press('Escape');
      await ppage.locator(DIALOG).waitFor({ state: 'detached' });
    }
    await ppage.locator('[data-ribbon-tab="insert"]').click();
    await ppage.locator('button[aria-label="All comments"]').click();
    await ppage.locator(DIALOG).waitFor({ state: 'visible' });
    await shoot(ppage, 'phone-comments-drawer', DIALOG);
    await ppage.keyboard.press('Escape');

    // ---------- Small phone 320px: validation dialog ----------
    const tiny = await browser.newContext({ viewport: { width: 320, height: 700 }, locale: 'en-US' });
    const tpage = await tiny.newPage();
    errors.push(...collectPageErrors(tpage));
    await openApp(tpage, server.baseUrl);
    await tpage.locator('[data-ribbon-tab="data"]').click();
    await tpage.locator('button[aria-label="Validation"]').click();
    await tpage.locator(DIALOG).waitFor({ state: 'visible' });
    await shoot(tpage, 'tiny-validation-dialog', DIALOG);

    check(errors.length === 0, `Browser errors:\n${errors.join('\n')}`);

    console.log(
      JSON.stringify({ status: 'PASS', screenshots }, null, 2)
    );
  } catch (err) {
    throw new Error(`[stage ${stage}] ${err.message}${errors.length ? `\nBrowser log:\n${errors.join('\n')}` : ''}`);
  } finally {
    if (browser) await browser.close();
    server.stop();
  }
}

async function cellText(page, row, col) {
  return (await cell(page, row, col).getAttribute('title')) ?? '';
}

main().catch((err) => {
  console.error('[QA-G4-PROOF] FAIL:', err.message);
  process.exit(1);
});
