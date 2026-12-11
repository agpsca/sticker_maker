import { createHmac, randomUUID } from 'node:crypto';
import type { StickerStatus, StickerView } from '@/lib/types';
import { getSupabaseAdmin, getSupabaseConfig } from '@/lib/server/supabase';
import { validateStickerImage, validateStickerSound } from '@/lib/server/sticker-media';

interface StickerRow {
  id: string;
  name: string;
  uploader_name: string;
  image_bucket: string;
  image_path: string;
  image_size_bytes: number;
  sound_bucket: string;
  sound_path: string;
  sound_size_bytes: number;
  is_animated: boolean;
  sound_duration_ms: number;
  owner_hash: string;
  status: StickerStatus;
  uploaded_at: string;
}

export interface NewStickerFiles {
  image: Buffer;
  sound: Buffer;
  imageName: string;
  soundName: string;
}

export interface NewStickerFields {
  name: unknown;
  uploaderName: unknown;
}

export class StickerServiceError extends Error {
  constructor(message: string, readonly status: number, readonly code = 'ERRO') {
    super(message);
  }
}

function cleanText(value: unknown, maximum: number, fallback = ''): string {
  const result = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maximum);
  return result || fallback;
}

function ownerHash(visitorId: string): string {
  return createHmac('sha256', getSupabaseConfig().visitorHashSecret).update(visitorId).digest('hex');
}

function publicUrl(bucket: string, objectPath: string): string {
  return getSupabaseAdmin().storage.from(bucket).getPublicUrl(objectPath).data.publicUrl;
}

function stickerView(sticker: StickerRow, viewerHash: string): StickerView {
  return {
    id: sticker.id,
    titulo: sticker.name,
    autor: sticker.uploader_name,
    imageUrl: publicUrl(sticker.image_bucket, sticker.image_path),
    soundUrl: publicUrl(sticker.sound_bucket, sticker.sound_path),
    animada: sticker.is_animated,
    segundos: sticker.sound_duration_ms / 1000,
    quando: sticker.uploaded_at,
    meu: sticker.owner_hash === viewerHash,
    status: sticker.status,
  };
}

export async function listStickers(visitorId: string, search: string): Promise<StickerView[]> {
  const viewerHash = ownerHash(visitorId);
  const { data, error } = await getSupabaseAdmin()
    .from('stickers')
    .select('id,name,uploader_name,image_bucket,image_path,image_size_bytes,sound_bucket,sound_path,sound_size_bytes,is_animated,sound_duration_ms,owner_hash,status,uploaded_at')
    .order('uploaded_at', { ascending: false })
    .limit(200);

  if (error) throw new StickerServiceError(`Não foi possível consultar o Supabase: ${error.message}`, 502, 'SUPABASE_QUERY_ERROR');

  const query = cleanText(search, 80).toLocaleLowerCase('pt-BR');
  return (data as StickerRow[])
    .filter((item) => item.status === 'approved' || item.owner_hash === viewerHash)
    .filter((item) => !query || `${item.name} ${item.uploader_name}`.toLocaleLowerCase('pt-BR').includes(query))
    .map((item) => stickerView(item, viewerHash));
}

export async function createSticker(
  fields: NewStickerFields,
  files: NewStickerFiles,
  visitorId: string,
): Promise<StickerView> {
  if (!files.imageName.toLowerCase().endsWith('.webp')) {
    throw new StickerServiceError('A figurinha precisa ter a extensão .webp.', 415);
  }
  if (!files.soundName.toLowerCase().endsWith('.opus')) {
    throw new StickerServiceError('O som precisa ter a extensão .opus.', 415);
  }

  let imageMetadata;
  let soundMetadata;
  try {
    [imageMetadata, soundMetadata] = await Promise.all([
      validateStickerImage(files.image),
      validateStickerSound(files.sound),
    ]);
  } catch (error) {
    throw new StickerServiceError(error instanceof Error ? error.message : 'Os arquivos são inválidos.', 415);
  }

  const name = cleanText(fields.name, 60);
  if (!name) throw new StickerServiceError('Informe o nome da figurinha.', 400);
  const uploaderName = cleanText(fields.uploaderName, 30, 'Anonymous').replace(/^@+/, '') || 'Anonymous';
  const config = getSupabaseConfig();
  const supabase = getSupabaseAdmin();
  const id = randomUUID();
  const imagePath = `${id}/sticker.webp`;
  const soundPath = `${id}/sound.opus`;

  const imageUpload = await supabase.storage.from(config.imageBucket).upload(imagePath, files.image, {
    contentType: 'image/webp',
    upsert: false,
  });
  if (imageUpload.error) {
    throw new StickerServiceError(`Não foi possível enviar a figurinha: ${imageUpload.error.message}`, 502, 'STORAGE_UPLOAD_ERROR');
  }

  const soundUpload = await supabase.storage.from(config.soundBucket).upload(soundPath, files.sound, {
    contentType: 'audio/ogg',
    upsert: false,
  });
  if (soundUpload.error) {
    await supabase.storage.from(config.imageBucket).remove([imagePath]);
    throw new StickerServiceError(`Não foi possível enviar o som: ${soundUpload.error.message}`, 502, 'STORAGE_UPLOAD_ERROR');
  }

  const row = {
    id,
    name,
    uploader_name: uploaderName,
    image_bucket: config.imageBucket,
    image_path: imagePath,
    image_size_bytes: files.image.length,
    sound_bucket: config.soundBucket,
    sound_path: soundPath,
    sound_size_bytes: files.sound.length,
    is_animated: imageMetadata.isAnimated,
    sound_duration_ms: soundMetadata.durationMs,
    owner_hash: ownerHash(visitorId),
    status: 'pending' as const,
  };

  const { data, error } = await supabase.from('stickers').insert(row).select().single();
  if (error) {
    await Promise.all([
      supabase.storage.from(config.imageBucket).remove([imagePath]),
      supabase.storage.from(config.soundBucket).remove([soundPath]),
    ]);
    throw new StickerServiceError(`Não foi possível salvar a figurinha: ${error.message}`, 502, 'SUPABASE_INSERT_ERROR');
  }

  return stickerView(data as StickerRow, row.owner_hash);
}

export async function deleteSticker(id: string, visitorId: string | null): Promise<void> {
  if (!visitorId) throw new StickerServiceError('Este navegador não é o dono da figurinha.', 403);
  const supabase = getSupabaseAdmin();
  const hash = ownerHash(visitorId);
  const { data, error } = await supabase.from('stickers').select('*').eq('id', id).maybeSingle();
  if (error) throw new StickerServiceError(`Não foi possível consultar a figurinha: ${error.message}`, 502);
  if (!data) throw new StickerServiceError('Figurinha não encontrada.', 404);
  const sticker = data as StickerRow;
  if (sticker.owner_hash !== hash) throw new StickerServiceError('Você só pode apagar figurinhas enviadas neste navegador.', 403);

  const deletion = await supabase.from('stickers').delete().eq('id', id).eq('owner_hash', hash);
  if (deletion.error) throw new StickerServiceError(`Não foi possível apagar a figurinha: ${deletion.error.message}`, 502);

  const results = await Promise.all([
    supabase.storage.from(sticker.image_bucket).remove([sticker.image_path]),
    supabase.storage.from(sticker.sound_bucket).remove([sticker.sound_path]),
  ]);
  for (const result of results) {
    if (result.error) console.error('Não foi possível remover um arquivo do Storage:', result.error.message);
  }
}
