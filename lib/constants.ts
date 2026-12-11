export const BASE_PATH = '/figurinhas';
export const VISITOR_COOKIE = 'fig_visitor';

export const MAX_STATIC_STICKER_BYTES = 100 * 1024;
export const MAX_ANIMATED_STICKER_BYTES = 500 * 1024;
export const MAX_SOUND_BYTES = 1024 * 1024;
export const MAX_SOUND_DURATION_MS = 10_000;
export const MAX_FORM_UPLOAD_BYTES = MAX_ANIMATED_STICKER_BYTES + MAX_SOUND_BYTES + 64 * 1024;

export const STICKER_IMAGE_MIME = 'image/webp';
export const STICKER_SOUND_MIMES = new Set(['audio/ogg', 'audio/opus', 'application/ogg']);
