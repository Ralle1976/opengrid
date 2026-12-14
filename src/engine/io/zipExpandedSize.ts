// ZIP stores the uncompressed size of every part in its central directory.
const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const CENTRAL_DIRECTORY_HEADER = 0x02014b50;
const END_RECORD_LENGTH = 22;
const MAX_COMMENT_LENGTH = 0xffff;

/** Sums the uncompressed sizes of all parts, or returns null when the directory is not plain ZIP32. */
export function uncompressedZipSize(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const commentStart = Math.max(0, bytes.length - END_RECORD_LENGTH - MAX_COMMENT_LENGTH);
  let end = -1;
  for (let offset = bytes.length - END_RECORD_LENGTH; offset >= commentStart; offset--) {
    if (view.getUint32(offset, true) === END_OF_CENTRAL_DIRECTORY) {
      end = offset;
      break;
    }
  }
  if (end < 0) return null;

  const diskEntries = view.getUint16(end + 8, true);
  const entryCount = view.getUint16(end + 10, true);
  const directorySize = view.getUint32(end + 12, true);
  const directoryStart = view.getUint32(end + 16, true);
  if (diskEntries !== entryCount || entryCount === 0xffff || directorySize === 0xffff || directoryStart === 0xffffffff) {
    return null;
  }
  if (directoryStart + directorySize !== end) return null;

  let total = 0;
  let offset = directoryStart;
  for (let entry = 0; entry < entryCount; entry++) {
    if (offset + 46 > end || view.getUint32(offset, true) !== CENTRAL_DIRECTORY_HEADER) return null;
    total += view.getUint32(offset + 24, true);
    offset += 46 + view.getUint16(offset + 28, true) + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
  }
  return offset === end ? total : null;
}
