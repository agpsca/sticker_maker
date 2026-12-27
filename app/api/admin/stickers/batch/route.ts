import { NextResponse, type NextRequest } from 'next/server';
import { getAuthContext } from '@/lib/server/auth';
import { apiError, rateLimitError, rejectInvalidOrigin } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { batchIds, batchUploads } from '@/lib/server/sticker-batch';
import { createSticker } from '@/lib/server/sticker-create';
import { deleteSticker, StickerServiceError } from '@/lib/server/stickers';
import { readBoundedBody, readBoundedFormData, UploadBodyTooLargeError } from '@/lib/server/upload-body';

export const runtime = 'nodejs';
export const maxDuration = 120;

async function runBatch(request: NextRequest) {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  try {
    const { user, admin, mfaVerified, username } = await getAuthContext();
    if (!user) return apiError(401, 'Entre na sua conta.', 'AUTH_REQUIRED');
    if (!admin) return apiError(403, 'Acesso restrito a administradores.', 'ADMIN_REQUIRED');
    if (!mfaVerified) return apiError(403, 'Confirme o segundo fator.', 'MFA_REQUIRED');
    const upload = request.method === 'POST';
    if (upload && !username) return apiError(403, 'Nome de usuário obrigatório.', 'PROFILE_REQUIRED');
    const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (type !== (upload ? 'multipart/form-data' : 'application/json')) return apiError(415, 'Content-Type incorreto.');
    if (!upload && request.headers.get('x-confirm-delete') !== 'EXCLUIR') return apiError(400, 'Confirme com X-Confirm-Delete: EXCLUIR.');
    // Validate the entire envelope before the first mutation. Media conversion is per item.
    const items = upload ? batchUploads(await readBoundedFormData(request)) : batchIds(JSON.parse((await readBoundedBody(request, 4096)).toString()));
    const results = [];
    for (const [i, item] of items.entries()) {
      if (request.signal.aborted) break;
      const key = typeof item === 'string' ? { id: item } : { name: item.name };
      try {
        await enforceRateLimit({ scope: upload ? 'admin-upload:user' : 'delete:user', identity: user.id, limit: 30, windowSeconds: 3600 });
        if (typeof item === 'string') {
          await deleteSticker(item, user.id, admin, mfaVerified);
          results.push({ index: i, ...key, ok: true });
        } else {
          const created = await createSticker({ name: item.name }, { image: Buffer.from(await item.image.arrayBuffer()), sound: Buffer.from(await item.sound.arrayBuffer()) }, user.id, username!, request.signal);
          results.push({ index: i, ...key, id: created.id, status: created.status, ok: true });
        }
      } catch (error) {
        const limited = rateLimitError(error);
        if (limited && !results.length) return limited;
        if (!limited && !(error instanceof StickerServiceError)) console.error('Falha no lote de figurinhas', { index: i });
        results.push({ index: i, ...key, ok: false, erro: limited ? 'Limite atingido.' : error instanceof StickerServiceError ? error.message : 'Falha interna.', status: limited?.status ?? (error instanceof StickerServiceError ? error.status : 500) });
        if (limited || !(error instanceof StickerServiceError) || error.status >= 500) break;
      }
    }
    const complete = results.length === items.length && results.every(result => result.ok);
    return NextResponse.json({ results, notProcessed: items.length - results.length }, { status: complete ? (upload ? 201 : 200) : 207 });
  } catch (error) {
    if (error instanceof UploadBodyTooLargeError) return apiError(413, 'Lote acima do limite.');
    if (error instanceof StickerServiceError) return apiError(error.status, error.message, error.code);
    if (error instanceof SyntaxError || error instanceof TypeError && /formdata|multipart|boundary/i.test(error.message)) return apiError(400, 'Corpo inválido.');
    console.error('Falha ao iniciar operação em lote');
    return apiError(500, 'Erro interno do servidor.');
  }
}

export { runBatch as POST, runBatch as DELETE };
