import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { apiError, rateLimitError } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { getAuthContext } from '@/lib/server/auth';
import { stickerShareSource, StickerServiceError } from '@/lib/server/stickers';
import { renderStickerVideo, StickerVideoError } from '@/lib/server/sticker-video';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Nome de arquivo previsível para a folha de compartilhamento do sistema. */
function fileName(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `${slug || 'figurinha'}.mp4`;
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError(404, 'Figurinha não encontrada.');

  try {
    const { user, admin } = await getAuthContext();
    // A renderização custa CPU, então o limite é mais apertado que o da galeria.
    await enforceRateLimit({
      scope: user ? 'video:user' : 'video:anon',
      identity: user?.id || 'anonimo',
      limit: user ? 60 : 15,
      windowSeconds: 3600,
    });

    const source = await stickerShareSource(id, user?.id || null, admin);
    const video = await renderStickerVideo(source.image, source.sound, request.signal);

    return new NextResponse(new Uint8Array(video), {
      status: 200,
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': String(video.length),
        'Content-Disposition': `attachment; filename="${fileName(source.name)}"`,
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (error) {
    const limited = rateLimitError(error);
    if (limited) return limited;
    if (error instanceof StickerServiceError) return apiError(error.status, error.message, error.code);
    if (error instanceof StickerVideoError) return apiError(502, error.message, 'VIDEO_RENDER_ERROR');
    console.error(error);
    return apiError(500, 'Erro interno do servidor.');
  }
}
