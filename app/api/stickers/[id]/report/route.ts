import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/server/auth';
import { apiError, rateLimitError, rejectInvalidOrigin } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import {
  createStickerReport,
  StickerReportError,
  validateReportSubmission,
} from '@/lib/server/sticker-reports';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ id: string }>;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;

  try {
    const user = await getCurrentUser();
    if (!user) return apiError(401, 'Entre na sua conta para denunciar.', 'AUTH_REQUIRED');
    const { id } = await context.params;
    if (!UUID_PATTERN.test(id)) return apiError(404, 'Figurinha indisponível para denúncia.', 'REPORT_NOT_ALLOWED');

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError(400, 'Denúncia inválida.', 'INVALID_REPORT');
    }
    const input = validateReportSubmission(body);
    await enforceRateLimit({ scope: 'report:user', identity: user.id, limit: 5, windowSeconds: 3600 });
    await createStickerReport(id, user.id, input);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    const limited = rateLimitError(error);
    if (limited) return limited;
    if (error instanceof StickerReportError) return apiError(error.status, error.message, error.code);
    console.error(JSON.stringify({ event: 'sticker_report_route_failed', code: error instanceof Error ? error.name : 'UNKNOWN' }));
    return apiError(500, 'Erro interno do servidor.');
  }
}
