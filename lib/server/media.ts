import type { MediaType } from '@/lib/constants';

export function isMediaContent(contents: Buffer, mediaType: string): mediaType is MediaType {
  if (!Buffer.isBuffer(contents)) return false;
  if (mediaType === 'image/jpeg') {
    return contents.length >= 3 && contents[0] === 0xff && contents[1] === 0xd8 && contents[2] === 0xff;
  }
  if (mediaType === 'image/png') {
    return contents.length >= 8 && contents.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mediaType === 'image/webp') {
    return contents.length >= 12 && contents.toString('ascii', 0, 4) === 'RIFF' && contents.toString('ascii', 8, 12) === 'WEBP';
  }
  if (mediaType === 'video/webm') {
    return contents.length >= 4 && contents.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  }
  if (mediaType === 'video/mp4' || mediaType === 'video/quicktime') {
    return contents.length >= 12 && contents.toString('ascii', 4, 8) === 'ftyp';
  }
  return false;
}

export function safeFileName(value: unknown): string {
  const leaf = String(value ?? 'arquivo').split(/[\\/]/).pop() ?? 'arquivo';
  return leaf
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 80) || 'arquivo';
}
