// What an archive holds is what comes out of it, not what its directory says. The directory
// sets the way — the same end record and the same entries the parser reads — and a count of
// every byte the inflater gives sets the verdict.

export type InflateBudget =
  | {
      ok: true;
      /** What the archive yields: counted, or declared where nothing can count. */
      total: number;
      parts: number;
      /** False where no platform decompressor is at hand: the declared sizes alone were checked. */
      counted: boolean;
    }
  | {
      ok: false;
      reason: 'over' | 'zip64-bomb' | 'unsupported-method' | 'unreadable';
      /** The entry the walk stopped at; empty where the archive as a whole is at fault. */
      part: string;
      /** What was declared or counted before the walk stopped. */
      total: number;
      /** Which limit an `over` passed, and whether an unsupported method is a password. */
      detail?: 'part' | 'total' | 'password';
    };

/** The refusal half of an `InflateBudget`. */
export type RefusedBudget = Extract<InflateBudget, { ok: false }>;

/** No single part of an archive opens wider: a text part becomes a string of twice its bytes. */
export const MAX_PART_BYTES = 32 * 1024 * 1024;

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_RECORD = 0x06054b50;
const ZIP64_END_RECORD = 0x06064b50;
const ZIP64_LOCATOR = 0x07064b50;
const ZIP64_EXTRA_FIELD = 0x0001;
// A password, a masked header and a strong key: the bits the parser refuses an entry on.
const ENCRYPTED = 0x2041;
// Says the sizes follow the data, so the local header holds nothing yet and the directory states them.
const DESCRIPTOR = 0x0008;
const STORED = 0;
const DEFLATE = 8;
const LOCAL_LENGTH = 30;
const CENTRAL_LENGTH = 46;
const END_LENGTH = 22;
const ZIP64_END_LENGTH = 56;
const ZIP64_LOCATOR_LENGTH = 20;
const SENTINEL16 = 0xffff;
const SENTINEL32 = 0xffffffff;

interface Entry {
  name: string;
  flags: number;
  method: number;
  packed: number;
  unpacked: number;
  offset: number;
  /** The 64-bit sizes the directory's extra field states, read the way the parser reads them. */
  wide: { unpacked: number; packed: number };
}

/** Unwinds a walk that saw something wrong to its one exit. */
class Refusal extends Error {
  constructor(readonly refused: RefusedBudget) {
    super(refused.reason);
  }
}

function refuse(
  reason: RefusedBudget['reason'],
  part = '',
  total = 0,
  detail?: RefusedBudget['detail']
): Refusal {
  return new Refusal({ ok: false, reason, part, total, ...(detail && { detail }) });
}

/** A 64-bit number as far as a number holds it exactly; beyond that it is past every limit here. */
function wide(view: DataView, at: number): number {
  const value = view.getBigUint64(at, true);
  return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : Number.MAX_SAFE_INTEGER;
}

/** A 32-bit number, or the 64-bit one its sentinel points at; a promised number that is missing is damage. */
function sized(value: number, wide64: number | undefined): number {
  if (value !== SENTINEL32) return value;
  if (wide64 === undefined) throw refuse('unreadable');
  return wide64;
}

/**
 * A 64-bit number small end first, as far as a number holds it. A byte past `end` reads as zero, which is
 * what the parser reads when a field is shorter than the number it states.
 */
function stated(view: DataView, at: number, end: number): number {
  let value = 0;
  for (let byte = 7; byte >= 0; byte--) value = value * 0x100 + (at + byte < end ? view.getUint8(at + byte) : 0);
  return Math.min(value, Number.MAX_SAFE_INTEGER);
}

/**
 * The 64-bit sizes an extra field states, read the way the parser reads them: the first sixteen bytes of
 * the last field of that kind, whether or not a sentinel asked for them. Zero where there is none.
 */
function zip64Sizes(view: DataView, start: number, end: number): { unpacked: number; packed: number } {
  const sizes = { unpacked: 0, packed: 0 };
  for (let at = start; at + 4 <= end; ) {
    const id = view.getUint16(at, true);
    const size = view.getUint16(at + 2, true);
    if (id === ZIP64_EXTRA_FIELD) {
      sizes.unpacked = stated(view, at + 4, end);
      sizes.packed = stated(view, at + 12, end);
    }
    at += 4 + size;
  }
  return sizes;
}

/**
 * The 64-bit numbers an entry's extra field states for the fields that carry the sentinel,
 * in the order of those fields; undefined where a promised number is not there.
 */
function zip64Fields(view: DataView, start: number, end: number, sentinels: boolean[]): (number | undefined)[] {
  const wanted = sentinels.filter(Boolean).length;
  const missing = () => Array.from({ length: wanted }, () => undefined);
  for (let at = start; at + 4 <= end; ) {
    const id = view.getUint16(at, true);
    const size = view.getUint16(at + 2, true);
    if (id === ZIP64_EXTRA_FIELD) {
      const limit = Math.min(end, at + 4 + size);
      return Array.from({ length: wanted }, (_, field) =>
        at + 12 + field * 8 <= limit ? wide(view, at + 4 + field * 8) : undefined
      );
    }
    at += 4 + size;
  }
  return missing();
}

