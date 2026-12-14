import { describe, expect, it } from 'vitest';
import { buildXlsx, zipWith } from './testFixtures';
import { uncompressedZipSize } from './zipExpandedSize';

describe('uncompressedZipSize', () => {
  it('sums the uncompressed sizes of all parts', () => {
    const zip = zipWith([
      ['a.txt', 'x'.repeat(1000)],
      ['b.txt', 'y'.repeat(500)],
    ]);
    expect(uncompressedZipSize(zip)).toBe(1500);
  });

  it('returns null for anything that is not a plain ZIP32 directory', () => {
    expect(uncompressedZipSize(new Uint8Array(4))).toBeNull();
    expect(uncompressedZipSize(buildXlsx([['only']]).slice(0, 100))).toBeNull();
  });
});
