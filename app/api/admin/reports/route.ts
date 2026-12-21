import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/server/auth';
import { apiError } from '@/lib/server/http';
import { listOpenStickerReports, StickerReportError } from '@/lib/server/sticker-reports';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  try {
    const { user, admin, mfaVerified } = await getAuthContext();
    if (!user) return apiError(401, 'Autenticação necessária.', 'AUTH_REQUIRED');
    if (!admin) return apiError(403, 'Acesso restrito a administradores.', 'ADMIN_REQUIRED');
    if (!mfaVerified) return apiError(403, 'Confirme o segundo fator para moderar.', 'MFA_REQUIRED');

    const response = NextResponse.json({ itens: await listOpenStickerReports() });
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  } catch (error) {
    if (error instanceof StickerReportError) return apiError(error.status, error.message, error.code);
    console.error(JSON.stringify({ event: 'report_queue_route_failed', code: error instanceof Error ? error.name : 'UNKNOWN' }));
    return apiError(500, 'Erro interno do servidor.');
  }
}
