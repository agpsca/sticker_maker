import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import {
  MAX_FORM_UPLOAD_BYTES,
  MAX_SOURCE_FILES_BYTES,
  MAX_SOURCE_IMAGE_BYTES,
  MAX_SOURCE_SOUND_BYTES,
} from '@/lib/constants';
import { getAuthContext } from '@/lib/server/auth';
import {
  StickerEditValidationError,
  validateAudioEdit,
  validateImageEdit,
} from '@/lib/sticker-edits';
import { createSticker } from '@/lib/server/sticker-create';
import { apiError, rateLimitError, rejectInvalidOrigin } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { StickerServiceError } from '@/lib/server/stickers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export class UploadBodyTooLargeError extends Error {}

export async function readBoundedFormData(request: NextRequest): Promise<FormData> {
  if (!request.body) return new FormData();
  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_FORM_UPLOAD_BYTES) {
        await reader.cancel();
        throw new UploadBodyTooLargeError();
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  const contentType = request.headers.get('content-type') || '';
  return new Response(Buffer.concat(chunks, total), { headers: { 'Content-Type': contentType } }).formData();
}

function serverError(error: unknown): NextResponse {
  if (error instanceof UploadBodyTooLargeError) return apiError(413, 'Os arquivos de origem ultrapassam o limite de 4 MB.', 'UPLOAD_TOO_LARGE');
  const limited = rateLimitError(error);
  if (limited) return limited;
  if (error instanceof StickerServiceError) return apiError(error.status, error.message, error.code);
  if (error instanceof StickerEditValidationError) return apiError(400, error.message, 'INVALID_EDIT');
  if (error instanceof DOMException && error.name === 'AbortError') return apiError(499, 'O envio foi cancelado.', 'UPLOAD_ABORTED');
  console.error(error);
  const message = error instanceof Error && (error.message.includes('configuração') || error.message.includes('variável de ambiente'))
    ? error.message
    : 'Erro interno do servidor.';
  return apiError(message === 'Erro interno do servidor.' ? 500 : 503, message);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  const announcedSize = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(announcedSize) && announcedSize > MAX_FORM_UPLOAD_BYTES) {
    return apiError(413, 'Os arquivos de origem ultrapassam o limite de 4 MB.', 'UPLOAD_TOO_LARGE');
  }

  try {
    const { user, username } = await getAuthContext();
    if (!user) return apiError(401, 'Entre na sua conta para publicar.', 'AUTH_REQUIRED');
    if (!username) return apiError(403, 'Sua conta ainda não possui um nome de usuário.', 'PROFILE_REQUIRED');
    await enforceRateLimit({ scope: 'upload:user', identity: user.id, limit: 5, windowSeconds: 900 });

    const form = await readBoundedFormData(request);
    const image = form.get('image');
    const sound = form.get('sound');
    if (!(image instanceof File) || !(sound instanceof File)) return apiError(400, 'Envie uma imagem e um áudio.');
    if (image.size > MAX_SOURCE_IMAGE_BYTES) return apiError(413, 'A imagem de origem deve ter no máximo 3 MB.', 'IMAGE_TOO_LARGE');
    if (sound.size > MAX_SOURCE_SOUND_BYTES) return apiError(413, 'O áudio de origem deve ter no máximo 3 MB.', 'SOUND_TOO_LARGE');
    if (image.size + sound.size > MAX_SOURCE_FILES_BYTES) return apiError(413, 'Os dois arquivos juntos devem ter no máximo 4 MB.', 'UPLOAD_TOO_LARGE');

    const imageEditRequested = form.get('imageEdit') === '1';
    const imageEdit = imageEditRequested ? validateImageEdit({
      zoom: form.get('imageZoom'),
      positionX: form.get('imagePositionX'),
      positionY: form.get('imagePositionY'),
      background: form.get('imageBackground'),
      backgroundColor: form.get('imageBackgroundColor'),
    }) : undefined;
    const audioFields = [form.get('audioStartMs'), form.get('audioEndMs'), form.get('audioVolume')];
    const audioEdit = audioFields.every((value) => value === null) ? undefined : validateAudioEdit({
      startMs: audioFields[0],
      endMs: audioFields[1],
      volume: audioFields[2],
    });

    const item = await createSticker(
      { name: form.get('name'), imageEdit, audioEdit },
      {
        image: Buffer.from(await image.arrayBuffer()),
        sound: Buffer.from(await sound.arrayBuffer()),
      },
      user.id,
      username,
      request.signal,
    );
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}
