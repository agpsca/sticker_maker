import { createHmac, randomUUID } from 'node:crypto';
import type { StickerView } from '@/lib/types';
import { prepareStickerImage, prepareStickerSound, StickerConversionBusyError } from '@/lib/server/sticker-conversion';
import {
  StickerEditValidationError,
  type StickerAudioEdit,
  type StickerImageEdit,
} from '@/lib/sticker-edits';
import { getSupabaseAdmin, getSupabaseConfig } from '@/lib/server/supabase';
import { stickerViews, StickerServiceError, type StickerRow } from '@/lib/server/stickers';

export interface NewStickerFiles {
  image: Buffer;
  sound: Buffer;
}

export interface NewStickerFields {
  name: unknown;
  imageEdit?: StickerImageEdit;
  audioEdit?: StickerAudioEdit;
}

function cleanText(value: unknown, maximum: number): string {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maximum);
}

function ownershipHash(userId: string): string {
  return createHmac('sha256', getSupabaseConfig().ownerHashSecret).update(userId).digest('hex');
}

export async function createSticker(
  fields: NewStickerFields,
  files: NewStickerFiles,
  userId: string,
  username: string,
  signal?: AbortSignal,
): Promise<StickerView> {
  let image;
  let sound;
  try {
    image = await prepareStickerImage(files.image, fields.imageEdit);
    sound = await prepareStickerSound(files.sound, fields.audioEdit, signal);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    if (error instanceof StickerConversionBusyError) {
      throw new StickerServiceError(error.message, 503, 'CONVERTER_BUSY');
    }
    if (error instanceof StickerEditValidationError) {
      throw new StickerServiceError(error.message, 400, 'INVALID_EDIT');
    }
    throw new StickerServiceError(error instanceof Error ? error.message : 'Os arquivos são inválidos.', 415, 'MEDIA_CONVERSION_FAILED');
  }

  const name = cleanText(fields.name, 60);
  if (!name) throw new StickerServiceError('Informe o nome da figurinha.', 400);
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    throw new StickerServiceError('O nome de usuário da conta é inválido.', 403, 'INVALID_PROFILE');
  }

  const config = getSupabaseConfig();
  const supabase = getSupabaseAdmin();
  const id = randomUUID();
  const imagePath = `${id}/sticker.webp`;
  const soundPath = `${id}/sound.opus`;

  const imageUpload = await supabase.storage.from(config.imageBucket).upload(imagePath, image.contents, { contentType: 'image/webp', upsert: false });
  if (imageUpload.error) {
    console.error(JSON.stringify({ event: 'sticker_image_upload_failed', code: imageUpload.error.name || 'STORAGE_ERROR' }));
    throw new StickerServiceError('Não foi possível enviar a imagem.', 502, 'STORAGE_UPLOAD_ERROR');
  }

  const soundUpload = await supabase.storage.from(config.soundBucket).upload(soundPath, sound.contents, { contentType: 'audio/ogg', upsert: false });
  if (soundUpload.error) {
    const cleanup = await supabase.storage.from(config.imageBucket).remove([imagePath]);
    if (cleanup.error) console.error(JSON.stringify({ event: 'sticker_upload_rollback_failed', target: 'image' }));
    console.error(JSON.stringify({ event: 'sticker_sound_upload_failed', code: soundUpload.error.name || 'STORAGE_ERROR' }));
    throw new StickerServiceError('Não foi possível enviar o áudio.', 502, 'STORAGE_UPLOAD_ERROR');
  }

  const row = {
    id,
    user_id: userId,
    name,
    uploader_name: username,
    image_bucket: config.imageBucket,
    image_path: imagePath,
    image_size_bytes: image.contents.length,
    sound_bucket: config.soundBucket,
    sound_path: soundPath,
    sound_size_bytes: sound.contents.length,
    is_animated: image.isAnimated,
    sound_duration_ms: sound.durationMs,
    owner_hash: ownershipHash(userId),
    status: 'pending' as const,
  };

  const { data, error } = await supabase.from('stickers').insert(row).select().single();
  if (error) {
    const cleanup = await Promise.all([
      supabase.storage.from(config.imageBucket).remove([imagePath]),
      supabase.storage.from(config.soundBucket).remove([soundPath]),
    ]);
    if (cleanup.some((result) => result.error)) console.error(JSON.stringify({ event: 'sticker_insert_rollback_failed' }));
    console.error(JSON.stringify({ event: 'sticker_insert_failed', code: error.code || 'DATABASE_ERROR' }));
    throw new StickerServiceError('Não foi possível salvar a figurinha.', 502, 'SUPABASE_INSERT_ERROR');
  }
  const views = await stickerViews([data as StickerRow], userId, false);
  return views[0];
}
