import { safeFileName } from './format';
import type { ZipEntry } from './types';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeU16(view: DataView, offset: number, value: number) {
  view.setUint16(offset, value, true);
}
function writeU32(view: DataView, offset: number, value: number) {
  view.setUint32(offset, value, true);
}

/**
 * Minimal dependency-free ZIP writer using STORE (no compression).
 * Output files are already compressed images, so deflate usually adds CPU for
 * little gain. Supports UTF-8 filenames and files larger than 4 GB only via
 * caller caution; browser image outputs are much smaller.
 */
export async function createZip(entries: ZipEntry[], archiveName = 'lite-images.zip'): Promise<Blob> {
  const files: { name: string; bytes: Uint8Array; crc: number }[] = [];
  const usedNames = new Set<string>();

  for (const entry of entries) {
    const buffer = typeof entry.blob.arrayBuffer === 'function'
      ? await entry.blob.arrayBuffer()
      : await new Response(entry.blob).arrayBuffer();
    let name = safeFileName(entry.name);
    let counter = 1;
    while (usedNames.has(name.toLowerCase())) {
      name = entry.name.replace(/(\.[^.]+)?$/, `-${counter}$1`);
      counter += 1;
    }
    usedNames.add(name.toLowerCase());
    const bytes = new Uint8Array(buffer);
    files.push({ name, bytes, crc: crc32(bytes) });
  }

  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const local = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(local);
    writeU32(lv, 0, 0x04034b50);
    writeU16(lv, 4, 20);
    writeU16(lv, 6, 0x0800); // UTF-8 flag
    writeU16(lv, 8, 0); // store
    writeU16(lv, 10, 0);
    writeU16(lv, 12, 0x21); // DOS date/time placeholder
    writeU32(lv, 14, file.crc);
    writeU32(lv, 18, file.bytes.length);
    writeU32(lv, 22, file.bytes.length);
    writeU16(lv, 26, nameBytes.length);
    writeU16(lv, 28, 0);
    new Uint8Array(local).set(nameBytes, 30);
    localParts.push(new Uint8Array(local), file.bytes);

    const central = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(central);
    writeU32(cv, 0, 0x02014b50);
    writeU16(cv, 4, 20);
    writeU16(cv, 6, 20);
    writeU16(cv, 8, 0x0800);
    writeU16(cv, 10, 0);
    writeU16(cv, 12, 0);
    writeU16(cv, 14, 0x21);
    writeU32(cv, 16, file.crc);
    writeU32(cv, 20, file.bytes.length);
    writeU32(cv, 24, file.bytes.length);
    writeU16(cv, 28, nameBytes.length);
    writeU32(cv, 42, offset);
    new Uint8Array(central).set(nameBytes, 46);
    centralParts.push(new Uint8Array(central));

    offset += local.byteLength + file.bytes.length;
  }

  const centralStart = offset;
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = new ArrayBuffer(22);
  const ev = new DataView(end);
  writeU32(ev, 0, 0x06054b50);
  writeU16(ev, 8, files.length);
  writeU16(ev, 10, files.length);
  writeU32(ev, 12, centralSize);
  writeU32(ev, 16, centralStart);

  const endPart = new Uint8Array(end);
  const allParts = [...localParts, ...centralParts, endPart];
  const totalLength = allParts.reduce((sum, part) => sum + part.byteLength, 0);
  const zipBytes = new Uint8Array(totalLength);
  let cursor = 0;
  for (const part of allParts) {
    zipBytes.set(part, cursor);
    cursor += part.byteLength;
  }
  return new Blob([zipBytes.buffer as ArrayBuffer], { type: 'application/zip' });
}
