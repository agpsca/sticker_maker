import type { StickerStatus, StickerView } from '@/lib/types';
import { getSupabaseAdmin } from '@/lib/server/supabase';

export interface StickerRow {
  id: string;
  user_id: string | null;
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

export class StickerServiceError extends Error {
  constructor(message: string, readonly status: number, readonly code = 'ERRO') {
    super(message);
  }
}

const STICKER_COLUMNS = 'id,user_id,name,uploader_name,image_bucket,image_path,image_size_bytes,sound_bucket,sound_path,sound_size_bytes,is_animated,sound_duration_ms,owner_hash,status,uploaded_at';

function cleanText(value: unknown, maximum: number, fallback = ''): string {
  const result = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maximum);
  return result || fallback;
}

function publicUrl(bucket: string, objectPath: string): string {
  return getSupabaseAdmin().storage.from(bucket).getPublicUrl(objectPath).data.publicUrl;
}

export function canDeleteSticker(stickerUserId: string | null, userId: string | null, admin: boolean): boolean {
  return admin || Boolean(userId && stickerUserId === userId);
}

export function stickerView(sticker: StickerRow, userId: string | null, admin: boolean): StickerView {
  const mine = Boolean(userId && sticker.user_id === userId);
  return {
    id: sticker.id,
    titulo: sticker.name,
    autor: sticker.uploader_name,
    imageUrl: publicUrl(sticker.image_bucket, sticker.image_path),
    soundUrl: publicUrl(sticker.sound_bucket, sticker.sound_path),
    animada: sticker.is_animated,
    segundos: sticker.sound_duration_ms / 1000,
    quando: sticker.uploaded_at,
    meu: mine,
    podeApagar: canDeleteSticker(sticker.user_id, userId, admin),
    status: sticker.status,
  };
}

async function fetchRows(status?: StickerStatus): Promise<StickerRow[]> {
  let query = getSupabaseAdmin().from('stickers').select(STICKER_COLUMNS).order('uploaded_at', { ascending: false }).limit(200);
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) throw new StickerServiceError(`Não foi possível consultar o Supabase: ${error.message}`, 502, 'SUPABASE_QUERY_ERROR');
  return data as StickerRow[];
}

export async function listStickers(userId: string | null, admin: boolean, search: string): Promise<StickerView[]> {
  const query = cleanText(search, 80).toLocaleLowerCase('pt-BR');
  return (await fetchRows())
    .filter((item) => item.status === 'approved' || (userId && item.user_id === userId))
    .filter((item) => !query || `${item.name} ${item.uploader_name}`.toLocaleLowerCase('pt-BR').includes(query))
    .map((item) => stickerView(item, userId, admin));
}

export async function listPendingStickers(userId: string): Promise<StickerView[]> {
  return (await fetchRows('pending')).map((item) => stickerView(item, userId, true));
}

export async function updateStickerStatus(id: string, status: Exclude<StickerStatus, 'pending'>): Promise<void> {
  const { data, error } = await getSupabaseAdmin().from('stickers').update({ status }).eq('id', id).select('id').maybeSingle();
  if (error) throw new StickerServiceError(`Não foi possível atualizar a figurinha: ${error.message}`, 502);
  if (!data) throw new StickerServiceError('Figurinha não encontrada.', 404);
}

export async function deleteSticker(id: string, userId: string, admin: boolean): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.from('stickers').select('*').eq('id', id).maybeSingle();
  if (error) throw new StickerServiceError(`Não foi possível consultar a figurinha: ${error.message}`, 502);
  if (!data) throw new StickerServiceError('Figurinha não encontrada.', 404);
  const sticker = data as StickerRow;
  if (!canDeleteSticker(sticker.user_id, userId, admin)) {
    throw new StickerServiceError('Você só pode apagar suas próprias figurinhas.', 403);
  }

  let deletion = supabase.from('stickers').delete().eq('id', id);
  if (!admin) deletion = deletion.eq('user_id', userId);
  const { data: deleted, error: deletionError } = await deletion.select('id').maybeSingle();
  if (deletionError) throw new StickerServiceError(`Não foi possível apagar a figurinha: ${deletionError.message}`, 502);
  if (!deleted) {
    throw new StickerServiceError('A figurinha mudou ou já foi excluída. Atualize a página e tente novamente.', 409, 'DELETE_CONFLICT');
  }

  const removals = await Promise.all([
    supabase.storage.from(sticker.image_bucket).remove([sticker.image_path]),
    supabase.storage.from(sticker.sound_bucket).remove([sticker.sound_path]),
  ]);
  for (const removal of removals) {
    if (removal.error) console.error('Não foi possível remover um arquivo do Storage:', removal.error.message);
  }
}