/** Where the end record starts: the last one in the file, which is the one the parser reads. */
function endRecord(view: DataView, length: number): number {
  for (let at = length - 4; at >= 0; at--) {
    if (view.getUint32(at, true) === END_RECORD) return at;
  }
  return -1;
}

/** The entries the parser will read, with every number checked that can be checked without inflating. */
function readDirectory(view: DataView, bytes: Uint8Array, budget: number): { entries: Entry[]; dataEnd: number } {
  const end = endRecord(view, bytes.length);
  if (end < 0 || end + END_LENGTH > bytes.length) throw refuse('unreadable');

  const onThisDisk = view.getUint16(end + 8, true);
  let count = view.getUint16(end + 10, true);
  let size = view.getUint32(end + 12, true);
  let start = view.getUint32(end + 16, true);
  let directoryEnd = end;
  const readable = count !== SENTINEL16 && size !== SENTINEL32 && start !== SENTINEL32;
  // The disks an archive is spread over; the ZIP32 fields of the end record count only where it is the one record.
  let disks: number;

  // An archive too big for the end record's numbers states them in a record of its own, which a locator points at.
  const locator = end - ZIP64_LOCATOR_LENGTH;
  if (locator >= 0 && view.getUint32(locator, true) === ZIP64_LOCATOR) {
    const record = wide(view, locator + 8);
    if (record + ZIP64_END_LENGTH > locator || view.getUint32(record, true) !== ZIP64_END_RECORD) {
      throw refuse('unreadable');
    }
    disks = view.getUint32(record + 16, true) + view.getUint32(record + 20, true) + view.getUint32(locator + 4, true);
    // The locator says how many disks the archive was cut into; one is the only number that can be read here.
    if (view.getUint32(locator + 16, true) !== 1) disks = 1;
    const stated = wide(view, record + 24);
    const size64 = wide(view, record + 40);
    const start64 = wide(view, record + 48);
    // Where the end record could be read it is the one the parser reads, so a second record may only agree.
    if (readable && (stated !== count || size64 !== size || start64 !== start)) throw refuse('unreadable');
    if (stated !== wide(view, record + 32)) disks = 1;
    count = stated;
    size = size64;
    start = start64;
    directoryEnd = record;
  } else if (!readable) {
    // The sentinel promises a record that is not here.
    throw refuse('unreadable');
  } else {
    disks = view.getUint16(end + 4, true) + view.getUint16(end + 6, true) + (onThisDisk !== count ? 1 : 0);
  }
  // An archive spread over several disks cannot be read whole, and a disk field is a way to hide part of a count.
  if (disks !== 0) throw refuse('zip64-bomb');
  if (start + size !== directoryEnd) throw refuse('unreadable');

  const entries: Entry[] = [];
  let declared = 0;
  let at = start;
  while (at < directoryEnd) {
    if (at + CENTRAL_LENGTH > directoryEnd || view.getUint32(at, true) !== CENTRAL_HEADER) throw refuse('unreadable');
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const packed32 = view.getUint32(at + 20, true);
    const unpacked32 = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const disk16 = view.getUint16(at + 34, true);
    const offset32 = view.getUint32(at + 42, true);
    const nameAt = at + CENTRAL_LENGTH;
    const extraAt = nameAt + nameLength;
    const next = extraAt + extraLength + view.getUint16(at + 32, true);
    if (next > directoryEnd) throw refuse('unreadable');
    const name = new TextDecoder().decode(bytes.subarray(nameAt, nameAt + nameLength));
    const [unpacked64, packed64, offset64, disk64] = zip64Fields(view, extraAt, extraAt + extraLength, [
      unpacked32 === SENTINEL32,
      packed32 === SENTINEL32,
      offset32 === SENTINEL32,
      disk16 === SENTINEL16,
    ]);
    const unpacked = sized(unpacked32, unpacked64);
    const packed = sized(packed32, packed64);
    const offset = sized(offset32, offset64);
    const disk = disk16 === SENTINEL16 ? disk64 : disk16;
    const wide = zip64Sizes(view, extraAt, extraAt + extraLength);
    // The parser takes a 64-bit size its extra field states whether or not a sentinel asked for it, and keeps
    // the 32-bit number otherwise — a sentinel included, where the wide number says zero. So it may only read
    // the size that was counted here, whichever of the two it reads.
    if ((wide.unpacked || unpacked32) !== unpacked || (wide.packed || packed32) !== packed) {
      throw refuse('unreadable', name, declared);
    }
    // A promised number that is missing is damage; one that is there names another disk.
    if (disk === undefined) throw refuse('unreadable');
    if (disk !== 0) throw refuse('zip64-bomb', name, declared);
    // None of these can be counted, so none of them is waved through as if the budget had looked at it.
    if (flags & ENCRYPTED) throw refuse('unsupported-method', name, declared, 'password');
    if (method !== STORED && method !== DEFLATE) throw refuse('unsupported-method', name, declared);
    if (method === STORED && packed !== unpacked) throw refuse('unreadable', name, declared);
    // The cheap first filter: nothing is inflated for a part that is too wide by its own account.
    if (unpacked > MAX_PART_BYTES) throw refuse('over', name, declared, 'part');
    if (declared + unpacked > budget) throw refuse('over', name, declared, 'total');
    entries.push({ name, flags, method, packed, unpacked, offset, wide });
    declared += unpacked;
    at = next;
  }
  // Entries the parser does not read are entries the directory claims are not there.
  if (at !== directoryEnd || entries.length !== count) throw refuse('unreadable');
  return { entries, dataEnd: start };
}

