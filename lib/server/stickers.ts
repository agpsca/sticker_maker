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
  status: StickerStatus;
  uploaded_at: string;
}

export class StickerServiceError extends Error {
  constructor(message: string, readonly status: number, readonly code = 'ERRO') {
    super(message);
  }
}

const STICKER_COLUMNS = 'id,user_id,name,uploader_name,image_bucket,image_path,image_size_bytes,sound_bucket,sound_path,sound_size_bytes,is_animated,sound_duration_ms,status,uploaded_at';
const SIGNED_URL_SECONDS = 3600;

function cleanText(value: unknown, maximum: number, fallback = ''): string {
  const result = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maximum);
  return result || fallback;
}

export type StickerDeleteDecision = 'allow' | 'mfa_required' | 'deny';

export function stickerDeleteDecision(
  stickerUserId: string | null,
  userId: string | null,
  admin: boolean,
  mfaVerified: boolean,
): StickerDeleteDecision {
  if (userId && stickerUserId === userId) return 'allow';
  if (admin && !mfaVerified) return 'mfa_required';
  if (admin && mfaVerified) return 'allow';
  return 'deny';
}

export function canDeleteSticker(stickerUserId: string | null, userId: string | null, admin: boolean): boolean {
  return admin || Boolean(userId && stickerUserId === userId);
}

function stickerView(
  sticker: StickerRow,
  userId: string | null,
  admin: boolean,
  imageUrl: string,
  soundUrl: string,
): StickerView {
  const mine = Boolean(userId && sticker.user_id === userId);
  return {
    id: sticker.id,
    titulo: sticker.name,
    autor: sticker.uploader_name,
    imageUrl,
    soundUrl,
    animada: sticker.is_animated,
    segundos: sticker.sound_duration_ms / 1000,
    quando: sticker.uploaded_at,
    meu: mine,
    podeApagar: canDeleteSticker(sticker.user_id, userId, admin),
    podeDenunciar: Boolean(userId && !mine && sticker.status === 'approved'),
    status: sticker.status,
  };
}

async function signedUrlMap(rows: StickerRow[]): Promise<Map<string, string>> {
  const pathsByBucket = new Map<string, Set<string>>();
  for (const row of rows) {
    for (const [bucket, path] of [[row.image_bucket, row.image_path], [row.sound_bucket, row.sound_path]]) {
      const paths = pathsByBucket.get(bucket) || new Set<string>();
      paths.add(path);
      pathsByBucket.set(bucket, paths);
    }
  }

  const urls = new Map<string, string>();
  await Promise.all([...pathsByBucket].map(async ([bucket, pathSet]) => {
    const { data, error } = await getSupabaseAdmin().storage.from(bucket).createSignedUrls([...pathSet], SIGNED_URL_SECONDS);
    if (error) {
      console.error(JSON.stringify({ event: 'storage_sign_failed', code: error.name || 'STORAGE_ERROR' }));
      throw new StickerServiceError('Não foi possível preparar os arquivos da galeria.', 502, 'STORAGE_SIGN_ERROR');
    }
    for (const item of data) {
      if (item.error || !item.path || !item.signedUrl) {
        console.error(JSON.stringify({ event: 'storage_object_sign_failed', bucket }));
        continue;
      }
      urls.set(`${bucket}\0${item.path}`, item.signedUrl);
    }
  }));
  return urls;
}

export async function stickerViews(
  rows: StickerRow[],
  userId: string | null,
  admin: boolean,
  skipUnavailable = false,
): Promise<StickerView[]> {
  if (!rows.length) return [];
  const urls = await signedUrlMap(rows);
  const views: StickerView[] = [];
  for (const row of rows) {
    const imageUrl = urls.get(`${row.image_bucket}\0${row.image_path}`);
    const soundUrl = urls.get(`${row.sound_bucket}\0${row.sound_path}`);
    if (!imageUrl || !soundUrl) {
      console.error(JSON.stringify({ event: 'sticker_media_unavailable', stickerId: row.id }));
      if (skipUnavailable) continue;
      throw new StickerServiceError('A mídia da figurinha está indisponível.', 502, 'STORAGE_SIGN_ERROR');
    }
    views.push(stickerView(row, userId, admin, imageUrl, soundUrl));
  }
  return views;
}

const GALLERY_PAGE_SIZE = 24;

export function galleryRange(page: string) {
  if (!/^[1-9]\d{0,6}$/.test(page)) throw new StickerServiceError('Página inválida.', 400, 'INVALID_PAGE');
  const first = (Number(page) - 1) * GALLERY_PAGE_SIZE;
  return { first, probe: first + GALLERY_PAGE_SIZE };
}

