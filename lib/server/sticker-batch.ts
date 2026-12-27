import { MAX_SOURCE_FILES_BYTES, MAX_SOURCE_IMAGE_BYTES, MAX_SOURCE_SOUND_BYTES } from '@/lib/constants';
import { StickerServiceError } from '@/lib/server/stickers';

export function batchUploads(form: FormData) {
  const images = form.getAll('image'), sounds = form.getAll('sound'), names = form.getAll('name');
  if (!images.length || images.length > 5 || sounds.length !== images.length || names.length !== images.length) {
    throw new StickerServiceError('Envie de 1 a 5 grupos de name, image e sound, na mesma ordem.', 400);
  }
  let bytes = 0;
  return images.map((image, index) => {
    const sound = sounds[index], name = names[index];
    if (!(image instanceof File) || !(sound instanceof File) || !image.size || !sound.size || typeof name !== 'string' || !name.trim() || name.length > 60) {
      throw new StickerServiceError(`Item ${index + 1}: informe nome de até 60 caracteres, imagem e áudio.`, 400);
    }
    bytes += image.size + sound.size;
    if (image.size > MAX_SOURCE_IMAGE_BYTES || sound.size > MAX_SOURCE_SOUND_BYTES || bytes > MAX_SOURCE_FILES_BYTES) {
      throw new StickerServiceError('Limite de 3 MB por arquivo e 4 MB por lote.', 413);
    }
    return { name, image, sound };
  });
}

export function batchIds(body: unknown): string[] {
  const ids = body && typeof body === 'object' && 'ids' in body ? body.ids : null;
  if (!Array.isArray(ids) || !ids.length || ids.length > 30 || !ids.every(id => typeof id === 'string' && /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(id))) {
    throw new StickerServiceError('Informe de 1 a 30 UUIDs de figurinhas em ids.', 400);
  }
  const normalized = ids.map(id => id.toLowerCase());
  if (new Set(normalized).size !== ids.length) throw new StickerServiceError('Não repita IDs no lote.', 400);
  return normalized;
}
