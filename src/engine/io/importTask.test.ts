import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseWorkbookFileAsync } from './index';
import { errorFromImportTaskResult, runImportTask, type ImportTaskResult } from './importTask';
import { buildXlsx, textBytes, toBuffer, workbookBytes, xlsxWithNames } from './testFixtures';
import {
  deflatedPart,
  zip64Field,
  zipArchive,
  zipEndRecordOf,
  zipPartsOf,
  zipView,
  ZIP_FLAGS,
  type ZipPart,
} from './zipFixtures';

describe('the import task the worker carries', () => {
  it('brings the sheets of a text table back with the id it was given', async () => {
    const result = await runImportTask({ id: 7, filename: 'notes.csv', buffer: toBuffer(textBytes('a,b\n1,2\n')) });
    expect(result).toMatchObject({ id: 7, ok: true });
    expect((result as Extract<ImportTaskResult, { ok: true }>).sheets[0]).toMatchObject({
      name: 'notes',
      data: [
        ['a', 'b'],
        [1, 2],
      ],
    });
  });

  it('brings a real workbook home the same way', async () => {
    const result = await runImportTask({ id: 0, filename: 'book.xlsx', buffer: toBuffer(buildXlsx([['only']])) });
    expect(result).toMatchObject({ id: 0, ok: true });
  });

  // The names are not the worker's to judge: it hands them over as it read them, and the
  // main thread asks the extensions for the ones that could not be taken.
  it('brings the names of a workbook beside its sheets', async () => {
    const result = await runImportTask({
      id: 3,
      filename: 'names.xlsx',
      buffer: toBuffer(xlsxWithNames([['Sheet1', [['a', 'b']]]], [{ name: 'Rate', ref: 'Sheet1!$B$1' }])),
    });
    expect(result).toMatchObject({
      id: 3,
      ok: true,
      sheets: [{ name: 'Sheet1' }],
      definedNames: [{ name: 'Rate', expression: '=Sheet1!$B$1' }],
    });
  });

  it('refuses a damaged file with the refusal the main thread would have given', async () => {
    const result = await runImportTask({
      id: 1,
      filename: 'broken.xlsx',
      buffer: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]).buffer,
    });
    expect(result).toMatchObject({
      id: 1,
      ok: false,
      code: 'structure',
    });
    expect((result as Extract<ImportTaskResult, { ok: false }>).message).toContain(
      '"broken.xlsx" is not a readable spreadsheet'
    );
  });

  it('dresses a worker refusal back into the error the caller knows', async () => {
    const refusal = await runImportTask({
      id: 2,
      filename: 'broken.ods',
      buffer: new Uint8Array([9, 8, 7, 6, 5, 4, 3, 2]).buffer,
    });
    const error = errorFromImportTaskResult(refusal as Extract<ImportTaskResult, { ok: false }>);
    expect(error).toMatchObject({ name: 'ImportError', code: 'structure' });
    expect(error.message).toContain('broken.ods');
  });
});

