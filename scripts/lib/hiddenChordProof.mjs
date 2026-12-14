/**
 * scripts/lib/hiddenChordProof.mjs — the chords of the hiding in the visual proof: the rows a
 * chord takes out of view, and the sentence a chord says when the selection touches nothing.
 */
import { check } from './harness.mjs';
import { cell } from './grid.mjs';

const NOTICE = '.og-notice';

/**
 * The proof of the chords. `shoot` takes the pictures; `prefix` and `stage` name them. The
 * sheet it works on is the clean sample the caller loads before it.
 */
export async function hiddenChordProof(page, shoot, prefix, stage) {
  // Three rows of the ledger leave the view with one chord; the row above them carries the marker.
  await cell(page, 3, 0).click();
  await cell(page, 5, 0).click({ modifiers: ['Shift'] });
  await page.keyboard.press('Control+Alt+h');
  const gone = await page.locator('[role="grid"] tbody tr[aria-rowindex="4"]').count();
  check(gone === 0, `${stage}: the chord left row 4 in the view`);
  await shoot(page, `${prefix}hidden-chord-rows`);

  // The chord with Shift brings them back; the marker beside the run is gone with them.
  await page.keyboard.press('Control+Alt+Shift+h');
  const back = await page.locator('[role="grid"] tbody tr[aria-rowindex="4"]').count();
  check(back === 1, `${stage}: the chord with Shift did not bring row 4 back`);

  // Nothing is hidden, so the chord says so and leaves the sheet as it was.
  await cell(page, 2, 0).click();
  await page.keyboard.press('Control+Alt+Shift+h');
  await page.locator(NOTICE).waitFor({ state: 'visible' });
  const said = await page.locator(`${NOTICE} .og-notice-text`).innerText();
  check(
    said === 'No row hidden by hand touches the selection.',
    `${stage}: the chord with nothing to do said "${said}"`
  );
  await shoot(page, `${prefix}hidden-chord-notice`, NOTICE);
  await page.keyboard.press('Escape');
}
