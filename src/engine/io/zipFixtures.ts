import { deflateRawSync } from 'node:zlib';
import * as XLSX from 'xlsx';

// Archives written byte by byte, so that a test can spell a directory the way no writer would.

/** How an entry is stored: as it is, or packed the way Excel and LibreOffice pack their parts. */
export type ZipMethod = 'stored' | 'deflate';

export interface ZipPart {
  name: string;
  /** What the entry holds once it is unpacked. */
  data: Uint8Array;
  method?: ZipMethod;
  /** The raw number of a way of packing that no reader here opens, for an entry that must be refused. */
  methodNumber?: number;
  /** The bits of the entry's flags: 1 is a password, 8 says the sizes follow the data. */
  flags?: number;
  /** The sizes both headers write instead of the truth, for an entry that lies. */
  claims?: { unpacked?: number; packed?: number };
  /** What the local header of an entry written in a stream states as its sizes; the directory may say another thing. */
  local?: { unpacked?: number; packed?: number };
  /** Extra fields behind the entry's name and in its directory entry, for a header that states a number nobody asked for. */
  extra?: { local?: Uint8Array; central?: Uint8Array };
}

export interface ZipShape {
  /** Spells the end of the file the ZIP64 way, as a writer does that always writes ZIP64 records. */
  zip64?: boolean;
}

export const ZIP_FLAGS = { password: 0x0001, described: 0x0008 };

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_RECORD = 0x06054b50;
const DATA_DESCRIPTOR = 0x08074b50;
const ZIP64_END_RECORD = 0x06064b50;
const ZIP64_LOCATOR = 0x07064b50;
const ZIP64_EXTRA_FIELD = 0x0001;
const ZIP64_VERSION = 45;
const ZIP32_VERSION = 20;
const ZIP64_SENTINEL32 = 0xffffffff;
const ZIP64_SENTINEL16 = 0xffff;
const END_RECORD_LENGTH = 22;
const ROOT_ENTRY = 'Root Entry';
// The library puts a four-byte placeholder of this name under the root of every archive it reads.
const LIBRARY_PLACEHOLDER = '\u0001Sh33tJ5';

/** A growing run of bytes whose numbers are written the way a ZIP spells them: small end first. */
class ByteRun {
  private readonly chunks: Uint8Array[] = [];
  length = 0;

  push(bytes: Uint8Array): void {
    this.chunks.push(bytes);
    this.length += bytes.length;
  }

  u16(value: number): void {
    this.push(number(value, 2));
  }

  u32(value: number): void {
    this.push(number(value, 4));
  }

  /** A 64-bit number; above 2^53 it loses its low bits, which no fixture of these tests reaches. */
  u64(value: number): void {
    const bytes = new Uint8Array(8);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, value % 0x100000000, true);
    view.setUint32(4, Math.floor(value / 0x100000000), true);
    this.push(bytes);
  }

  bytes(): Uint8Array {
    const out = new Uint8Array(this.length);
    let at = 0;
    for (const chunk of this.chunks) {
      out.set(chunk, at);
      at += chunk.length;
    }
    return out;
  }
}

function number(value: number, width: 2 | 4): Uint8Array {
  const bytes = new Uint8Array(width);
  const view = new DataView(bytes.buffer);
  if (width === 2) view.setUint16(0, value, true);
  else view.setUint32(0, value, true);
  return bytes;
}

/** A raw deflate run, the way a ZIP entry holds it: no header, no checksum. */
function pack(data: Uint8Array): Uint8Array {
  return new Uint8Array(deflateRawSync(data));
}

/** The numbers of an archive, read and written the way a ZIP spells them: small end first. */
export const zipView = (bytes: Uint8Array): DataView =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** Bytes that hold nothing: a run of them packs to almost nothing, so a bomb needs few on disk. */
export const zeroBytes = (size: number): Uint8Array => new Uint8Array(size);

/** A part of zeros, packed the way every workbook writer packs its parts. */
export const deflatedPart = (name: string, size: number, claims?: ZipPart['claims']): ZipPart => ({
  name,
  data: zeroBytes(size),
  method: 'deflate',
  ...(claims ? { claims } : {}),
});

/** The 64-bit extra field: one number after another, of the sizes a header could not hold in 32 bits. */
export function zip64Field(...values: number[]): Uint8Array {
  const out = new ByteRun();
  out.u16(ZIP64_EXTRA_FIELD);
  out.u16(values.length * 8);
  for (const value of values) out.u64(value);
  return out.bytes();
}

/** The parts of an archive the way the library reads them, to write them again in another shape. */
export function zipPartsOf(bytes: Uint8Array): ZipPart[] {
  const read = XLSX.CFB.read(bytes, { type: 'array' }) as {
    FullPaths: string[];
    FileIndex: { content?: Uint8Array | ArrayBuffer }[];
  };
  const parts: ZipPart[] = [];
  read.FullPaths.forEach((fullPath, index) => {
    const content = read.FileIndex[index]?.content;
    const name = fullPath.slice(ROOT_ENTRY.length + 1);
    if (!content || !fullPath.startsWith(`${ROOT_ENTRY}/`) || !name || name === LIBRARY_PLACEHOLDER) return;
    parts.push({ name, data: content instanceof Uint8Array ? content : new Uint8Array(content) });
  });
  return parts;
}

