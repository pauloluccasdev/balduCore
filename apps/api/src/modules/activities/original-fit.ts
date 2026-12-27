import { inflateRawSync, crc32 } from 'node:zlib';
import { FIT_LIMITS } from './activity-data.js';

// Select a single FIT entry from the central directory. Never extract paths to disk.
export function originalFit(bytes: Buffer): Buffer {
  if (
    bytes.toString('ascii', 8, 12) === '.FIT' &&
    bytes.length <= FIT_LIMITS.bytes
  )
    return bytes;
  const invalid = () => new Error('fit_invalid_archive');
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0 || end + 22 > bytes.length) throw invalid();
  const count = bytes.readUInt16LE(end + 10);
  let offset = bytes.readUInt32LE(end + 16);
  if (count > 32 || offset + bytes.readUInt32LE(end + 12) !== end)
    throw invalid();
  let fit: Buffer | undefined;
  for (let index = 0; index < count; index++) {
    if (offset + 46 > end || bytes.readUInt32LE(offset) !== 0x02014b50)
      throw invalid();
    const nameLength = bytes.readUInt16LE(offset + 28);
    const name = bytes.toString('utf8', offset + 46, offset + 46 + nameLength);
    if (/\.fit$/i.test(name)) {
      const local = bytes.readUInt32LE(offset + 42);
      if (
        fit ||
        local + 30 > offset ||
        bytes.readUInt32LE(local) !== 0x04034b50 ||
        bytes.readUInt16LE(offset + 8) & 1
      )
        throw invalid();
      const start =
        local +
        30 +
        bytes.readUInt16LE(local + 26) +
        bytes.readUInt16LE(local + 28);
      const stop = start + bytes.readUInt32LE(offset + 20);
      const size = bytes.readUInt32LE(offset + 24);
      const method = bytes.readUInt16LE(offset + 10);
      if (stop > offset || size > FIT_LIMITS.bytes || ![0, 8].includes(method))
        throw invalid();
      const payload = bytes.subarray(start, stop);
      fit =
        method === 0
          ? payload
          : inflateRawSync(payload, { maxOutputLength: FIT_LIMITS.bytes });
      if (fit.length !== size || crc32(fit) !== bytes.readUInt32LE(offset + 16))
        throw invalid();
    }
    offset +=
      46 +
      nameLength +
      bytes.readUInt16LE(offset + 30) +
      bytes.readUInt16LE(offset + 32);
  }
  if (!fit || offset !== end) throw invalid();
  return fit;
}
