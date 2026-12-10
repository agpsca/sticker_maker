export const BASE_PATH = '/figurinhas';
export const MAX_UPLOAD_BYTES = 60 * 1024 * 1024;
export const MAX_JSON_BYTES = 1_500_000;
export const VISITOR_COOKIE = 'fig_visitor';

export const MEDIA_EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
} as const;

export type MediaType = keyof typeof MEDIA_EXTENSIONS;

export function isMediaType(value: string): value is MediaType {
  return Object.hasOwn(MEDIA_EXTENSIONS, value);
}
