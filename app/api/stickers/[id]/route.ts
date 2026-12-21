import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { apiError, rateLimitError, rejectInvalidOrigin } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { getAuthContext } from '@/lib/server/auth';
import { deleteSticker, StickerServiceError } from '@/lib/server/stickers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return apiError(404, 'Figurinha não encontrada.');

  try {
    const { user, admin, mfaVerified } = await getAuthContext();
    if (!user) return apiError(401, 'Entre na sua conta para excluir.', 'AUTH_REQUIRED');
    await enforceRateLimit({ scope: 'delete:user', identity: user.id, limit: 30, windowSeconds: 3600 });
    await deleteSticker(id, user.id, admin, mfaVerified);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const limited = rateLimitError(error);
    if (limited) return limited;
    if (error instanceof StickerServiceError) return apiError(error.status, error.message, error.code);
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
