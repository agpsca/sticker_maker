export const BASE = '/figurinhas';
export const MEDIA_TYPES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['video/mp4', '.mp4'],
  ['video/webm', '.webm'],
  ['video/quicktime', '.mov']
]);

export function isMediaContent(contents, mediaType) {
  if (!Buffer.isBuffer(contents)) return false;
  if (mediaType === 'image/jpeg') return contents.length >= 3 && contents[0] === 0xff && contents[1] === 0xd8 && contents[2] === 0xff;
  if (mediaType === 'image/png') return contents.length >= 8 && contents.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mediaType === 'image/webp') return contents.length >= 12 && contents.toString('ascii', 0, 4) === 'RIFF' && contents.toString('ascii', 8, 12) === 'WEBP';
  if (mediaType === 'video/webm') return contents.length >= 4 && contents.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (mediaType === 'video/mp4' || mediaType === 'video/quicktime') return contents.length >= 12 && contents.toString('ascii', 4, 8) === 'ftyp';
  return false;
}

export function safeFileName(value) {
  const leaf = String(value ?? 'arquivo').split(/[\\/]/).pop();
  return leaf
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 80) || 'arquivo';
}

export function parseCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      // Ignora cookies malformados em vez de derrubar a requisição.
    }
  }
  return cookies;
}
