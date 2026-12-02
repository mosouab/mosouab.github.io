import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export interface ImageDimensions {
  width: number;
  height: number;
}

const PUBLIC_DIR = resolve(process.cwd(), 'public');
const cache = new Map<string, ImageDimensions | null>();

function parsePng(buf: Buffer): ImageDimensions | null {
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function parseJpeg(buf: Buffer): ImageDimensions | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) break;
    const marker = buf[i + 1];
    if (marker === 0xd9 || marker === 0xda) break;
    const size = buf.readUInt16BE(i + 2);
    if (size < 2) break;
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + size;
  }
  return null;
}

/** Reads intrinsic PNG/JPEG dimensions for a public/ asset at build time. */
export function publicImageDimensions(src: string): ImageDimensions | null {
  if (!src.startsWith('/')) return null;
  if (cache.has(src)) return cache.get(src) ?? null;
  try {
    const filePath = resolve(join(PUBLIC_DIR, src));
    if (!filePath.startsWith(PUBLIC_DIR)) return null;
    const buf = readFileSync(filePath);
    const dims = parsePng(buf) ?? parseJpeg(buf);
    cache.set(src, dims);
    return dims;
  } catch {
    cache.set(src, null);
    return null;
  }
}
