import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { apiError, rejectInvalidOrigin, visitorId } from '@/lib/server/http';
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
  if (!/^[a-f0-9]{16}$/.test(id)) return apiError(404, 'Figurinha não encontrada.');

  try {
    await deleteSticker(id, visitorId(request));
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof StickerServiceError) return apiError(error.status, error.message, error.code);
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