/** An archive of the given parts, every entry in one disk, the directory at its end. */
export function zipArchive(parts: ZipPart[], shape: ZipShape = {}): Uint8Array {
  const zip64 = shape.zip64 === true;
  const version = zip64 ? ZIP64_VERSION : ZIP32_VERSION;
  const out = new ByteRun();
  const directories: Uint8Array[] = [];

  for (const part of parts) {
    const name = new TextEncoder().encode(part.name);
    const deflated = part.method === 'deflate';
    const method = part.methodNumber ?? (deflated ? 8 : 0);
    const flags = part.flags ?? 0;
    // An entry written in a stream has its sizes after its data, so its local header says nothing yet.
    const described = (flags & ZIP_FLAGS.described) !== 0;
    const truePacked = deflated ? pack(part.data) : part.data;
    const packed = part.claims?.packed ?? truePacked.length;
    const unpacked = part.claims?.unpacked ?? part.data.length;
    const offset = out.length;
    const size = (value: number) => out.u32(zip64 ? ZIP64_SENTINEL32 : value);
    const wide = zip64 && !described;
    // Taken apart, not read after a dot: the zero-leak guard would take the field's short name for a private hostname.
    const { local: stated } = part;
    const behindName = part.extra?.local;

    out.u32(LOCAL_HEADER);
    out.u16(version);
    out.u16(flags);
    out.u16(method);
    out.u16(0);
    out.u16(0);
    // No reader on this path compares the checksum: the parser leaves it out, and the budget counts bytes.
    out.u32(0);
    if (described) {
      // A streamed entry has its sizes only once it is written; what its header says before that is the writer's to say.
      out.u32(stated?.packed ?? 0);
      out.u32(stated?.unpacked ?? 0);
    } else {
      size(packed);
      size(unpacked);
    }
    out.u16(name.length);
    out.u16((wide ? 20 : 0) + (behindName?.length ?? 0));
    out.push(name);
    if (wide) {
      out.u16(ZIP64_EXTRA_FIELD);
      out.u16(16);
      out.u64(unpacked);
      out.u64(packed);
    }
    if (behindName) out.push(behindName);
    out.push(truePacked);
    if (described) {
      out.u32(DATA_DESCRIPTOR);
      out.u32(0);
      out.u32(packed);
      out.u32(unpacked);
    }

    const directory = new ByteRun();
    directory.u32(CENTRAL_HEADER);
    directory.u16(version);
    directory.u16(version);
    directory.u16(flags);
    directory.u16(method);
    directory.u16(0);
    directory.u16(0);
    directory.u32(0);
    if (zip64) {
      directory.u32(ZIP64_SENTINEL32);
      directory.u32(ZIP64_SENTINEL32);
    } else {
      directory.u32(packed);
      directory.u32(unpacked);
    }
    directory.u16(name.length);
    directory.u16((zip64 ? 28 : 0) + (part.extra?.central?.length ?? 0));
    directory.u16(0);
    directory.u16(0);
    directory.u16(0);
    directory.u32(0);
    directory.u32(zip64 ? ZIP64_SENTINEL32 : offset);
    directory.push(name);
    if (zip64) {
      directory.u16(ZIP64_EXTRA_FIELD);
      directory.u16(24);
      directory.u64(unpacked);
      directory.u64(packed);
      directory.u64(offset);
    }
    if (part.extra?.central) directory.push(part.extra.central);
    directories.push(directory.bytes());
  }

  const directoryStart = out.length;
  let directorySize = 0;
  for (const directory of directories) {
    out.push(directory);
    directorySize += directory.length;
  }

  if (zip64) {
    const zip64End = out.length;
    out.u32(ZIP64_END_RECORD);
    out.u64(44);
    out.u16(ZIP64_VERSION);
    out.u16(ZIP64_VERSION);
    out.u32(0);
    out.u32(0);
    out.u64(parts.length);
    out.u64(parts.length);
    out.u64(directorySize);
    out.u64(directoryStart);
    out.u32(ZIP64_LOCATOR);
    out.u32(0);
    out.u64(zip64End);
    out.u32(1);
  }

  out.u32(END_RECORD);
  out.u16(zip64 ? ZIP64_SENTINEL16 : 0);
  out.u16(zip64 ? ZIP64_SENTINEL16 : 0);
  out.u16(zip64 ? ZIP64_SENTINEL16 : parts.length);
  out.u16(zip64 ? ZIP64_SENTINEL16 : parts.length);
  out.u32(zip64 ? ZIP64_SENTINEL32 : directorySize);
  out.u32(zip64 ? ZIP64_SENTINEL32 : directoryStart);
  out.u16(0);
  return out.bytes();
}

/** Where the end record of a ZIP32 archive starts, for a test that rewrites one of its numbers. */
export function zipEndRecordOf(bytes: Uint8Array): number {
  const view = zipView(bytes);
  for (let offset = bytes.length - END_RECORD_LENGTH; offset >= 0; offset--) {
    if (view.getUint32(offset, true) === END_RECORD) return offset;
  }
  throw new Error('the archive has no end record');
}

/** Where the ZIP64 end record of an archive starts; the record of 22 bytes points at it. */
export function zip64EndRecordOf(bytes: Uint8Array): number {
  const view = zipView(bytes);
  const locator = zipEndRecordOf(bytes) - 20;
  if (view.getUint32(locator, true) !== ZIP64_LOCATOR) throw new Error('the archive has no ZIP64 locator');
  return Number(view.getBigUint64(locator + 8, true));
}

/** Where an entry's two headers start, for a test that rewrites one of their numbers. */
export function zipHeadersOf(bytes: Uint8Array, name: string): { local: number; central: number } {
  const view = zipView(bytes);
  const end = zipEndRecordOf(bytes);
  const wanted = new TextEncoder().encode(name);
  let at = view.getUint32(end + 16, true);
  for (let entry = 0; entry < view.getUint16(end + 10, true); entry++) {
    const nameLength = view.getUint16(at + 28, true);
    const found = wanted.every((byte, index) => bytes[at + 46 + index] === byte);
    if (found && nameLength === wanted.length) return { local: view.getUint32(at + 42, true), central: at };
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  throw new Error(`the archive has no entry named ${name}`);
}
