import { afterEach, describe, expect, it, vi } from 'vitest';
import { inflateBudget, MAX_PART_BYTES } from './inflateBudget';
import { buildXlsx } from './testFixtures';
import {
  deflatedPart,
  zipArchive,
  zipHeadersOf,
  zipPartsOf,
  zipView,
  ZIP_FLAGS,
  zeroBytes,
  type ZipPart,
} from './zipFixtures';

const KIB = 1024;
const MIB = 1024 * KIB;
const BUDGET = 64 * MIB;
const SHEET = 'xl/worksheets/sheet1.xml';

/** A decompressor that never runs out: every chunk the count asks for is answered with another 16 KiB. */
function endlessDecompressor(): { pulled: () => number } {
  let pulled = 0;
  vi.stubGlobal(
    'DecompressionStream',
    class {
      readable = new ReadableStream<Uint8Array>({
        pull: (controller) => {
          pulled += 1;
          controller.enqueue(new Uint8Array(16 * KIB));
        },
      });
      writable = new WritableStream<Uint8Array>();
    }
  );
  return { pulled: () => pulled };
}

/** A decompressor that fails the test the moment anything is inflated with it. */
function forbiddenDecompressor(): void {
  vi.stubGlobal(
    'DecompressionStream',
    class {
      constructor() {
        throw new Error('nothing may be inflated here');
      }
    }
  );
}

/** What was counted before the count was stopped: the stream was cut, and nothing of it kept. */
function stoppedAt(budget: Awaited<ReturnType<typeof inflateBudget>>): number {
  expect(budget.ok).toBe(false);
  return budget.ok ? 0 : budget.total;
}

