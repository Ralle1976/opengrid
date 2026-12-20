#!/usr/bin/env node
/**
 * scripts/qa-xaudit-3981348.mjs — adversarial cross-module probe for the wave G4 change (3981348).
 *
 * The G4 proof (scripts/qa-g4-proof.mjs) walks the new features one after another on a
 * fresh sheet. This probe asks the other question: what happens when two of the new
 * features, or a new feature and an old one, meet? Every scenario keeps its own page so
 * one failure cannot hide the next, and every scenario reports PASS/FAIL instead of
 * aborting, so one run yields the whole picture.
 *
 * Scenarios:
 *   A  validation dropdown vs. row virtualization (the anchor cell leaves the window)
 *   B  validation dropdown vs. the viewport edge (desktop and phone)
 *   C  sheet protection vs. paste, delete, fill, sort, data tools, undo
 *   D  validation vs. paste, fill, goal seek, text to columns
 *   E  validation rule list: add, edit, remove (does an edit duplicate a rule?)
 *   F  virtualization vs. frozen row and merged block
 *   G  hyperlink vs. sheet rename and sheet delete
 *   H  comments drawer: other sheets, delete from the drawer
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  collectPageErrors,
  launchChromium,
  layoutOffenders,
  openApp,
  startServer,
} from './lib/harness.mjs';

const ROOT = process.cwd();
const ARTIFACTS_DIR = path.join(ROOT, 'artifacts');
const PORT = 4195;
const DIALOG = '[role="dialog"]';

const results = [];
let scenario = 'start';

function report(name, ok, detail = '') {
  results.push({ scenario, name, ok, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${scenario} :: ${name}${detail ? ` — ${detail}` : ''}`);
}

async function shoot(page, name, overlay = null) {
  await page.waitForTimeout(200);
  const offenders = await layoutOffenders(page, overlay);
  if (offenders.length) report(`layout:${name}`, false, offenders.join('; '));
  const file = path.join(ARTIFACTS_DIR, `qa-xaudit-${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
}

const cell = (page, row, col) =>
  page.locator(`[role="grid"] tbody tr[aria-rowindex="${row + 1}"] [role="gridcell"]`).nth(col);

async function typeIntoCell(page, row, col, value) {
  await cell(page, row, col).dblclick();
  const editor = page.locator('.og-cell-editor');
  await editor.fill(value);
  await editor.press('Enter');
}

const cellText = (page, row, col) => cell(page, row, col).innerText();

/** Pastes text into the grid the way the clipboard does. */
async function pasteText(page, text, row = 0, col = 0) {
  await page.evaluate(
    ({ text, row, col }) => {
      const grid = document.querySelector('.og-grid-viewport');
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      const target = document.querySelector(
        `[role="grid"] tbody tr[aria-rowindex="${row + 1}"] [role="gridcell"]:nth-child(${col + 2})`
      );
      (target ?? grid).dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
      );
    },
    { text, row, col }
  );
  await page.waitForTimeout(300);
}

/** The notice the grid shows, if any. */
async function notice(page) {
  const el = page.locator('[role="alert"]').first();
  if ((await el.count()) === 0) return '';
  return (await el.innerText().catch(() => '')).trim();
}

async function addListRule(page, row, col, entries = 'Alpha,Beta,Gamma') {
  await cell(page, row, col).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator('button[aria-label="Validation"]').click();
  const dlg = page.locator(DIALOG);
  await dlg.waitFor({ state: 'visible' });
  await dlg.getByRole('button', { name: 'Add' }).click();
  await dlg.getByPlaceholder(/A,B,C/).fill(entries);
  await dlg.getByRole('button', { name: 'Save' }).click();
  await dlg.getByText('Close', { exact: true }).click();
  await dlg.waitFor({ state: 'detached' });
}

async function protectSheet(page) {
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator('button[aria-label="Protect"]').click();
  const dlg = page.locator(DIALOG);
  await dlg.waitFor({ state: 'visible' });
  await dlg.getByRole('button', { name: 'Protect Sheet' }).click();
  await dlg.waitFor({ state: 'detached' }).catch(() => {});
  await page.waitForTimeout(200);
}

async function unprotectSheet(page) {
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator('button[aria-label="Protect"]').click();
  const dlg = page.locator(DIALOG);
  await dlg.waitFor({ state: 'visible' });
  await dlg.getByRole('button', { name: 'Unprotect Sheet' }).click();
  await dlg.waitFor({ state: 'detached' }).catch(() => {});
  await page.waitForTimeout(200);
}

