/**
 * What the privacy proof reads out of a real browser: the remains an earlier version
 * wrote, the stores the workbook may or may not sit in, and the waits for them to go.
 */
import { check } from './harness.mjs';
import { cell, typeRows } from './grid.mjs';

export const SESSION_KEY = 'opengrid:workbook:v1';
export const KEEP_KEY = 'opengrid:keepLocalCopy';
export const SORT_LISTS_KEY = 'opengrid:sortLists';
export const DB_NAME = 'open-suite-session';
export const STORE_NAME = 'sessions';
// The keys that hold no content and may stay while nothing is kept: the language, and that the
// first tour was seen. Every other key of the workbench can hold the values of cells.
const PREFERENCE_KEYS = ['opengrid:locale', 'opengrid:tourSeen'];

// The tour greets a first visit and would sit over the sheet in every shot.
// The proof is about the privacy controls, so the visit counts as done.
export function markTourSeen() {
  window.localStorage.setItem('opengrid:tourSeen', '1');
}

// The content keys of the workbench that are still in localStorage; empty when nothing is kept.
export const contentKeysLeft = (page) =>
  page.evaluate(
    (preferences) => {
      const left = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key.startsWith('opengrid:') && !preferences.includes(key)) left.push(key);
      }
      return left;
    },
    PREFERENCE_KEYS
  );

// The remains of an earlier version, written the way it used to write them:
// localStorage and the session database both hold a workbook of its own, and
// a custom sort list stands beside them that was taken from the cells of a sheet.
export function seedLegacyRemains() {
  if (sessionStorage.getItem('__ogPrivacySeeded') === '1') return;
  sessionStorage.setItem('__ogPrivacySeeded', '1');
  const envelope = {
    app: 'opengrid',
    schemaVersion: 1,
    title: 'Left from an earlier version',
    updatedAt: '2026-01-01T00:00:00.000Z',
    payload: {
      sheets: [{ name: 'OldSheet', data: [['payroll', 12345]], colWidths: {}, styles: {} }],
      activeSheetIndex: 0,
      activeCell: { row: 0, col: 0 },
      selection: { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
    },
  };
  localStorage.setItem('opengrid:workbook:v1', JSON.stringify(envelope));
  localStorage.setItem('opengrid:sortLists', JSON.stringify([['Payroll Alpha', 'Payroll Beta']]));
  const open = indexedDB.open('open-suite-session', 1);
  open.onupgradeneeded = () => {
    if (!open.result.objectStoreNames.contains('sessions')) open.result.createObjectStore('sessions');
  };
  open.onsuccess = () => {
    const db = open.result;
    const tx = db.transaction('sessions', 'readwrite');
    tx.objectStore('sessions').put(JSON.stringify(envelope), 'opengrid:workbook:v1');
    tx.oncomplete = () => db.close();
  };
}

// The names of every database this origin keeps, straight from the browser.
export const idbDatabaseNames = (page) =>
  page.evaluate(async () => (await indexedDB.databases()).map((entry) => entry.name));

// The workbook a database keeps under the session key, or why it cannot be read.
export async function idbSessionProbe(page) {
  return page.evaluate(
    async ({ dbName, storeName, key }) => {
      const names = (await indexedDB.databases()).map((entry) => entry.name);
      if (!names.includes(dbName)) return { database: false, title: null };
      return await new Promise((resolve) => {
        const open = indexedDB.open(dbName, 1);
        open.onerror = () => resolve({ database: true, title: null, error: 'open failed' });
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(storeName, 'readonly');
          const read = tx.objectStore(storeName).get(key);
          read.onsuccess = () => {
            db.close();
            const raw = read.result;
            // The workbench writes the envelope itself, structured-cloned, and older
            // versions wrote a JSON string; the probe reads both.
            if (raw && typeof raw === 'object' && typeof raw.title === 'string') {
              return resolve({ database: true, title: raw.title });
            }
            if (typeof raw === 'string') {
              try {
                return resolve({ database: true, title: JSON.parse(raw).title ?? null });
              } catch {
                return resolve({ database: true, title: null, error: 'no json' });
              }
            }
            resolve({ database: true, title: null, error: 'nothing readable' });
          };
          read.onerror = () => {
            db.close();
            resolve({ database: true, title: null, error: 'read failed' });
          };
        };
      });
    },
    { dbName: DB_NAME, storeName: STORE_NAME, key: SESSION_KEY }
  );
}

