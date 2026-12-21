import { NextResponse } from 'next/server';
import { apiError } from '@/lib/server/http';
import { getAuthContext } from '@/lib/server/auth';
import { listManualReviewStickers, StickerServiceError } from '@/lib/server/stickers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  try {
    const { user, admin, mfaVerified } = await getAuthContext();
    if (!user) return apiError(401, 'Autenticação necessária.', 'AUTH_REQUIRED');
    if (!admin) return apiError(403, 'Acesso restrito a administradores.', 'ADMIN_REQUIRED');
    if (!mfaVerified) return apiError(403, 'Confirme o segundo fator para moderar.', 'MFA_REQUIRED');
    const response = NextResponse.json({ itens: await listManualReviewStickers(user.id) });
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  } catch (error) {
    if (error instanceof StickerServiceError) return apiError(error.status, error.message, error.code);
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
