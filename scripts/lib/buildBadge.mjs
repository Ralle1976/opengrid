/**
 * scripts/lib/buildBadge.mjs — the build badge must read v<version> · <sha>, carry the build date
 * as tooltip, and sit beside — never on top of — the sheet tabs and selection stats.
 */
import { check } from './harness.mjs';

export async function verifyVersionBadge(page, stage) {
  const info = await page.evaluate(() => {
    const badge = document.querySelector('.og-build-version');
    if (!(badge instanceof HTMLElement)) return null;
    const box = badge.getBoundingClientRect();
    const neighbours = [
      ...document.querySelectorAll(
        '.og-telemetry span, .og-sheet-tab, .og-statusbar button, .og-filter-note'
      ),
    ].filter((el) => el !== badge && !badge.contains(el) && !el.contains(badge));
    const overlap = neighbours.some((el) => {
      const r = el.getBoundingClientRect();
      return box.left < r.right && box.right > r.left && box.top < r.bottom && box.bottom > r.top;
    });
    const bar = document.querySelector('.og-statusbar');
    return {
      text: badge.textContent,
      title: badge.getAttribute('title'),
      overlap,
      visible:
        box.width > 0 && box.height > 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight,
      barOverflow: bar ? bar.scrollWidth > bar.clientWidth : true,
    };
  });
  check(info !== null, `${stage}: .og-build-version badge missing from the status bar`);
  check(
    /^v\d+\.\d+\.\d+ · [0-9a-f]{7,}$/.test(info.text),
    `${stage}: badge text "${info.text}" does not match v<version> · <short-sha>`
  );
  check(/^Built \d{4}-\d{2}-\d{2}T/.test(info.title ?? ''), `${stage}: badge tooltip lacks the build date`);
  check(!info.overlap, `${stage}: badge overlaps neighbouring status bar content`);
  check(info.visible && !info.barOverflow, `${stage}: badge clipped or status bar overflowing`);
}