// The localStorage write and the database write belong to one save, but the
// second one lands a beat after the first; the checks wait for it.
export async function waitForDatabaseGone(page) {
  let names = [];
  for (let attempt = 0; attempt < 25; attempt += 1) {
    names = await idbDatabaseNames(page);
    if (!names.includes(DB_NAME)) return names;
    await page.waitForTimeout(200);
  }
  return names;
}

// What the browser holds of the workbook, wherever it sits: the entry of the
// session database and the key of localStorage. Nothing of it may be left.
export async function workbookRemains(page) {
  const probe = await idbSessionProbe(page);
  const stored = await page.evaluate((key) => window.localStorage.getItem(key), SESSION_KEY);
  return { inDatabase: probe.title !== null, inLocalStorage: stored !== null };
}

export async function waitForWorkbookGone(page) {
  let remains = { inDatabase: true, inLocalStorage: true };
  for (let attempt = 0; attempt < 25; attempt += 1) {
    remains = await workbookRemains(page);
    if (!remains.inDatabase && !remains.inLocalStorage) return remains;
    await page.waitForTimeout(200);
  }
  return remains;
}

export async function waitForKeptTitle(page, title) {
  let probe = { database: false, title: null };
  for (let attempt = 0; attempt < 25; attempt += 1) {
    probe = await idbSessionProbe(page);
    if (probe.title === title) return probe;
    await page.waitForTimeout(200);
  }
  return probe;
}

/**
 * The way of the audit: the entries go into the first column from A1 on, and the sort dialog
 * takes them as a custom list - from the cells, so the list holds their values. The dialog
 * closes without sorting; what the browser made of the list is for the caller to read.
 */
export async function makeListFromCells(page, entries) {
  await typeRows(page, 0, entries.map((text, row) => [row, [text]]));
  await cell(page, 0, 0).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator('button[aria-label="Open the sort dialog"]').click();
  const panel = page.locator('.og-sort-panel');
  await panel.waitFor({ state: 'visible' });
  await page.getByLabel('Order of level 1').selectOption('list:new');
  const from = page.getByLabel('From the cells');
  const prefilled = await from.inputValue();
  const column = `A1:A${entries.length}`;
  check(prefilled === column, `The list field starts with "${prefilled}", not with the column ${column}`);
  await panel.getByRole('button', { name: 'Import', exact: true }).click();
  await panel.getByRole('button', { name: 'Use this list', exact: true }).click();
  // Whether the browser kept the list is said in the dialog; the caller holds it to the storage.
  const said = await panel.locator('.og-sort-note').allTextContents();
  await panel.getByRole('button', { name: 'Cancel', exact: true }).click();
  await panel.waitFor({ state: 'detached' });
  return said.map((text) => text.trim());
}

/**
 * The dialog closed, and opens again on the same page: the list made before stands among the
 * orders - kept or not, it lasts as long as the page is open. Says which orders level 1 offers;
 * `whileOpen` runs with the dialog open and the orders read, for a picture of it.
 */
export async function ordersOfferedOnReopen(page, whileOpen) {
  await cell(page, 0, 0).click();
  await page.locator('[data-ribbon-tab="data"]').click();
  await page.locator('button[aria-label="Open the sort dialog"]').click();
  const panel = page.locator('.og-sort-panel');
  await panel.waitFor({ state: 'visible' });
  const labels = await page
    .getByLabel('Order of level 1')
    .locator('option')
    .allTextContents()
    .then((texts) => texts.map((text) => text.trim()));
  if (whileOpen) await whileOpen(labels);
  await panel.getByRole('button', { name: 'Cancel', exact: true }).click();
  await panel.waitFor({ state: 'detached' });
  return labels;
}
