import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { apiError, rejectInvalidOrigin } from '@/lib/server/http';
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
    const { user, admin } = await getAuthContext();
    if (!user) return apiError(401, 'Autenticação necessária.', 'AUTH_REQUIRED');
    if (!admin) return apiError(403, 'Acesso restrito a administradores.', 'ADMIN_REQUIRED');
    const body = await request.json() as { status?: unknown };
    if (body.status !== 'approved' && body.status !== 'rejected') return apiError(400, 'Status inválido.');
    await updateStickerStatus(id, body.status);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof StickerServiceError) return apiError(error.status, error.message, error.code);
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