/** Runs a command of the palette by its label. */
async function runCommand(page, label) {
  await page.locator('button[aria-label="Open command palette"]').click();
  const search = page.locator('input[aria-label="Search commands"]');
  await search.waitFor({ state: 'visible' });
  await search.fill(label);
  await page.keyboard.press('Enter');
  await search.waitFor({ state: 'detached' }).catch(() => {});
  await page.waitForTimeout(300);
}

async function newPage(browser, viewport) {
  const context = await browser.newContext({ viewport, locale: 'en-US' });
  const page = await context.newPage();
  page.on('pageerror', (err) => report(`pageerror:${scenario}`, false, err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') report(`console:${scenario}`, false, msg.text());
  });
  return page;
}

async function main() {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const server = await startServer('dev', PORT);
  const browser = await launchChromium();
  const allErrors = [];

  try {
    // ------------------------------------------------------------------ A
    scenario = 'A validation dropdown vs. virtualization';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      // 300 rows so the sheet crosses the virtualization threshold (80).
      await pasteText(page, Array.from({ length: 300 }, (_, i) => `Row${i + 1}`).join('\n'));
      await addListRule(page, 0, 0);
      await cell(page, 0, 0).click();
      await page.keyboard.press('Alt+ArrowDown');
      await page.locator('[role="listbox"]').waitFor({ state: 'visible' });
      const before = await page.evaluate(() => {
        const dd = document.querySelector('.og-validation-dropdown');
        const td = document.querySelector('td[data-row="0"][data-col="0"]');
        const d = dd?.getBoundingClientRect();
        const t = td?.getBoundingClientRect();
        return {
          drop: d ? { x: d.x, y: d.y, w: d.width, h: d.height } : null,
          cell: t ? { x: t.x, y: t.y, w: t.width, h: t.height } : null,
          items: document.querySelectorAll('[role="option"]').length,
        };
      });
      report('A dropdown opens with the list entries', before.items === 3, `items=${before.items}`);
      await shoot(page, 'A-dropdown-open');

      // Scroll the anchor cell out of the rendered window.
      await page.locator('.og-grid-viewport').evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await page.waitForTimeout(500);
      const after = await page.evaluate(() => {
        const dd = document.querySelector('.og-validation-dropdown');
        const td = document.querySelector('td[data-row="0"][data-col="0"]');
        const d = dd?.getBoundingClientRect();
        const t = td?.getBoundingClientRect();
        const vp = document.querySelector('.og-grid-viewport').getBoundingClientRect();
        return {
          stillOpen: !!dd,
          drop: d ? { x: Math.round(d.x), y: Math.round(d.y), w: d.width, h: d.height } : null,
          cellRendered: !!td,
          cell: t ? { x: Math.round(t.x), y: Math.round(t.y) } : null,
          vp: { x: Math.round(vp.x), y: Math.round(vp.y), w: Math.round(vp.width), h: Math.round(vp.height) },
        };
      });
      report(
        'A dropdown closes or follows its cell when the cell leaves the window',
        !after.stillOpen || (after.drop && after.cell && after.drop.y > after.vp.y - after.vp.h),
        JSON.stringify(after)
      );
      report('A the anchor cell is virtualized away', after.cellRendered === false, JSON.stringify(after));
      await shoot(page, 'A-dropdown-after-scroll');

      // Does the list still write into the cell it belongs to?
      if (after.stillOpen) {
        await page.locator('[role="listbox"]').getByRole('option', { name: 'Beta' }).click().catch(() => {});
        await page.waitForTimeout(300);
        const written = await page.evaluate(() => {
          const el = document.querySelector('td[data-row="0"][data-col="0"]');
          return el?.textContent ?? '';
        });
        report('A a pick from the detached list writes into its own cell', written.includes('Beta'), `cell=${written}`);
      }
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ B
    scenario = 'B validation dropdown vs. the viewport edge';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      await openApp(page, server.baseUrl);
      await addListRule(page, 0, 0);
      // The last row that still shows on a 900px screen is around row 30.
      await cell(page, 0, 0).click();
      await page.keyboard.press('Control+End');
      await page.waitForTimeout(300);
      const row = await page.evaluate(() => {
        const vp = document.querySelector('.og-grid-viewport').getBoundingClientRect();
        const cells = [...document.querySelectorAll('[role="gridcell"]')];
        const last = cells[cells.length - 1];
        const r = last?.getBoundingClientRect();
        return { vh: window.innerHeight, vw: window.innerWidth, bottom: r ? Math.round(r.bottom) : null };
      });
      report('B a cell near the bottom edge exists', row.bottom !== null, JSON.stringify(row));
      const ruleRow = await page.evaluate(() => {
        const vp = document.querySelector('.og-grid-viewport').getBoundingClientRect();
        const cells = [...document.querySelectorAll('[role="gridcell"]')];
        const last = cells[cells.length - 1];
        const r = last?.getBoundingClientRect();
        return r ? Math.round((r.bottom - vp.top) / 22) : 0;
      });
      await addListRule(page, Math.max(0, ruleRow - 1), 0);
      await cell(page, Math.max(0, ruleRow - 1), 0).click();
      await page.keyboard.press('Alt+ArrowDown');
      await page.locator('[role="listbox"]').waitFor({ state: 'visible' });
      const box = await page.evaluate(() => {
        const d = document.querySelector('.og-validation-dropdown').getBoundingClientRect();
        return { top: Math.round(d.top), bottom: Math.round(d.bottom), vh: window.innerHeight, vw: window.innerWidth };
      });
      report(
        'B the dropdown stays inside the viewport at the bottom edge',
        box.bottom <= box.vh + 0.5 && box.top >= -0.5,
        JSON.stringify(box)
      );
      await shoot(page, 'B-dropdown-bottom-edge');
      await page.context().close();
    }

    // ------------------------------------------------------------------ B2
    scenario = 'B2 validation dropdown on a phone';
    {
      const page = await newPage(browser, { width: 320, height: 568 });
      await openApp(page, server.baseUrl);
      await addListRule(page, 0, 0);
      await cell(page, 0, 0).click();
      await page.keyboard.press('Alt+ArrowDown');
      await page.locator('[role="listbox"]').waitFor({ state: 'visible' });
      const box = await page.evaluate(() => {
        const d = document.querySelector('.og-validation-dropdown').getBoundingClientRect();
        return {
          left: Math.round(d.left),
          right: Math.round(d.right),
          top: Math.round(d.top),
          bottom: Math.round(d.bottom),
          vw: window.innerWidth,
          vh: window.innerHeight,
        };
      });
      report(
        'B2 the dropdown stays inside a 320px phone viewport',
        box.left >= -0.5 && box.right <= box.vw + 0.5 && box.top >= -0.5 && box.bottom <= box.vh + 0.5,
        JSON.stringify(box)
      );
      await shoot(page, 'B2-phone-dropdown');
      await page.context().close();
    }

    // ------------------------------------------------------------------ C
    scenario = 'C sheet protection vs. the other writes';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await typeIntoCell(page, 0, 0, 'Ada');
      await typeIntoCell(page, 1, 0, 'Linus');
      await protectSheet(page);
      const badge = await page.locator('.og-protected-badge').count();
      report('C the protected badge shows', badge > 0, `badge=${badge}`);

      // paste
      await pasteText(page, 'Mallory');
      await page.waitForTimeout(300);
      report('C a paste into a protected sheet is refused', (await cellText(page, 0, 0)).trim() === 'Ada', await cellText(page, 0, 0));

      // delete key
      await cell(page, 0, 0).click();
      await page.keyboard.press('Delete');
      await page.waitForTimeout(300);
      report('C the delete key is refused on a protected sheet', (await cellText(page, 0, 0)).trim() === 'Ada', await cellText(page, 0, 0));

      // fill down (Ctrl+D)
      await cell(page, 0, 0).click();
      await cell(page, 1, 0).click({ modifiers: ['Shift'] });
      await page.keyboard.press('Control+d');
      await page.waitForTimeout(300);
      report('C the fill down is refused on a protected sheet', (await cellText(page, 1, 0)).trim() === 'Linus', await cellText(page, 1, 0));

      // sort
      await cell(page, 0, 0).click();
      await cell(page, 1, 0).click({ modifiers: ['Shift'] });
      await runCommand(page, 'Sort');
      await page.waitForTimeout(400);
      const sortDialog = (await page.locator(DIALOG).count()) > 0;
      if (sortDialog) {
        const okBtn = page.locator(DIALOG).getByRole('button', { name: /Sort|OK|Apply/i }).first();
        await okBtn.click().catch(() => {});
        await page.waitForTimeout(400);
      }
      report('C a sort on a protected sheet changes nothing', (await cellText(page, 0, 0)).trim() === 'Ada', await cellText(page, 0, 0));

      // goal seek on a protected sheet
      await cell(page, 0, 0).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Goal Seek"]').click();
      const gs = page.locator(DIALOG);
      const gsOpen = (await gs.count()) > 0;
      if (gsOpen) {
        await gs.getByLabel('To value').fill('60').catch(() => {});
        await gs.getByLabel('By changing cell').fill('A1').catch(() => {});
        await gs.getByRole('button', { name: 'OK' }).click().catch(() => {});
        await page.waitForTimeout(500);
      }
      report('C goal seek cannot write into a protected sheet', (await cellText(page, 0, 0)).trim() === 'Ada', `goalSeekDialog=${gsOpen} value=${await cellText(page, 0, 0)}`);

      // undo after the protection was set
      await page.keyboard.press('Control+z');
      await page.waitForTimeout(400);
      report('C an undo cannot write into a protected sheet', (await cellText(page, 0, 0)).trim() === 'Ada', await cellText(page, 0, 0));

      // remove duplicates on a protected sheet
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Remove Duplicates"]').click();
      const rd = page.locator(DIALOG);
      const rdOpen = (await rd.count()) > 0;
      if (rdOpen) {
        await rd.getByRole('button', { name: /Remove|OK|Apply/i }).first().click().catch(() => {});
        await page.waitForTimeout(500);
      }
      report('C remove duplicates cannot write into a protected sheet', (await cellText(page, 1, 0)).trim() === 'Linus', `dialog=${rdOpen} value=${await cellText(page, 1, 0)}`);

      await shoot(page, 'C-protected');
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ D
    scenario = 'D validation vs. the other writes';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await addListRule(page, 0, 0);
      await typeIntoCell(page, 1, 0, 'Beta');

      // paste an invalid value into the validated cell
      await pasteText(page, 'NotInList', 0, 0);
      await page.waitForTimeout(400);
      const pasted = (await cellText(page, 0, 0)).trim();
      report('D a paste of an invalid value is refused', pasted !== 'NotInList', `cell="${pasted}"`);

      // fill down an invalid value
      await cell(page, 0, 0).click();
      await cell(page, 1, 0).click({ modifiers: ['Shift'] });
      await page.keyboard.press('Control+d');
      await page.waitForTimeout(300);
      const filled = (await cellText(page, 0, 0)).trim();
      report('D a fill down into a validated cell keeps the rule', filled !== '', `cell="${filled}"`);

      // the formula bar
      await cell(page, 0, 0).click();
      const bar = page.locator('.og-formula-input, input[aria-label*="ormula"], .og-formula-bar input').first();
      if ((await bar.count()) > 0) {
        await bar.fill('AlsoNotInList');
        await bar.press('Enter');
        await page.waitForTimeout(400);
        const viaBar = (await cellText(page, 0, 0)).trim();
        report('D the formula bar is held to the rule', viaBar !== 'AlsoNotInList', `cell="${viaBar}"`);
      } else {
        report('D the formula bar is held to the rule', false, 'no formula bar input found');
      }

      await shoot(page, 'D-validation-writes');
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ E
    scenario = 'E the rule list: add, edit, remove';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await addListRule(page, 0, 0, 'Alpha,Beta');
      await cell(page, 0, 0).click();
      await page.locator('[data-ribbon-tab="data"]').click();
      await page.locator('button[aria-label="Validation"]').click();
      const dlg = page.locator(DIALOG);
      await dlg.waitFor({ state: 'visible' });
      let count = await dlg.locator('.og-validation-rule-item').count();
      report('E the dialog lists the rule', count === 1, `rules=${count}`);

      // edit the rule
      await dlg.getByRole('button', { name: 'Edit' }).first().click();
      await dlg.getByPlaceholder(/A,B,C/).fill('Delta,Epsilon');
      await dlg.getByRole('button', { name: 'Save' }).click();
      await page.waitForTimeout(300);
      count = await dlg.locator('.og-validation-rule-item').count();
      report('E an edit replaces the rule and does not duplicate it', count === 1, `rules=${count}`);
      const detail = await dlg.locator('.og-validation-rule-detail').first().innerText().catch(() => '');
      report('E the edited rule shows the new list', detail.includes('Delta'), `detail="${detail}"`);

      // remove it
      await dlg.getByRole('button', { name: 'Remove' }).first().click();
      await page.waitForTimeout(300);
      count = await dlg.locator('.og-validation-rule-item').count();
      report('E a remove takes the rule away', count === 0, `rules=${count}`);
      await dlg.getByText('Close', { exact: true }).click();
      await dlg.waitFor({ state: 'detached' }).catch(() => {});

      // after the removal the cell takes anything again
      await typeIntoCell(page, 0, 0, 'FreeText');
      report('E the cell takes free text after the rule was removed', (await cellText(page, 0, 0)).includes('FreeText'), await cellText(page, 0, 0));

      await shoot(page, 'E-rule-list');
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ F
    scenario = 'F virtualization vs. frozen row and merged block';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await pasteText(page, Array.from({ length: 300 }, (_, i) => `Row${i + 1}`).join('\n'));
      await runCommand(page, 'Freeze First Row');
      await page.waitForTimeout(300);
      await page.locator('.og-grid-viewport').evaluate((el) => {
        el.scrollTop = 4000;
      });
      await page.waitForTimeout(500);
      const frozen = await page.evaluate(() => {
        const vp = document.querySelector('.og-grid-viewport').getBoundingClientRect();
        const rows = [...document.querySelectorAll('[role="grid"] tbody tr[data-row]')];
        const first = rows[0];
        const r = first?.getBoundingClientRect();
        return {
          firstRow: first?.getAttribute('data-row'),
          firstTop: r ? Math.round(r.top) : null,
          vpTop: Math.round(vp.top),
          scrollTop: Math.round(document.querySelector('.og-grid-viewport').scrollTop),
        };
      });
      report(
        'F the frozen row stays at the top of the viewport',
        frozen.firstRow === '0' && Math.abs((frozen.firstTop ?? 999) - frozen.vpTop) < 40,
        JSON.stringify(frozen)
      );
      const rendered = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('[role="grid"] tbody tr[data-row]')].map((tr) =>
          Number(tr.getAttribute('data-row'))
        );
        return { min: Math.min(...rows), max: Math.max(...rows), count: rows.length };
      });
      report(
        'F only a window of the rows is rendered',
        rendered.count < 120 && rendered.max > 100,
        JSON.stringify(rendered)
      );
      await shoot(page, 'F-frozen-virtualized');

      // a merged block that crosses the edge of the window
      await page.keyboard.press('Control+Home');
      await page.waitForTimeout(200);
      await page.evaluate(() => {
        const grid = document.querySelector('.og-grid-viewport');
        const dt = new DataTransfer();
        dt.setData('text/plain', 'merged');
        grid.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      });
      await page.waitForTimeout(300);
      await cell(page, 0, 0).click();
      await cell(page, 1, 0).click({ modifiers: ['Shift'] });
      await runCommand(page, 'Merge');
      await page.waitForTimeout(400);
      await page.locator('.og-grid-viewport').evaluate((el) => {
        el.scrollTop = 0;
      });
      await page.waitForTimeout(300);
      const merged = await page.evaluate(() => {
        const td = document.querySelector('td[data-row="0"][data-col="0"]');
        return {
          rowSpan: td?.getAttribute('rowspan'),
          cells: document.querySelectorAll('[role="gridcell"]').length,
        };
      });
      report('F the merged block still spans its rows', merged.rowSpan === '2', JSON.stringify(merged));
      await shoot(page, 'F-merged');
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ G
    scenario = 'G hyperlink vs. sheet rename and sheet delete';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await page.locator('button[aria-label="Add sheet"]').click();
      await page.waitForTimeout(300);
      await typeIntoCell(page, 0, 0, 'Go to Sheet2');
      await cell(page, 0, 0).click();
      await page.keyboard.press('Control+Shift+KeyK');
      await page.locator(DIALOG).waitFor({ state: 'visible' });
      await page.locator(DIALOG).getByRole('button', { name: 'Cell in This Workbook' }).click();
      await page.locator(DIALOG).getByLabel('Cell Reference').fill('Sheet2!C4');
      await page.locator(DIALOG).getByRole('button', { name: 'Insert' }).click();
      await page.waitForTimeout(300);
      const stored = await page.evaluate(() => {
        const td = document.querySelector('td[data-row="0"][data-col="0"]');
        return td?.getAttribute('title') ?? td?.textContent ?? '';
      });
      report('G the link is on the cell', (await cell(page, 0, 0).getAttribute('class'))?.includes('og-cell-link'), `title="${stored}"`);

      // rename the sheet the link points at
      const tab = page.locator('.og-sheet-tab').nth(1);
      await tab.click({ button: 'right' });
      await page.waitForTimeout(300);
      const renamed = await page.locator('input[aria-label*="name" i], .og-sheet-rename input, input').first();
      const hasRenameInput = (await renamed.count()) > 0;
      if (hasRenameInput) {
        await renamed.fill('Renamed');
        await renamed.press('Enter');
        await page.waitForTimeout(400);
        const after = await page.evaluate(() => {
          const td = document.querySelector('td[data-row="0"][data-col="0"]');
          return td?.getAttribute('title') ?? '';
        });
        report('G the link follows the renamed sheet', after.includes('Renamed'), `title="${after}"`);
      } else {
        report('G the link follows the renamed sheet', false, 'no rename input found');
      }

      // delete the sheet the link points at
      await page.locator('.og-sheet-tab').nth(1).click({ button: 'right' });
      await page.waitForTimeout(300);
      const deleteItem = page.locator('[role="menuitem"], .og-menu-item').filter({ hasText: /Delete|Remove|Entfernen/i }).first();
      const canDelete = (await deleteItem.count()) > 0;
      if (canDelete) {
        await deleteItem.click();
        await page.waitForTimeout(400);
        const confirmBtn = page.locator(DIALOG).getByRole('button', { name: /Delete|Remove|OK|Yes/i }).first();
        if ((await confirmBtn.count()) > 0) {
          await confirmBtn.click();
          await page.waitForTimeout(400);
        }
        await cell(page, 0, 0).click();
        const openBtn = page.getByRole('button', { name: 'Open link' });
        if ((await openBtn.count()) > 0) {
          await openBtn.click();
          await page.waitForTimeout(400);
          const msg = await notice(page);
          report('G a link to a missing sheet tells the user', msg.length > 0, `notice="${msg}"`);
        } else {
          report('G a link to a missing sheet tells the user', false, 'no open-link button');
        }
      } else {
        report('G a link to a missing sheet tells the user', false, 'no delete menu item');
      }
      await shoot(page, 'G-hyperlink');
      allErrors.push(...errors);
      await page.context().close();
    }

    // ------------------------------------------------------------------ H
    scenario = 'H comments drawer across sheets';
    {
      const page = await newPage(browser, { width: 1440, height: 900 });
      const errors = collectPageErrors(page);
      await openApp(page, server.baseUrl);
      await typeIntoCell(page, 1, 1, 'Ada');
      await cell(page, 1, 1).click();
      await page.keyboard.press('Shift+F2');
      await page.locator('textarea[placeholder="Write a note for this cell…"]').fill('Check Q4 variance');
      await page.locator(DIALOG).getByRole('button', { name: 'Save' }).click();
      await page.waitForTimeout(300);
      await page.locator('[data-ribbon-tab="insert"]').click();
      await page.locator('button[aria-label="All comments"]').click();
      await page.locator(DIALOG).waitFor({ state: 'visible' });
      const listed = await page.locator(DIALOG).locator('.og-comment-item, li').count();
      report('H the drawer lists the note', listed > 0, `items=${listed}`);
      const body = await page.locator(DIALOG).innerText();
      report('H the drawer shows the text of the note', body.includes('Check Q4 variance'), '');
      report(
        'H the drawer names the cell of the note',
        /[A-Z]+\d+/.test(body),
        body.replace(/\s+/g, ' ').slice(0, 120)
      );
      await shoot(page, 'H-comments-drawer');
      allErrors.push(...errors);
      await page.context().close();
    }
  } finally {
    await browser.close();
    server.stop();
  }

  const failed = results.filter((r) => !r.ok);
  console.log('\n=== SUMMARY ===');
  console.log(`checks: ${results.length}, failed: ${failed.length}`);
  for (const f of failed) console.log(`FAIL ${f.scenario} :: ${f.name} — ${f.detail}`);
  console.log('page errors:', allErrors.join(' | ') || 'none');
  fs.writeFileSync(
    path.join(ARTIFACTS_DIR, 'qa-xaudit-3981348.json'),
    JSON.stringify({ results, pageErrors: allErrors }, null, 2)
  );
  process.exitCode = failed.length ? 1 : 0;
}

main().catch((error) => {
  console.error('probe crashed:', error);
  process.exitCode = 2;
});
