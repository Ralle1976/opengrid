/**
 * scripts/lib/noticeProof.mjs — the notice banner at its longest. A file is opened whose names
 * could not be read, on a desktop, on a tablet both ways round and on a phone both ways round:
 * the banner that names them takes a bounded share of the screen, the words that do not fit
 * scroll inside it, and its dismiss button is a target a finger finds (#66, #67).
 */
import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';
import { ARTIFACTS_DIR, check, collectPageErrors, openApp } from './harness.mjs';
import { importFile } from './fileProof.mjs';

const BANNER = '.og-notice';
const TEXT = '.og-notice-text';
const DISMISS = '.og-notice-dismiss';

/** What the banner may take at most, and the share of a short screen (styles/notice.css). */
const TALLEST = 160;
const SHARE = 0.25;
/** The room a finger needs: the smallest target a touch may have. */
const TOUCH = 44;

// Excel lets a name have 255 letters at most; the first of the names always stands in the notice.
const LONGEST_NAME = 'L'.repeat(255);

// The screens the banner is measured on. A tablet is known by its coarse pointer alone: it is
// wider than a phone and taller than the landscape, so only that tells the style it is a touch.
const SCREENS = [
  { name: 'desktop', width: 1920, height: 1080, touch: false },
  { name: 'tablet', width: 820, height: 1180, touch: true },
  { name: 'tablet-landscape', width: 1180, height: 820, touch: true },
  { name: 'phone', width: 393, height: 852, touch: true },
  { name: 'phone-landscape', width: 852, height: 393, touch: true },
];
// Half of the square a finger needs, a pixel inside its edge: where a tap has to find the button.
const REACH = TOUCH / 2 - 1;

/** A workbook whose names reach into another file: none can be read, and the notice names them. */
function fileWithUnreadNames() {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([[1], [2]]), 'Sales');
  book.Workbook = {
    Names: Array.from({ length: 6 }, (_, at) => ({
      Name: at === 0 ? LONGEST_NAME : `Elsewhere${at}`,
      Ref: '[2]Sales!$A$1',
    })),
  };
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
}

/**
 * What the browser says of the banner: its height against what it may take, whether its words
 * scroll, and whether the square a finger needs around the dismiss button leads to that button.
 */
async function measure(page) {
  return page.evaluate(
    ({ banner, text, dismiss, tallest, share, reach }) => {
      const box = (el) => el.getBoundingClientRect();
      const b = box(document.querySelector(banner));
      const words = document.querySelector(text);
      const button = document.querySelector(dismiss);
      const d = box(button);
      // The corners and the sides of the square, a pixel inside its edge.
      const cx = d.left + d.width / 2;
      const cy = d.top + d.height / 2;
      const misses = [
        [-reach, -reach],
        [0, -reach],
        [reach, -reach],
        [-reach, 0],
        [reach, 0],
        [-reach, reach],
        [0, reach],
        [reach, reach],
      ]
        .filter(([dx, dy]) => {
          const hit = document.elementFromPoint(cx + dx, cy + dy);
          return hit !== button && !button.contains(hit);
        })
        .map(([dx, dy]) => `${dx >= 0 ? '+' : ''}${dx}, ${dy >= 0 ? '+' : ''}${dy}`);
      words.scrollTop = 60;
      const scrolled = words.scrollTop;
      words.scrollTop = 0;
      return {
        height: b.height,
        allowed: Math.min(tallest, window.innerHeight * share),
        cx,
        cy,
        // Whole inside the window, and the button whole inside the banner.
        inside:
          b.top >= -0.5 &&
          b.bottom <= window.innerHeight + 0.5 &&
          b.left >= -0.5 &&
          b.right <= window.innerWidth + 0.5 &&
          d.top >= b.top - 0.5 &&
          d.bottom <= b.bottom + 0.5 &&
          d.right <= window.innerWidth + 0.5,
        over: words.scrollHeight > words.clientHeight + 1,
        scrolled,
        misses,
        coarse: window.matchMedia('(pointer: coarse)').matches,
        said: words.textContent,
      };
    },
    { banner: BANNER, text: TEXT, dismiss: DISMISS, tallest: TALLEST, share: SHARE, reach: REACH }
  );
}

/**
 * Opens the file on every screen and measures the banner it brings. `shoot` takes a picture of
 * each; `errors` collects what the pages log.
 */
export async function noticeProof(browser, server, shoot, errors) {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const filePath = path.join(ARTIFACTS_DIR, 'unread-names.xlsx');
  fs.writeFileSync(filePath, fileWithUnreadNames());
  const heights = [];

  for (const screen of SCREENS) {
    const context = await browser.newContext({
      viewport: { width: screen.width, height: screen.height },
      hasTouch: screen.touch,
      locale: 'en-US',
    });
    const page = await context.newPage();
    const pageErrors = collectPageErrors(page);
    try {
      await openApp(page, server.baseUrl);
      await importFile(page, filePath);
      await page.locator(BANNER).waitFor({ state: 'visible' });
      await page.waitForTimeout(300);

      const m = await measure(page);
      console.log('[notice-debug]', screen.name, JSON.stringify({ ...m, said: `${m.said.length} chars` }));
      const where = `${screen.name} (${screen.width}x${screen.height})`;
      check(
        m.said.includes('6 names of the file were not taken over'),
        `The notice on ${where} does not count the names it left out: "${m.said}"`
      );
      // The list stops at its first name: the others stand behind the mark.
      check(m.said.includes(`${LONGEST_NAME} …`), `The notice on ${where} lists more than the first long name`);
      check(!m.said.includes('Elsewhere'), `The notice on ${where} still lists the names behind the mark`);
      check(
        m.height <= m.allowed + 0.5,
        `The notice on ${where} is ${m.height}px tall; it may take ${m.allowed}px`
      );
      check(m.inside, `The notice on ${where} or its dismiss button leaves the window or the banner`);
      check(!m.over || m.scrolled > 0, `The notice on ${where} is cut off where its words do not fit`);
      if (screen.touch) {
        check(m.coarse, `The context of ${where} is not the touch screen the proof needs`);
        check(
          m.misses.length === 0,
          `The dismiss button of the notice on ${where} is missed by a ${TOUCH}px finger at: ${m.misses.join('; ')}`
        );
      }
      await shoot(page, `notice-${screen.name}`);

      // The button ends the notice where it is hit: a finger on a touch screen hits it in the
      // corner of the square it needs, where its box alone would miss.
      if (screen.touch) {
        await page.touchscreen.tap(m.cx - REACH, m.cy + REACH);
      } else {
        await page.mouse.click(m.cx, m.cy);
      }
      await page.locator(BANNER).waitFor({ state: 'detached' });
      heights.push(`${screen.width}x${screen.height}: ${Math.round(m.height)}px${m.over ? ' of longer words, scrolled' : ''}`);
    } finally {
      errors.push(...pageErrors);
      await context.close();
    }
  }
  return `a file with six unread names opened on a desktop, a tablet both ways and a phone both ways: the banner took ${heights.join(', ')}, and its dismiss button was hit at the corner of a ${TOUCH}px square on every touch screen`;
}
