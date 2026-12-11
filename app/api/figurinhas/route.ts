import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { MAX_FORM_UPLOAD_BYTES } from '@/lib/constants';
import {
  apiError,
  ensureVisitor,
  rejectInvalidOrigin,
  setVisitorCookie,
} from '@/lib/server/http';
import {
  createSticker,
  listStickers,
  StickerServiceError,
} from '@/lib/server/stickers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function serverError(error: unknown): NextResponse {
  if (error instanceof StickerServiceError) return apiError(error.status, error.message, error.code);
  console.error(error);
  const message = error instanceof Error && error.message.includes('variável de ambiente')
    ? error.message
    : 'Erro interno do servidor.';
  return apiError(message === 'Erro interno do servidor.' ? 500 : 503, message);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const visitor = ensureVisitor(request);
    const items = await listStickers(visitor.id, request.nextUrl.searchParams.get('q') || '');
    const response = NextResponse.json({ itens: items });
    setVisitorCookie(response, visitor);
    return response;
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;

  const announcedSize = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(announcedSize) && announcedSize > MAX_FORM_UPLOAD_BYTES) {
    return apiError(413, 'A figurinha e o som ultrapassam o limite permitido.');
  }

  try {
    const form = await request.formData();
    const image = form.get('image');
    const sound = form.get('sound');
    if (!(image instanceof File) || !(sound instanceof File)) {
      return apiError(400, 'Envie uma figurinha WebP e um som Opus.');
    }

    const visitor = ensureVisitor(request);
    const item = await createSticker(
      {
        name: form.get('name'),
        uploaderName: form.get('uploaderName'),
      },
      {
        image: Buffer.from(await image.arrayBuffer()),
        sound: Buffer.from(await sound.arrayBuffer()),
        imageName: image.name,
        soundName: sound.name,
      },
      visitor.id,
    );

    const response = NextResponse.json({ item }, { status: 201 });
    setVisitorCookie(response, visitor);
    return response;
  } catch (error) {
    return serverError(error);
  }
}