describe('what an archive yields (G2-11)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('counts a stored archive as it lies, entry by entry', async () => {
    const archive = zipArchive([{ name: 'a', data: zeroBytes(3) }, { name: 'b', data: zeroBytes(5) }]);
    await expect(inflateBudget(archive, BUDGET)).resolves.toEqual({ ok: true, total: 8, parts: 2, counted: true });
  });

  it('counts what a deflated part really yields, not what it takes on disk', async () => {
    const archive = zipArchive([deflatedPart(SHEET, 200 * KIB)]);
    await expect(inflateBudget(archive, BUDGET)).resolves.toEqual({ ok: true, total: 200 * KIB, parts: 1, counted: true });
    expect(archive.length).toBeLessThan(200 * KIB);
  });

  it('counts an honest workbook to the byte, stored or deflated', async () => {
    const parts = zipPartsOf(buildXlsx([['only']]));
    const unpacked = parts.reduce((sum, part) => sum + part.data.length, 0);
    const stored = await inflateBudget(zipArchive(parts), BUDGET);
    const packed = await inflateBudget(zipArchive(parts.map((part) => ({ ...part, method: 'deflate' as const }))), BUDGET);
    expect(stored).toEqual({ ok: true, total: unpacked, parts: parts.length, counted: true });
    expect(packed).toEqual(stored);
  });

  it('refuses a part that is too wide by its own account before anything is inflated', async () => {
    forbiddenDecompressor();
    const archive = zipArchive([deflatedPart(SHEET, KIB, { unpacked: MAX_PART_BYTES + 1 })]);
    await expect(inflateBudget(archive, BUDGET)).resolves.toEqual({
      ok: false,
      reason: 'over',
      part: SHEET,
      total: 0,
      detail: 'part',
    });
  });

  it('refuses an archive that is said to open wider than the budget, part by part', async () => {
    forbiddenDecompressor();
    const wide = (name: string): ZipPart => deflatedPart(name, KIB, { unpacked: 24 * MIB });
    await expect(inflateBudget(zipArchive([wide('a'), wide('b'), wide('c')]), BUDGET)).resolves.toEqual({
      ok: false,
      reason: 'over',
      part: 'c',
      total: 48 * MIB,
      detail: 'total',
    });
  });

  it('stops a part that yields more than its entry declares, at the first chunk past it', async () => {
    // 64 MiB of a run whose entry says 1 KiB: the bomb is over at once, not at its end.
    const archive = zipArchive([deflatedPart(SHEET, 64 * MIB, { unpacked: KIB })]);
    const started = performance.now();
    const budget = await inflateBudget(archive, BUDGET);
    expect(budget).toMatchObject({ ok: false, reason: 'over', part: SHEET });
    expect(stoppedAt(budget)).toBeLessThan(KIB + 256 * KIB);
    // The bar the blueprint sets for a bomb: 60 ms to the refusal.
    expect(performance.now() - started).toBeLessThan(60);
  });

  it('stops the count the moment a part passes 32 MiB', async () => {
    const endless = endlessDecompressor();
    const budget = await inflateBudget(zipArchive([deflatedPart(SHEET, KIB, { unpacked: MAX_PART_BYTES })]), BUDGET);
    expect(budget).toMatchObject({ ok: false, reason: 'over', part: SHEET });
    // The chunk that passes the limit ends the count, out of a run that has no end.
    const chunks = MAX_PART_BYTES / (16 * KIB);
    expect(endless.pulled()).toBeGreaterThan(chunks);
    expect(endless.pulled()).toBeLessThanOrEqual(chunks + 2);
  });

  it('stops the count the moment the archive passes 64 MiB in total', async () => {
    const archive = zipArchive([
      deflatedPart('a', MAX_PART_BYTES),
      deflatedPart('b', MAX_PART_BYTES + 4 * MIB, { unpacked: MAX_PART_BYTES }),
    ]);
    const budget = await inflateBudget(archive, BUDGET);
    expect(budget).toMatchObject({ ok: false, reason: 'over', part: 'b' });
    expect(stoppedAt(budget)).toBeLessThan(BUDGET + MIB);
  });

  it('bounds an entry with a data descriptor by the length the directory states, and counts it', async () => {
    const described = (claims?: ZipPart['claims']): Uint8Array =>
      zipArchive([{ ...deflatedPart(SHEET, 300 * KIB, claims), flags: ZIP_FLAGS.described }]);
    await expect(inflateBudget(described(), BUDGET)).resolves.toMatchObject({
      ok: true,
      total: 300 * KIB,
      parts: 1,
      counted: true,
    });
    await expect(inflateBudget(described({ unpacked: KIB }), BUDGET)).resolves.toMatchObject({
      ok: false,
      reason: 'over',
      part: SHEET,
    });
  });

  it('refuses a stream that ends before the place its entry shows, and one that needs more', async () => {
    const short = zipArchive([deflatedPart(SHEET, KIB, { unpacked: 2 * KIB })]);
    const broken = { ok: false, reason: 'unreadable', part: SHEET };
    await expect(inflateBudget(short, BUDGET)).resolves.toMatchObject(broken);
    const long = zipArchive([deflatedPart(SHEET, 300 * KIB)]);
    const { local, central } = zipHeadersOf(long, SHEET);
    // Both headers are made to agree on a length the run does not have.
    zipView(long).setUint32(local + 18, 10, true);
    zipView(long).setUint32(central + 20, 10, true);
    await expect(inflateBudget(long, BUDGET)).resolves.toMatchObject(broken);
  });

  it('guards by the declared sizes alone where no platform decompressor exists, and says so', async () => {
    vi.stubGlobal('DecompressionStream', undefined);
    await expect(inflateBudget(zipArchive([deflatedPart(SHEET, 100 * KIB)]), BUDGET)).resolves.toEqual({
      ok: true,
      total: 100 * KIB,
      parts: 1,
      counted: false,
    });
    // What a bomb hides is beyond a look at the directory; a part too wide by its own account is not.
    const said = zipArchive([deflatedPart(SHEET, KIB, { unpacked: MAX_PART_BYTES + 1 })]);
    await expect(inflateBudget(said, BUDGET)).resolves.toMatchObject({ ok: false, reason: 'over', detail: 'part' });
  });
});
