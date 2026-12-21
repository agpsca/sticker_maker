import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { apiError, rateLimitError, rejectInvalidOrigin } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { getAuthContext } from '@/lib/server/auth';
import { StickerServiceError, updateStickerStatus } from '@/lib/server/stickers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return apiError(404, 'Figurinha não encontrada.');

  try {
    const { user, admin, mfaVerified } = await getAuthContext();
    if (!user) return apiError(401, 'Autenticação necessária.', 'AUTH_REQUIRED');
    if (!admin) return apiError(403, 'Acesso restrito a administradores.', 'ADMIN_REQUIRED');
    if (!mfaVerified) return apiError(403, 'Confirme o segundo fator para moderar.', 'MFA_REQUIRED');
    await enforceRateLimit({ scope: 'admin:user', identity: user.id, limit: 120, windowSeconds: 3600 });
    const body = await request.json() as { status?: unknown };
    if (body.status !== 'approved' && body.status !== 'rejected') return apiError(400, 'Status inválido.');
    await updateStickerStatus(id, body.status);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const limited = rateLimitError(error);
    if (limited) return limited;
    if (error instanceof StickerServiceError) return apiError(error.status, error.message, error.code);
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