/** Where an entry's data lies: read from the header its offset points at, which may not tell another story. */
function dataRange(view: DataView, entry: Entry, dataEnd: number): { start: number; end: number } {
  const at = entry.offset;
  if (at + LOCAL_LENGTH > dataEnd || view.getUint32(at, true) !== LOCAL_HEADER) throw refuse('unreadable', entry.name);
  const flags = view.getUint16(at + 6, true);
  const method = view.getUint16(at + 8, true);
  const packed32 = view.getUint32(at + 18, true);
  const unpacked32 = view.getUint32(at + 22, true);
  const extraAt = at + LOCAL_LENGTH + view.getUint16(at + 26, true);
  const extraLength = view.getUint16(at + 28, true);
  // The parser inflates by the method and the flags of this header, so they may not tell another story.
  const bits = ENCRYPTED | DESCRIPTOR;
  if (method !== entry.method || (flags & bits) !== (entry.flags & bits)) throw refuse('unreadable', entry.name);
  if (!(entry.flags & DESCRIPTOR)) {
    const [unpacked64, packed64] = zip64Fields(view, extraAt, extraAt + extraLength, [
      unpacked32 === SENTINEL32,
      packed32 === SENTINEL32,
    ]);
    if (sized(packed32, packed64) !== entry.packed || sized(unpacked32, unpacked64) !== entry.unpacked) {
      throw refuse('unreadable', entry.name);
    }
  }
  // The parser inflates by the number of the local header, replaced by every 64-bit size an extra field
  // states where the local header has one — its own first, the directory's last — and a stream-written entry
  // is not held to the check above. Its buffer is opened before the first byte comes out, so it may only be
  // the size that was counted, or nothing, which grows as the bytes do.
  const local = zip64Sizes(view, extraAt, extraAt + extraLength);
  let opened = unpacked32;
  let taken = packed32;
  if (extraLength > 0) {
    if (local.unpacked) opened = local.unpacked;
    if (local.packed) taken = local.packed;
    if (entry.wide.unpacked) opened = entry.wide.unpacked;
    if (entry.wide.packed) taken = entry.wide.packed;
  }
  if ((opened !== 0 && opened !== entry.unpacked) || (taken !== 0 && taken !== entry.packed)) {
    throw refuse('unreadable', entry.name);
  }
  const start = extraAt + extraLength;
  const end = start + entry.packed;
  if (end > dataEnd) throw refuse('unreadable', entry.name);
  return { start, end };
}

/** Inflates one run of deflate and counts what comes out; `ended` is false where the count passed its limit. */
async function countInflated(packed: Uint8Array, limit: number): Promise<{ counted: number; ended: boolean } | null> {
  // The decompressor takes any view of bytes; only its type insists on one over a plain buffer.
  const source = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(packed as Uint8Array<ArrayBuffer>);
      controller.close();
    },
  });
  const reader = source.pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  let counted = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return { counted, ended: true };
      counted += value.byteLength;
      // Stopped at the first chunk past the limit: nothing of the run is kept, only its bytes are counted.
      if (counted > limit) {
        await reader.cancel();
        return { counted, ended: false };
      }
    }
  } catch {
    // A run that breaks off, or that is no deflate at all.
    return null;
  }
}

/** Counts the bytes an archive really yields, and stops the moment they pass the budget. */
export async function inflateBudget(bytes: Uint8Array, budget: number): Promise<InflateBudget> {
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const { entries, dataEnd } = readDirectory(view, bytes, budget);
    // Where no platform decompressor exists, the declared sizes alone guard — and the result says so.
    const counted = typeof DecompressionStream !== 'undefined';
    let total = 0;
    for (const entry of entries) {
      const { start, end } = dataRange(view, entry, dataEnd);
      if (entry.method === STORED || !counted) {
        total += entry.unpacked;
        continue;
      }
      const inflated = await countInflated(bytes.subarray(start, end), Math.min(entry.unpacked, budget - total));
      if (inflated === null) throw refuse('unreadable', entry.name, total);
      // The run went past what its entry was allowed to yield: a bomb, counted and not believed.
      if (!inflated.ended) throw refuse('over', entry.name, total + inflated.counted);
      // The run ended somewhere else than the entry shows: its directory is not to be trusted.
      if (inflated.counted !== entry.unpacked) throw refuse('unreadable', entry.name, total);
      total += inflated.counted;
    }
    return { ok: true, total, parts: entries.length, counted };
  } catch (error) {
    if (error instanceof Refusal) return error.refused;
    // A number read past the file is a damaged archive as well as a broken one.
    return { ok: false, reason: 'unreadable', part: '', total: 0 };
  }
}
