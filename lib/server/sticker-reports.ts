import { getSupabaseAdmin } from '@/lib/server/supabase';

export const REPORT_REASONS = ['nsfw', 'spam', 'violence', 'hate', 'copyright', 'privacy', 'other'] as const;
export type ReportReason = typeof REPORT_REASONS[number];
export type ReportResolutionAction = 'dismiss' | 'actioned';

export interface ReportSubmission {
  reason: ReportReason;
  details: string | null;
}

export interface ReportResolution {
  action: ReportResolutionAction;
  moderatorNote: string | null;
}

export interface AdminReportItem {
  id: string;
  motivo: ReportReason;
  detalhes: string | null;
  criadaEm: string;
  figurinha: {
    id: string;
    titulo: string;
    autor: string;
    imageUrl: string | null;
    soundUrl: string | null;
    animada: boolean;
    segundos: number;
    status: string;
    quando: string;
  };
}

export class StickerReportError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) {
    super(message);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizedOptionalText(value: unknown, fieldName: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new StickerReportError(`${fieldName} deve ser texto.`, 400, 'INVALID_REPORT');
  }
  const normalized = value
    .normalize('NFKC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim();
  if (!normalized) return null;
  if ([...normalized].length > 500) {
    throw new StickerReportError(`${fieldName} deve ter no máximo 500 caracteres.`, 400, 'INVALID_REPORT');
  }
  return normalized;
}

export function validateReportSubmission(value: unknown): ReportSubmission {
  if (!isRecord(value) || typeof value.reason !== 'string' || !REPORT_REASONS.includes(value.reason as ReportReason)) {
    throw new StickerReportError('Motivo de denúncia inválido.', 400, 'INVALID_REPORT');
  }
  return {
    reason: value.reason as ReportReason,
    details: normalizedOptionalText(value.details, 'Os detalhes'),
  };
}

export function validateReportResolution(value: unknown): ReportResolution {
  if (!isRecord(value) || (value.action !== 'dismiss' && value.action !== 'actioned')) {
    throw new StickerReportError('Ação de resolução inválida.', 400, 'INVALID_RESOLUTION');
  }
  return {
    action: value.action,
    moderatorNote: normalizedOptionalText(value.moderatorNote, 'A nota do moderador'),
  };
}

interface CreateReportResult {
  report_id: string | null;
  outcome: 'created' | 'duplicate' | 'unavailable';
}

export async function createStickerReport(stickerId: string, reporterUserId: string, input: ReportSubmission): Promise<void> {
  const { data, error } = await getSupabaseAdmin().rpc('create_sticker_report', {
    p_reporter_user_id: reporterUserId,
    p_sticker_id: stickerId,
    p_reason: input.reason,
    p_details: input.details,
  });
  if (error) {
    console.error(JSON.stringify({ event: 'sticker_report_create_failed', code: error.code || 'DATABASE_ERROR' }));
    throw new StickerReportError('Não foi possível registrar a denúncia.', 502, 'REPORT_CREATE_ERROR');
  }
  const result = (Array.isArray(data) ? data[0] : data) as CreateReportResult | null;
  if (result?.outcome === 'duplicate') {
    throw new StickerReportError('Já existe uma denúncia aberta para esta figurinha.', 409, 'REPORT_ALREADY_OPEN');
  }
  if (result?.outcome !== 'created') {
    throw new StickerReportError('Figurinha indisponível para denúncia.', 404, 'REPORT_NOT_ALLOWED');
  }
}

interface ReportRow {
  id: string;
  sticker_id: string;
  reason: ReportReason;
  details: string | null;
  created_at: string;
}

interface QueueStickerRow {
  id: string;
  name: string;
  uploader_name: string;
  image_bucket: string;
  image_path: string;
  sound_bucket: string;
  sound_path: string;
  is_animated: boolean;
  sound_duration_ms: number;
  status: string;
  uploaded_at: string;
}

async function signedMediaUrls(rows: QueueStickerRow[]): Promise<Map<string, string>> {
  const pathsByBucket = new Map<string, Set<string>>();
  for (const row of rows) {
    for (const [bucket, path] of [[row.image_bucket, row.image_path], [row.sound_bucket, row.sound_path]]) {
      const paths = pathsByBucket.get(bucket) || new Set<string>();
      paths.add(path);
      pathsByBucket.set(bucket, paths);
    }
  }
  const urls = new Map<string, string>();
  await Promise.all([...pathsByBucket].map(async ([bucket, paths]) => {
    const { data, error } = await getSupabaseAdmin().storage.from(bucket).createSignedUrls([...paths], 3600);
    if (error) {
      console.error(JSON.stringify({ event: 'report_queue_media_sign_failed', code: error.name || 'STORAGE_ERROR' }));
      return;
    }
    for (const item of data) {
      if (item.path && item.signedUrl && !item.error) urls.set(`${bucket}\0${item.path}`, item.signedUrl);
    }
  }));
  return urls;
}

export async function listOpenStickerReports(): Promise<AdminReportItem[]> {
  const supabase = getSupabaseAdmin();
  const { data: reportData, error: reportError } = await supabase
    .from('sticker_reports')
    .select('id,sticker_id,reason,details,created_at')
    .eq('status', 'open')
    .order('created_at', { ascending: true })
    .limit(200);
  if (reportError) {
    console.error(JSON.stringify({ event: 'report_queue_query_failed', code: reportError.code || 'DATABASE_ERROR' }));
    throw new StickerReportError('Não foi possível consultar as denúncias.', 502, 'REPORT_LIST_ERROR');
  }
  const reports = (reportData || []) as ReportRow[];
  if (!reports.length) return [];

  const stickerIds = [...new Set(reports.map((report) => report.sticker_id))];
  const { data: stickerData, error: stickerError } = await supabase
    .from('stickers')
    .select('id,name,uploader_name,image_bucket,image_path,sound_bucket,sound_path,is_animated,sound_duration_ms,status,uploaded_at')
    .in('id', stickerIds);
  if (stickerError) {
    console.error(JSON.stringify({ event: 'report_queue_sticker_query_failed', code: stickerError.code || 'DATABASE_ERROR' }));
    throw new StickerReportError('Não foi possível consultar as denúncias.', 502, 'REPORT_LIST_ERROR');
  }
  const stickers = (stickerData || []) as QueueStickerRow[];
  const stickerMap = new Map(stickers.map((sticker) => [sticker.id, sticker]));
  const urls = await signedMediaUrls(stickers);

  return reports.flatMap((report) => {
    const sticker = stickerMap.get(report.sticker_id);
    if (!sticker) return [];
    return [{
      id: report.id,
      motivo: report.reason,
      detalhes: report.details,
      criadaEm: report.created_at,
      figurinha: {
        id: sticker.id,
        titulo: sticker.name,
        autor: sticker.uploader_name,
        imageUrl: urls.get(`${sticker.image_bucket}\0${sticker.image_path}`) || null,
        soundUrl: urls.get(`${sticker.sound_bucket}\0${sticker.sound_path}`) || null,
        animada: sticker.is_animated,
        segundos: sticker.sound_duration_ms / 1000,
        status: sticker.status,
        quando: sticker.uploaded_at,
      },
    }];
  });
}

export async function resolveStickerReport(reportId: string, moderatorId: string, resolution: ReportResolution): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { data: report, error: lookupError } = await supabase
    .from('sticker_reports')
    .select('sticker_id')
    .eq('id', reportId)
    .eq('status', 'open')
    .maybeSingle();
  if (lookupError) {
    console.error(JSON.stringify({ event: 'sticker_report_lookup_failed', code: lookupError.code || 'DATABASE_ERROR' }));
    throw new StickerReportError('Não foi possível resolver a denúncia.', 502, 'REPORT_RESOLVE_ERROR');
  }
  if (!report) throw new StickerReportError('Denúncia indisponível para resolução.', 409, 'REPORT_NOT_OPEN');

  const status = resolution.action === 'dismiss' ? 'dismissed' : 'actioned';
  let update = supabase
    .from('sticker_reports')
    .update({
      status,
      moderator_note: resolution.moderatorNote,
      resolved_by: moderatorId,
      resolved_at: new Date().toISOString(),
    })
    .eq('status', 'open');
  update = resolution.action === 'actioned'
    ? update.eq('sticker_id', report.sticker_id)
    : update.eq('id', reportId);
  const { data, error } = await update.select('id');
  if (error) {
    console.error(JSON.stringify({ event: 'sticker_report_resolve_failed', code: error.code || 'DATABASE_ERROR' }));
    throw new StickerReportError('Não foi possível resolver a denúncia.', 502, 'REPORT_RESOLVE_ERROR');
  }
  if (!data?.length) throw new StickerReportError('Denúncia indisponível para resolução.', 409, 'REPORT_NOT_OPEN');
  console.info(JSON.stringify({ event: 'sticker_report_resolved', status, count: data.length }));
}