async function fetchRows(status: StickerStatus | undefined, userId: string | null, range?: ReturnType<typeof galleryRange>, search = ''): Promise<StickerRow[]> {
  let query = getSupabaseAdmin().from('stickers').select(STICKER_COLUMNS).order('uploaded_at', { ascending: false }).order('id', { ascending: false });
  query = range ? query.range(range.first, range.probe) : query.limit(200);
  if (search) {
    const pattern = JSON.stringify(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
    query = query.or(`name.ilike.${pattern},uploader_name.ilike.${pattern}`);
  }
  if (status) query = query.eq('status', status);
  else if (userId) query = query.or(`status.eq.approved,user_id.eq.${userId}`);
  else query = query.eq('status', 'approved');
  const { data, error } = await query;
  if (range && error?.code === 'PGRST103') return [];
  if (error) {
    console.error(JSON.stringify({ event: 'sticker_query_failed', code: error.code || 'DATABASE_ERROR' }));
    throw new StickerServiceError('Não foi possível consultar as figurinhas.', 502, 'SUPABASE_QUERY_ERROR');
  }
  return data as StickerRow[];
}

export async function listStickers(userId: string | null, admin: boolean, search: string, page: string) {
  const rows = await fetchRows(undefined, userId, galleryRange(page), cleanText(search, 80));
  return { itens: await stickerViews(rows.slice(0, GALLERY_PAGE_SIZE), userId, admin, true), hasNext: rows.length > GALLERY_PAGE_SIZE };
}

export async function listManualReviewStickers(userId: string): Promise<StickerView[]> {
  return stickerViews(await fetchRows('manual_review', null), userId, true, true);
}

export async function updateStickerStatus(id: string, status: Exclude<StickerStatus, 'pending'>): Promise<void> {
  const { data, error } = await getSupabaseAdmin().from('stickers').update({ status }).eq('id', id).select('id').maybeSingle();
  if (error) {
    console.error(JSON.stringify({ event: 'sticker_status_update_failed', code: error.code || 'DATABASE_ERROR' }));
    throw new StickerServiceError('Não foi possível atualizar a figurinha.', 502, 'STATUS_UPDATE_ERROR');
  }
  if (!data) throw new StickerServiceError('Figurinha não encontrada.', 404);
}

/** Baixa a mídia de uma figurinha que o usuário pode compartilhar: aprovada, própria ou como administrador. */
export async function stickerShareSource(
  id: string,
  userId: string | null,
  admin: boolean,
): Promise<{ name: string; image: Buffer; sound: Buffer }> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.from('stickers').select('*').eq('id', id).maybeSingle();
  if (error) {
    console.error(JSON.stringify({ event: 'sticker_share_lookup_failed', code: error.code || 'DATABASE_ERROR' }));
    throw new StickerServiceError('Não foi possível consultar a figurinha.', 502, 'SHARE_LOOKUP_ERROR');
  }
  if (!data) throw new StickerServiceError('Figurinha não encontrada.', 404);

  const row = data as StickerRow;
  const own = Boolean(userId) && row.user_id === userId;
  // Figurinha não aprovada só pode sair daqui para quem a enviou ou para a moderação.
  if (row.status !== 'approved' && !own && !admin) throw new StickerServiceError('Figurinha não encontrada.', 404);

  const [image, sound] = await Promise.all([
    supabase.storage.from(row.image_bucket).download(row.image_path),
    supabase.storage.from(row.sound_bucket).download(row.sound_path),
  ]);
  if (image.error || !image.data || sound.error || !sound.data) {
    console.error(JSON.stringify({ event: 'sticker_share_download_failed', stickerId: row.id }));
    throw new StickerServiceError('A mídia da figurinha está indisponível.', 502, 'STORAGE_DOWNLOAD_ERROR');
  }

  return {
    name: row.name,
    image: Buffer.from(await image.data.arrayBuffer()),
    sound: Buffer.from(await sound.data.arrayBuffer()),
  };
}

export async function deleteSticker(id: string, userId: string, admin: boolean, mfaVerified: boolean): Promise<void> {  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.from('stickers').select('*').eq('id', id).maybeSingle();
  if (error) {
    console.error(JSON.stringify({ event: 'sticker_delete_lookup_failed', code: error.code || 'DATABASE_ERROR' }));
    throw new StickerServiceError('Não foi possível consultar a figurinha.', 502, 'DELETE_LOOKUP_ERROR');
  }
  if (!data) throw new StickerServiceError('Figurinha não encontrada.', 404);
  const sticker = data as StickerRow;
  const decision = stickerDeleteDecision(sticker.user_id, userId, admin, mfaVerified);
  if (decision === 'mfa_required') {
    throw new StickerServiceError('Confirme o segundo fator para excluir conteúdo de outra conta.', 403, 'MFA_REQUIRED');
  }
  if (decision === 'deny') {
    throw new StickerServiceError('Você só pode apagar suas próprias figurinhas.', 403);
  }
  const elevatedAdmin = admin && mfaVerified;

  let deletion = supabase.from('stickers').delete().eq('id', id);
  if (!elevatedAdmin) deletion = deletion.eq('user_id', userId);
  const { data: deleted, error: deletionError } = await deletion.select('id').maybeSingle();
  if (deletionError) {
    console.error(JSON.stringify({ event: 'sticker_delete_failed', code: deletionError.code || 'DATABASE_ERROR' }));
    throw new StickerServiceError('Não foi possível apagar a figurinha.', 502, 'DELETE_ERROR');
  }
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
