import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { apiError } from '@/lib/server/http';
import { getAuthContext } from '@/lib/server/auth';
import { listStickers, StickerServiceError } from '@/lib/server/stickers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const { user, admin, mfaVerified } = await getAuthContext();
    const result = await listStickers(user?.id || null, admin && mfaVerified, request.nextUrl.searchParams.get('q') || '', request.nextUrl.searchParams.get('page') ?? '1');
    const response = NextResponse.json(result);
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  } catch (error) {
    if (error instanceof StickerServiceError) return apiError(error.status, error.message, error.code);
    console.error(error);
    const message = error instanceof Error && (error.message.includes('configuração') || error.message.includes('variável de ambiente'))
      ? error.message
      : 'Erro interno do servidor.';
    return apiError(message === 'Erro interno do servidor.' ? 500 : 503, message);
  }
}
