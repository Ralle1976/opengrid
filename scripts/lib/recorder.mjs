/**
 * scripts/lib/recorder.mjs — records a walkthrough of the app as a silent screencast.
 *
 * Chromium's screencast hands a frame whenever the page repaints, with the moment of the frame,
 * so a still page costs no frame and a moving one is as smooth as the page draws. The picture
 * is 1280x720: the app in 652 of them, and the caption in a band of 68 below it, so no caption
 * covers what it talks about. The band and a drawn pointer are an overlay of the page that is
 * being recorded, and so are part of every frame.
 *
 * A scenario in scripts/walkthroughs drives the app the way a user does and calls `mark` when
 * something happens that a caption should name. The marks become the steps of the manifest.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const WIDTH = 1280;
export const HEIGHT = 720;
const BAND = 68;
// How long the last picture stays after the scenario is through.
const END_HOLD = 1.6;

const OVERLAY = `
#root { height: ${HEIGHT - BAND}px !important; }
.og-rec-band {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  height: ${BAND}px;
  z-index: 2147483000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px 48px;
  background: #1c1c20;
  border-top: 1px solid #3b3b42;
}
.og-rec-caption {
  max-width: 72ch;
  margin: 0;
  color: #f4f3ef;
  font: 500 17px/1.35 var(--og-font-ui, system-ui, sans-serif);
  text-align: center;
}
.og-rec-pointer {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 2147483001;
  width: 22px;
  height: 26px;
  margin: -3px 0 0 -3px;
  pointer-events: none;
  transform: translate(var(--x, -40px), var(--y, -40px)) scale(var(--scale, 1));
  transform-origin: 3px 3px;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.45));
}
`;

const INJECT = `(() => {
  const band = document.createElement('div');
  band.className = 'og-rec-band';
  const caption = document.createElement('p');
  caption.className = 'og-rec-caption';
  band.appendChild(caption);
  const pointer = document.createElement('div');
  pointer.className = 'og-rec-pointer';
  pointer.innerHTML =
    '<svg viewBox="0 0 22 26" width="22" height="26" aria-hidden="true"><path d="M3 2v18.2l5-4.9 3.6 8 3.1-1.4-3.6-7.9h7.4z" fill="#fff" stroke="#18181b" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  document.body.append(band, pointer);
  const at = { x: -40, y: -40 };
  const place = () => {
    pointer.style.setProperty('--x', at.x + 'px');
    pointer.style.setProperty('--y', at.y + 'px');
  };
  place();
  window.__ogRec = {
    caption(text) {
      caption.textContent = text ?? '';
    },
    // The pointer glides to a point the way a hand moves a mouse: fast, then easing in.
    move(x, y, ms) {
      return new Promise((resolve) => {
        const from = { ...at };
        const start = performance.now();
        const tick = (now) => {
          const k = Math.min(1, (now - start) / ms);
          const ease = 1 - Math.pow(1 - k, 3);
          at.x = from.x + (x - from.x) * ease;
          at.y = from.y + (y - from.y) * ease;
          place();
          if (k < 1) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
    },
    // A press shows as a pointer that shrinks for a moment and comes back.
    async press() {
      pointer.style.setProperty('--scale', '0.72');
      await new Promise((resolve) => setTimeout(resolve, 140));
      pointer.style.setProperty('--scale', '1');
    },
  };
})();`;

/** The centre of what a locator shows, where a user aims. */
export async function centreOf(locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Nothing to point at: the element shows no box');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Starts the screencast. `page` shows the app already. The clock of the recording starts
 * with its first frame.
 */
export async function startRecording(page) {
  await page.setViewportSize({ width: WIDTH, height: HEIGHT });
  await page.addStyleTag({ content: OVERLAY });
  await page.evaluate(INJECT);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'og-walkthrough-'));
  const frames = [];
  const steps = [];
  let first = null;
  let count = 0;
  let ended = null;
  const cdp = await page.context().newCDPSession(page);
  cdp.on('Page.screencastFrame', (event) => {
    cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }).catch(() => {});
    if (first === null) first = event.metadata.timestamp;
    const file = path.join(dir, `${String(count++).padStart(6, '0')}.jpg`);
    fs.writeFileSync(file, Buffer.from(event.data, 'base64'));
    frames.push({ file, at: event.metadata.timestamp - first });
  });
  await cdp.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 94,
    maxWidth: WIDTH,
    maxHeight: HEIGHT,
    everyNthFrame: 1,
  });

  // A moment of the wall clock as a moment of the recording.
  const now = () => (first === null ? 0 : Date.now() / 1000 - first);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const recorder = {
    /** The moment of the recording, in seconds from its first frame. */
    clock: now,
    /** Names what is going on, in the caption and in the steps of the manifest. */
    async mark(de, en = de) {
      const at = now();
      await page.evaluate((text) => window.__ogRec.caption(text), de);
      steps.push({ at, en, de });
    },
    /** Leaves the picture as it is for a while, so a caption can be read. */
    wait,
    /** Moves the pointer to a point without pressing. */
    move: (point, ms = 450) => page.evaluate(([x, y, glide]) => window.__ogRec.move(x, y, glide), [point.x, point.y, ms]),
    /** Hovers over an element, the way a user looks for it before a click. */
    async hover(locator, { glide = 450, settle = 250 } = {}) {
      await recorder.move(await centreOf(locator), glide);
      await wait(settle);
    },
    /** Moves to an element, presses, and lets the app draw what the press did. */
    async click(locator, { glide = 450, settle = 250, after = 350 } = {}) {
      await recorder.hover(locator, { glide, settle });
      await page.evaluate(() => window.__ogRec.press());
      await locator.click();
      await wait(after);
    },
    /** Presses where the pointer is: a click into a cell or onto the sheet. */
    async pressAt(point, { glide = 450, after = 350 } = {}) {
      await recorder.move(point, glide);
      await wait(150);
      await page.evaluate(() => window.__ogRec.press());
      await page.mouse.click(point.x, point.y);
      await wait(after);
    },
    centreOf,
    /**
     * Ends the recording: how long the last picture stays is fixed. What comes back are the
     * frames — JPEG files in a directory of the temporary folder — with the moment of each in
     * seconds from the first, the duration, and the steps.
     */
    async stop() {
      await wait(END_HOLD);
      ended = now();
      await cdp.send('Page.stopScreencast');
      await cdp.detach().catch(() => {});
      frames.sort((a, b) => a.at - b.at);
      return { dir, frames, duration: ended, steps };
    },
  };
  return recorder;
}