describe('the import task counts an archive before it opens it', () => {
  afterEach(() => vi.unstubAllGlobals());

  const KIB = 1024;
  const MIB = 1024 * KIB;
  const workbook = (): ZipPart[] => zipPartsOf(buildXlsx([['only']]));
  const task = (bytes: Uint8Array, filename: string): Promise<ImportTaskResult> =>
    runImportTask({ id: 5, filename, buffer: toBuffer(bytes) });
  const refusal = (result: ImportTaskResult): string => (result.ok ? '' : result.message);
  // A workbook beside a part that says 1 KiB and yields 64 MiB. Packing it takes half a second, so it is made once.
  let bomb: Uint8Array;
  beforeAll(() => {
    bomb = zipArchive([...workbook(), deflatedPart('xl/media/image1.bin', 64 * MIB, { unpacked: KIB })]);
  });

  it('refuses a bomb that hides beside the workbook, and names the limits', async () => {
    const result = await task(bomb, 'bomb.xlsx');
    expect(result).toMatchObject({ id: 5, ok: false, code: 'limit' });
    expect(refusal(result)).toContain(
      '"bomb.xlsx" yields more than the part "xl/media/image1.bin" says of itself. The grid opens at most 64 MiB in total and 32 MiB in one part of an archive.'
    );
    // The main thread, where no worker exists, refuses it the same way.
    await expect(parseWorkbookFileAsync(toBuffer(bomb), 'bomb.xlsx')).rejects.toMatchObject({
      name: 'ImportError',
      code: 'limit',
    });
  });

  it('names a password-protected part, a packed way it cannot read and an archive of several disks', async () => {
    const secret = await task(zipArchive([{ ...workbook()[0], flags: ZIP_FLAGS.password }]), 'secret.xlsx');
    expect(secret).toMatchObject({ id: 5, ok: false, code: 'structure' });
    expect(refusal(secret)).toContain('"secret.xlsx" holds the part');
    expect(refusal(secret)).toMatch(/password-protected/);
    expect(refusal(secret)).toContain('remove the password before importing it');
    expect(refusal(secret)).toContain('The open workbook was not changed.');
    expect(refusal(secret)).not.toContain('64 MiB');

    const alien = zipArchive([{ ...workbook()[0], methodNumber: 12 }]);
    expect(await task(alien, 'alien.xlsx')).toMatchObject({ ok: false, code: 'structure' });
    expect(refusal(await task(alien, 'alien.xlsx'))).toMatch(/packed in a way the grid cannot read/);

    const disks = zipArchive(workbook());
    zipView(disks).setUint16(zipEndRecordOf(disks) + 4, 1, true);
    expect(await task(disks, 'disks.xlsx')).toMatchObject({ ok: false, code: 'structure' });
    expect(refusal(await task(disks, 'disks.xlsx'))).toContain('spread over several disks');
  });

  it('opens an honest workbook packed the way Excel packs it', async () => {
    const packed = workbook().map((part) => ({ ...part, method: 'deflate' as const }));
    const result = await task(zipArchive(packed), 'packed.xlsx');
    expect(result).toMatchObject({ ok: true, sheets: [{ name: 'Data', data: [['only']] }] });
  });

  // A header may state a size the directory never counted; the parser would open a buffer of that size
  // before the first byte is read. The count refuses the archive as damaged, the way it refuses a wrong signature.
  it('refuses an archive whose headers state a size the directory did not count', async () => {
    // One field for all three places a header could state the size alone; read after a dot it would
    // look like a private hostname to the zero-leak guard.
    const unasked = zip64Field(96 * MIB, 0);
    const damagedArchive = /is a damaged archive: the part "[^"]+" does not match what the archive says of it/;
    for (const extra of [{ local: unasked, central: unasked }, { local: unasked }, { central: unasked }]) {
      const result = await task(zipArchive(workbook().map((part) => ({ ...part, extra }))), 'wide.xlsx');
      expect(result).toMatchObject({ ok: false, code: 'structure' });
      expect(refusal(result)).toMatch(damagedArchive);
    }

    const [first, ...rest] = workbook().map((part) => ({ ...part, method: 'deflate' as const }));
    const streamed = [{ ...first, flags: ZIP_FLAGS.described, local: { unpacked: 96 * MIB } }, ...rest];
    const result = await task(zipArchive(streamed), 'streamed.xlsx');
    expect(result).toMatchObject({ ok: false, code: 'structure' });
    expect(refusal(result)).toMatch(damagedArchive);
  });

  it('opens a workbook whose entries were written in a stream, their sizes behind their data', async () => {
    const packed = workbook().map((part) => ({ ...part, method: 'deflate' as const, flags: ZIP_FLAGS.described }));
    const result = await task(zipArchive(packed), 'streamed.xlsx');
    expect(result).toMatchObject({ ok: true, sheets: [{ name: 'Data', data: [['only']] }] });
  });

  it('is asked of an archive alone', async () => {
    const csv = await runImportTask({ id: 1, filename: 'notes.csv', buffer: toBuffer(textBytes('a,b\n')) });
    const xls = await runImportTask({
      id: 2,
      filename: 'legacy.xls',
      buffer: toBuffer(workbookBytes('xls', [['Data', [['legacy']]]])),
    });
    expect(csv).toMatchObject({ id: 1, ok: true });
    expect(xls).toMatchObject({ id: 2, ok: true });
  });

  it('says when the protection was reduced to the declared sizes', async () => {
    vi.stubGlobal('DecompressionStream', undefined);
    expect(await task(zipArchive(workbook()), 'plain.xlsx')).toMatchObject({ ok: true, reducedProtection: true });
  });
});

describe('the import on the main thread side', () => {
  // This runner has no worker to raise, so the call goes through the fallback in place —
  // the same door the browser uses, and the same result either way.
  it('reads a file without a worker just as the worker would have', async () => {
    const workbook = await parseWorkbookFileAsync(toBuffer(textBytes('a,b\n')), 'fallback.csv');
    expect(workbook.sheets[0]).toMatchObject({ name: 'fallback', data: [['a', 'b']] });
  });

  it('refuses a damaged file without a worker with the sentence the banner shows', async () => {
    await expect(
      parseWorkbookFileAsync(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]).buffer, 'broken.csv')
    ).rejects.toMatchObject({ name: 'ImportError', code: 'structure' });
  });
});
