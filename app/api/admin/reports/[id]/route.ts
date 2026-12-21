import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/server/auth';
import { apiError, rateLimitError, rejectInvalidOrigin } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import {
  resolveStickerReport,
  StickerReportError,
  validateReportResolution,
} from '@/lib/server/sticker-reports';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;

  try {
    const { user, admin, mfaVerified } = await getAuthContext();
    if (!user) return apiError(401, 'Autenticação necessária.', 'AUTH_REQUIRED');
    if (!admin) return apiError(403, 'Acesso restrito a administradores.', 'ADMIN_REQUIRED');
    if (!mfaVerified) return apiError(403, 'Confirme o segundo fator para moderar.', 'MFA_REQUIRED');
    const { id } = await context.params;
    if (!UUID_PATTERN.test(id)) return apiError(409, 'Denúncia indisponível para resolução.', 'REPORT_NOT_OPEN');

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError(400, 'Ação de resolução inválida.', 'INVALID_RESOLUTION');
    }
    const resolution = validateReportResolution(body);
    await enforceRateLimit({ scope: 'admin:user', identity: user.id, limit: 120, windowSeconds: 3600 });
    await resolveStickerReport(id, user.id, resolution);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const limited = rateLimitError(error);
    if (limited) return limited;
    if (error instanceof StickerReportError) return apiError(error.status, error.message, error.code);
    console.error(JSON.stringify({ event: 'report_resolution_route_failed', code: error instanceof Error ? error.name : 'UNKNOWN' }));
    return apiError(500, 'Erro interno do servidor.');
  }
}
