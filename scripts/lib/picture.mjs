/**
 * scripts/lib/picture.mjs — what a saved picture holds. A PNG can be of the right size and
 * still be blank, or lose its colours on the way from the screen into the file, so its pixels
 * are read and set against what the same picture shows on the screen.
 */
import { check } from './harness.mjs';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// Every picture is read at this width, so the shares of two of them mean the same thing.
const READ_WIDTH = 160;
// A pixel clearly darker than paper counts as paint; the faint grid of a chart does not.
const DARK = 200;

/** The width and height the header of a PNG states; refuses what is no PNG. */
export function pngSize(bytes) {
  check(
    bytes.subarray(0, 8).equals(PNG_MAGIC),
    `The saved picture is no PNG: its first bytes are ${bytes.subarray(0, 8).toString('hex')}`
  );
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/**
 * How much of a picture is painted and in how many tones, read in the browser: { painted, tones },
 * the share of its pixels darker than paper, and the count of the colours they come in.
 */
export const inkOf = (page, bytes) =>
  page.evaluate(
    async ({ base64, width, dark }) => {
      // The bytes go straight into the bitmap. A fetch of a data URL would have to pass the
      // connect-src of the page's Content-Security-Policy, which is 'self' and nothing else.
      const binary = atob(base64);
      const png = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) png[i] = binary.charCodeAt(i);
      const bitmap = await createImageBitmap(new Blob([png], { type: 'image/png' }));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = Math.round((bitmap.height * width) / bitmap.width);
      const context = canvas.getContext('2d');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      let painted = 0;
      const tones = new Set();
      for (let at = 0; at < data.length; at += 4) {
        if (Math.min(data[at], data[at + 1], data[at + 2]) < dark) {
          painted += 1;
          tones.add(((data[at] >> 5) << 6) | ((data[at + 1] >> 5) << 3) | (data[at + 2] >> 5));
        }
      }
      return { painted: painted / (canvas.width * canvas.height), tones: tones.size };
    },
    { base64: bytes.toString('base64'), width: READ_WIDTH, dark: DARK }
  );
