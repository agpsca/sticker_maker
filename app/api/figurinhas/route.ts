import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import type { CreateStickerInput } from '@/lib/types';
import {
  apiError,
  ensureVisitor,
  readJson,
  rejectInvalidOrigin,
  RequestBodyError,
  setVisitorCookie,
} from '@/lib/server/http';
import {
  cleanupAbandonedUploads,
  createSticker,
  listStickers,
  StickerServiceError,
} from '@/lib/server/stickers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    await cleanupAbandonedUploads();
    const visitor = ensureVisitor(request);
    const items = await listStickers(visitor.id, request.nextUrl.searchParams.get('q') || '');
    const response = NextResponse.json({ itens: items });
    setVisitorCookie(response, visitor);
    return response;
  } catch (error) {
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;

  try {
    const body = await readJson(request);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return apiError(400, 'O corpo da requisição deve ser um objeto JSON.');
    }

    const visitor = ensureVisitor(request);
    const item = await createSticker(body as CreateStickerInput, visitor.id);
    const response = NextResponse.json({ item }, { status: 201 });
    setVisitorCookie(response, visitor);
    return response;
  } catch (error) {
    if (error instanceof RequestBodyError || error instanceof StickerServiceError) {
      return apiError(error.status, error.message, 'code' in error ? error.code : 'ERRO');
    }
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
