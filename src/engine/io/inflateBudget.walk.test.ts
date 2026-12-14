import { deflateRawSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { inflateBudget } from './inflateBudget';
import {
  deflatedPart,
  zip64EndRecordOf,
  zip64Field,
  zipArchive,
  zipEndRecordOf,
  zipHeadersOf,
  zipView,
  ZIP_FLAGS,
  type ZipPart,
  type ZipShape,
  zeroBytes,
} from './zipFixtures';

const KIB = 1024;
const MIB = 1024 * KIB;
const BUDGET = 64 * MIB;
const SHEET = 'xl/worksheets/sheet1.xml';
const damaged = { ok: false, reason: 'unreadable' };
const onSeveralDisks = { ok: false, reason: 'zip64-bomb' };

/** A change made to an archive after it was written, the way no writer would make it. */
type Damage = (archive: Uint8Array) => void;
const first = (archive: Uint8Array): { local: number; central: number } => zipHeadersOf(archive, 'a');
const set16 = (archive: Uint8Array, at: number, value: number): void => void zipView(archive).setUint16(at, value, true);
const set32 = (archive: Uint8Array, at: number, value: number): void => void zipView(archive).setUint32(at, value, true);

/** Rewrites the number of entries an end record states, in both of the fields that count them. */
function saidEntries(archive: Uint8Array, count: number): void {
  set16(archive, zipEndRecordOf(archive) + 8, count);
  set16(archive, zipEndRecordOf(archive) + 10, count);
}

describe('the walk over an archive that may not be what it says (G2-11)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each<[string, Damage]>([
    ['a wrong signature at the offset an entry states', (a) => set32(a, first(a).local, 0)],
    ['an offset that points outside the file', (a) => set32(a, first(a).central + 42, 0x7ffffff0)],
    [
      'a data start outside the file',
      (a) => {
        const { local, central } = first(a);
        set32(a, local + 18, 0x7ffffff0);
        set32(a, central + 20, 0x7ffffff0);
      },
    ],
    ['a local header that packs another way than the directory says', (a) => set16(a, first(a).local + 8, 8)],
    ['a local header that states other sizes than the directory', (a) => set32(a, first(a).local + 22, 7)],
    [
      'a local header behind a password the directory does not mention',
      (a) => set16(a, first(a).local + 6, ZIP_FLAGS.password),
    ],
    ['a directory entry without its signature', (a) => set32(a, first(a).central, 0)],
    [
      'a directory that is not where it says it is',
      (a) => {
        const at = zipEndRecordOf(a) + 16;
        set32(a, at, zipView(a).getUint32(at, true) + 1);
      },
    ],
    ['a directory that holds an entry more than it says', (a) => saidEntries(a, 1)],
    ['a directory that says an entry it does not hold', (a) => saidEntries(a, 9)],
  ])('refuses %s', async (_label, damage) => {
    const archive = zipArchive([{ name: 'a', data: zeroBytes(20) }, { name: 'b', data: zeroBytes(30) }]);
    damage(archive);
    await expect(inflateBudget(archive, BUDGET)).resolves.toMatchObject(damaged);
  });

  it('refuses an archive whose end record is cut off, and one that has none', async () => {
    const archive = zipArchive([{ name: 'a', data: zeroBytes(20) }]);
    const cut = archive.slice(0, archive.length - 10);
    await expect(inflateBudget(cut, BUDGET)).resolves.toMatchObject(damaged);
    await expect(inflateBudget(zeroBytes(64), BUDGET)).resolves.toMatchObject(damaged);
  });

  it('refuses a password-protected entry, and a way of packing nothing here opens', async () => {
    const password = zipArchive([{ ...deflatedPart(SHEET, KIB), flags: ZIP_FLAGS.password }]);
    await expect(inflateBudget(password, BUDGET)).resolves.toEqual({
      ok: false,
      reason: 'unsupported-method',
      part: SHEET,
      total: 0,
      detail: 'password',
    });
    const packed = zipArchive([{ name: SHEET, data: zeroBytes(KIB), methodNumber: 12 }]);
    await expect(inflateBudget(packed, BUDGET)).resolves.toEqual({
      ok: false,
      reason: 'unsupported-method',
      part: SHEET,
      total: 0,
    });
  });

  it('reads a ZIP64 archive for the count instead of waving it through', async () => {
    const parts: ZipPart[] = [deflatedPart('a', 50 * KIB), { name: 'b', data: zeroBytes(7) }];
    await expect(inflateBudget(zipArchive(parts, { zip64: true }), BUDGET)).resolves.toEqual({
      ok: true,
      total: 50 * KIB + 7,
      parts: 2,
      counted: true,
    });
    const bomb = zipArchive([deflatedPart('a', 4 * MIB, { unpacked: KIB })], { zip64: true });
    await expect(inflateBudget(bomb, BUDGET)).resolves.toMatchObject({ ok: false, reason: 'over', part: 'a' });
  });

  // The parser opens a buffer of the size a header states before the first byte is inflated. A 64-bit number
  // in an extra field is read whether or not a sentinel asked for it, and an entry written in a stream is asked
  // its local header. Each of these states a size the count never sees, so the entry is not waved through.
  it('refuses a wide size that no sentinel asked for, in either header', async () => {
    // One field for all three places a header could state the size alone; read after a dot it would
    // look like a private hostname to the zero-leak guard.
    const unasked = zip64Field(96 * MIB, 0);
    for (const extra of [{ local: unasked, central: unasked }, { local: unasked }, { central: unasked }]) {
      const archive = zipArchive([{ ...deflatedPart('a', KIB), extra }]);
      await expect(inflateBudget(archive, BUDGET)).resolves.toMatchObject({ ...damaged, part: 'a' });
    }
  });

  it('reads a wide size that repeats its headers as saying the same', async () => {
    const agreeing = zip64Field(KIB, KIB);
    const archive = zipArchive([{ name: 'a', data: zeroBytes(KIB), extra: { local: agreeing, central: agreeing } }]);
    await expect(inflateBudget(archive, BUDGET)).resolves.toMatchObject({ ok: true, total: KIB, parts: 1 });
  });

  it('refuses a stream-written entry whose local header states a size it does not have', async () => {
    const archive = zipArchive([
      { ...deflatedPart('a', KIB), flags: ZIP_FLAGS.described, local: { unpacked: 96 * MIB } },
    ]);
    await expect(inflateBudget(archive, BUDGET)).resolves.toMatchObject({ ...damaged, part: 'a' });
  });

  it('lets the local header of a stream-written entry say the sizes the directory states', async () => {
    const packed = deflateRawSync(zeroBytes(KIB)).length;
    const honest = { unpacked: KIB, packed };
    for (const local of [honest, { unpacked: KIB }, {}]) {
      const archive = zipArchive([{ ...deflatedPart('a', KIB), flags: ZIP_FLAGS.described, local }]);
      await expect(inflateBudget(archive, BUDGET)).resolves.toMatchObject({ ok: true, total: KIB, parts: 1 });
    }
  });

  // The parser keeps the 32-bit sentinel unless the 64-bit number that answers it is above zero, and opens
  // a buffer of four gigabytes for it — in the directory as in the local header of a streamed entry.
  it('refuses a sentinel that its wide number answers with nothing', async () => {
    const directory = zipArchive([deflatedPart('a', 0)], { zip64: true });
    await expect(inflateBudget(directory, BUDGET)).resolves.toMatchObject(damaged);

    const streamed = zipArchive([
      {
        ...deflatedPart('a', 0),
        flags: ZIP_FLAGS.described,
        local: { unpacked: 0xffffffff, packed: 0xffffffff },
        extra: { local: zip64Field(0, 2) },
      },
    ]);
    await expect(inflateBudget(streamed, BUDGET)).resolves.toMatchObject({ ...damaged, part: 'a' });
  });

  it('follows the end record the parser reads, where the ZIP64 record says the same', async () => {
    const archive = zipArchive([{ name: 'a', data: zeroBytes(20) }, { name: 'b', data: zeroBytes(30) }], { zip64: true });
    const view = zipView(archive);
    const record = zip64EndRecordOf(archive);
    const end = zipEndRecordOf(archive);
    view.setUint16(end + 8, 2, true);
    view.setUint16(end + 10, 2, true);
    view.setUint32(end + 12, Number(view.getBigUint64(record + 40, true)), true);
    view.setUint32(end + 16, Number(view.getBigUint64(record + 48, true)), true);
    await expect(inflateBudget(archive, BUDGET)).resolves.toEqual({ ok: true, total: 50, parts: 2, counted: true });
  });

  it('refuses a ZIP64 record that tells another directory than the end record the parser reads', async () => {
    const archive = zipArchive([{ name: 'a', data: zeroBytes(20) }], { zip64: true });
    const end = zipEndRecordOf(archive);
    zipView(archive).setUint16(end + 8, 1, true);
    zipView(archive).setUint16(end + 10, 1, true);
    set32(archive, end + 12, 46);
    set32(archive, end + 16, 0);
    await expect(inflateBudget(archive, BUDGET)).resolves.toMatchObject(damaged);
  });

  // The disk fields of the end record count only where it is the one record; a ZIP64 archive
  // states its disks in the record the locator points at. Each case is spelled the way its records are.
  it.each<[string, ZipShape, Damage]>([
    ['whose end record names another disk', {}, (a) => set16(a, zipEndRecordOf(a) + 4, 1)],
    ['that says it holds only part of its entries', {}, (a) => set16(a, zipEndRecordOf(a) + 8, 0)],
    ['with an entry that starts on another disk', {}, (a) => set16(a, first(a).central + 34, 1)],
    [
      // Where the record says the directory starts, there its first entry lies.
      'with an entry that starts on another disk',
      { zip64: true },
      (a) => set16(a, Number(zipView(a).getBigUint64(zip64EndRecordOf(a) + 48, true)) + 34, 1),
    ],
    ['whose ZIP64 record names another disk', { zip64: true }, (a) => set32(a, zip64EndRecordOf(a) + 16, 1)],
    [
      'whose ZIP64 record puts the directory on another disk',
      { zip64: true },
      (a) => set32(a, zip64EndRecordOf(a) + 20, 1),
    ],
    [
      'whose ZIP64 record says it holds only part of its entries',
      { zip64: true },
      (a) => void zipView(a).setBigUint64(zip64EndRecordOf(a) + 24, 0n, true),
    ],
    ['whose locator says it was cut into several', { zip64: true }, (a) => set32(a, zipEndRecordOf(a) - 4, 2)],
  ])('refuses an archive %s', async (_label, shape, damage) => {
    const archive = zipArchive([{ name: 'a', data: zeroBytes(20) }], shape);
    damage(archive);
    await expect(inflateBudget(archive, BUDGET)).resolves.toMatchObject(onSeveralDisks);
  });
});
