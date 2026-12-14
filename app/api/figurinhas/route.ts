import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { MAX_FORM_UPLOAD_BYTES } from '@/lib/constants';
import { apiError, rejectInvalidOrigin } from '@/lib/server/http';
import { getAuthContext } from '@/lib/server/auth';
import { createSticker, listStickers, StickerServiceError } from '@/lib/server/stickers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function serverError(error: unknown): NextResponse {
  if (error instanceof StickerServiceError) return apiError(error.status, error.message, error.code);
  console.error(error);
  const message = error instanceof Error && (error.message.includes('configuração') || error.message.includes('variável de ambiente'))
    ? error.message
    : 'Erro interno do servidor.';
  return apiError(message === 'Erro interno do servidor.' ? 500 : 503, message);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const { user, admin } = await getAuthContext();
    const items = await listStickers(user?.id || null, admin, request.nextUrl.searchParams.get('q') || '');
    return NextResponse.json({ itens: items });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  const announcedSize = Number(request.headers.get('content-length') || 0);
  if (Number.isFinite(announcedSize) && announcedSize > MAX_FORM_UPLOAD_BYTES) return apiError(413, 'A figurinha e o som ultrapassam o limite permitido.');

  try {
    const { user, username } = await getAuthContext();
    if (!user) return apiError(401, 'Entre na sua conta para publicar.', 'AUTH_REQUIRED');
    if (!username) return apiError(403, 'Sua conta ainda não possui um nome de usuário.', 'PROFILE_REQUIRED');
    const form = await request.formData();
    const image = form.get('image');
    const sound = form.get('sound');
    if (!(image instanceof File) || !(sound instanceof File)) return apiError(400, 'Envie uma figurinha WebP e um som Opus.');

    const item = await createSticker(
      { name: form.get('name') },
      {
        image: Buffer.from(await image.arrayBuffer()),
        sound: Buffer.from(await sound.arrayBuffer()),
        imageName: image.name,
        soundName: sound.name,
      },
      user.id,
      username,
    );
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}
