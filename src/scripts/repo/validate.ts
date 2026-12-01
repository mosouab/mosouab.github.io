export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_TEXT_CHARS = 20000;
export const MAX_SLUG_CHARS = 64;

export function isFileSizeOk(bytes: number): boolean {
  return bytes <= MAX_FILE_BYTES;
}

/** Text is kept exactly as typed (snippets, commands); only empty or oversized text is refused. */
export function checkText(body: string): 'empty' | 'too-long' | null {
  if (!body.trim()) return 'empty';
  if (body.length > MAX_TEXT_CHARS) return 'too-long';
  return null;
}

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** A clean http(s) URL, adding https:// when the scheme is missing, or null if it is not a link. */
export function normalizeLink(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  const candidate = HAS_SCHEME.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname.includes('.')) return null;
    return url.href;
  } catch {
    return null;
  }
}

function cleanPart(s: string): string {
  return s
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/** ASCII-only, Storage-safe file name that keeps the extension. */
export function sanitizeFileName(name: string): string {
  const ascii = name.normalize('NFKD').replace(/[̀-ͯ]/g, '');
  const dot = ascii.lastIndexOf('.');
  const stem = cleanPart(dot > 0 ? ascii.slice(0, dot) : ascii).slice(0, 90) || 'file';
  const ext = cleanPart(dot > 0 ? ascii.slice(dot + 1) : '').slice(0, 10);
  return ext ? `${stem}.${ext}` : stem;
}

export function storagePathFor(fileName: string, uuid: string): string {
  return `${uuid}-${sanitizeFileName(fileName)}`;
}

const UUID_PREFIX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i;

export function fileNameFromPath(path: string): string {
  return path.replace(UUID_PREFIX, '');
}

const SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const SHORT_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
const SHORTLINK_ROUTE = /^\/r\/([^/]+)\/?$/i;

/** Lowercased shortlink slug, or null if empty/invalid. */
export function normalizeSlug(input: string): string | null {
  const s = input.trim().toLowerCase();
  return SLUG_RE.test(s) ? s : null;
}

/** Random 5-character short code avoiding ambiguous characters (0/o/1/l). */
export function generateShortSlug(length = 5): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += SHORT_ALPHABET[b & 31];
  return out;
}

export function shortlinkPath(slug: string): string {
  return `/r/${slug}`;
}

export function shortlinkUrl(slug: string, origin: string): string {
  return `${origin.replace(/\/$/, '')}${shortlinkPath(slug)}`;
}

export function isShortlinkPath(pathname: string): boolean {
  return SHORTLINK_ROUTE.test(pathname);
}

export function extractShortSlug(pathname: string): string | null {
  const m = SHORTLINK_ROUTE.exec(pathname);
  if (!m) return null;
  try {
    return normalizeSlug(decodeURIComponent(m[1]));
  } catch {
    return null;
  }
}
