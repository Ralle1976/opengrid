/**
 * scripts/lib/downloads.mjs — capturing what the browser downloads, with a clock on the main thread:
 * its long tasks are what a user feels as a frozen page.
 */
import fs from 'node:fs';
import XLSX from 'xlsx';

const DOWNLOAD_TIMEOUT = 60_000;
export const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

/** Forgets earlier measurements; from now on every main-thread task of 50ms or more is recorded. */
export async function watchLongTasks(page) {
  await page.evaluate(() => {
    if (!window.__longTasks) {
      window.__longTasks = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) window.__longTasks.push(Math.round(entry.duration));
      }).observe({ type: 'longtask' });
    }
    window.__longTasks.length = 0;
  });
}

export const longTasks = (page) => page.evaluate(() => window.__longTasks ?? []);

export const longest = (durations) => Math.max(0, ...durations);

/** Clicks a control and saves the download it triggers; `ms` is the time until the browser offered the file. */
export async function downloadFromClick(page, click) {
  const started = Date.now();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: DOWNLOAD_TIMEOUT }),
    click(),
  ]);
  const bytes = fs.readFileSync(await download.path());
  return { name: download.suggestedFilename(), bytes, ms: Date.now() - started };
}

/** The text of one entry of a ZIP package such as an .ods file; null when the package has no such entry. */
export function zipEntry(bytes, name) {
  const archive = XLSX.CFB.read(bytes, { type: 'array' });
  // Nested entries sit under an absolute path in the library's container view.
  const entry = XLSX.CFB.find(archive, name) ?? XLSX.CFB.find(archive, `/${name}`);
  return entry?.content ? new TextDecoder().decode(entry.content) : null;
}
