import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { isMediaType, MAX_UPLOAD_BYTES } from '@/lib/constants';
import {
  apiError,
  ensureVisitor,
  readBody,
  rejectInvalidOrigin,
  RequestBodyError,
  setVisitorCookie,
} from '@/lib/server/http';
import { isMediaContent } from '@/lib/server/media';
import { saveUpload } from '@/lib/server/stickers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function decodedFileName(value: string | null): string {
  if (!value) return 'arquivo';
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;

  const mediaType = (request.headers.get('x-file-type') || '').toLowerCase();
  if (!isMediaType(mediaType)) {
    return apiError(415, 'Use uma imagem JPG, PNG ou WebP, ou um vídeo MP4, WebM ou MOV.');
  }

  const announcedSize = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(announcedSize) && announcedSize > MAX_UPLOAD_BYTES) {
    return apiError(413, 'O limite do arquivo é 60 MB.');
  }

  try {
    const contents = await readBody(request, MAX_UPLOAD_BYTES);
    if (!contents.length) return apiError(400, 'O arquivo está vazio.');
    if (!isMediaContent(contents, mediaType)) {
      return apiError(415, 'O conteúdo do arquivo não corresponde ao tipo de imagem ou vídeo informado.');
    }

    const visitor = ensureVisitor(request);
    const result = await saveUpload(contents, mediaType, decodedFileName(request.headers.get('x-file-name')), visitor.id);
    const response = NextResponse.json(result, { status: 201 });
    setVisitorCookie(response, visitor);
    return response;
  } catch (error) {
    if (error instanceof RequestBodyError) return apiError(error.status, error.message);
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
