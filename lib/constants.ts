export const MAX_STATIC_STICKER_BYTES = 100 * 1024;
export const MAX_ANIMATED_STICKER_BYTES = 500 * 1024;
export const MAX_SOUND_BYTES = 1024 * 1024;
export const MAX_SOUND_DURATION_MS = 10_000;
export const MAX_SOURCE_SOUND_DURATION_MS = 5 * 60_000;
export const MAX_SOURCE_IMAGE_BYTES = 3 * 1024 * 1024;
export const MAX_SOURCE_SOUND_BYTES = 3 * 1024 * 1024;
export const MAX_SOURCE_FILES_BYTES = 4 * 1024 * 1024;
export const MAX_FORM_UPLOAD_BYTES = MAX_SOURCE_FILES_BYTES + 256 * 1024;

export const STICKER_IMAGE_MIME = 'image/webp';
export const STICKER_SOUND_MIMES = new Set(['audio/ogg', 'audio/opus', 'application/ogg']);
