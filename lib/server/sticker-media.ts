import sharp from 'sharp';
import { parseBuffer } from 'music-metadata';
import {
  MAX_ANIMATED_STICKER_BYTES,
  MAX_SOUND_BYTES,
  MAX_SOUND_DURATION_MS,
  MAX_STATIC_STICKER_BYTES,
} from '@/lib/constants';

export interface StickerImageMetadata {
  isAnimated: boolean;
}

export interface StickerSoundMetadata {
  durationMs: number;
}

export async function validateStickerImage(contents: Buffer): Promise<StickerImageMetadata> {
  if (contents.length === 0) throw new Error('O arquivo WebP está vazio.');
  if (contents.length > MAX_ANIMATED_STICKER_BYTES) throw new Error('A figurinha deve ter no máximo 500 KB.');

  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    metadata = await sharp(contents, { animated: true }).metadata();
  } catch {
    throw new Error('O arquivo não é uma imagem WebP válida.');
  }

  if (metadata.format !== 'webp') throw new Error('A figurinha deve estar no formato WebP.');
  const frameHeight = metadata.pageHeight || metadata.height;
  if (metadata.width !== 512 || frameHeight !== 512) {
    throw new Error('A figurinha deve ter exatamente 512 × 512 pixels.');
  }

  const isAnimated = Number(metadata.pages || 1) > 1;
  if (!isAnimated && contents.length > MAX_STATIC_STICKER_BYTES) {
    throw new Error('Uma figurinha estática deve ter no máximo 100 KB.');
  }

  if (isAnimated) {
    const delays = metadata.delay || [];
    if (!delays.length || delays.length !== metadata.pages) {
      throw new Error('Não foi possível determinar a duração da animação.');
    }
    if (delays.some((delay) => delay < 8)) {
      throw new Error('Cada quadro da animação deve durar pelo menos 8 ms.');
    }
    if (delays.reduce((total, delay) => total + delay, 0) > MAX_SOUND_DURATION_MS) {
      throw new Error('A animação deve durar no máximo 10 segundos.');
    }
  }

  return { isAnimated };
}

export async function validateStickerSound(contents: Buffer): Promise<StickerSoundMetadata> {
  if (contents.length === 0) throw new Error('O arquivo Opus está vazio.');
  if (contents.length > MAX_SOUND_BYTES) throw new Error('O som deve ter no máximo 1 MB.');
  if (contents.length < 64 || contents.toString('ascii', 0, 4) !== 'OggS') {
    throw new Error('O som deve ser um arquivo Opus em contêiner Ogg.');
  }

  try {
    const metadata = await parseBuffer(
      contents,
      { mimeType: 'audio/ogg', size: contents.length },
      { duration: true, skipCovers: true },
    );
    const container = metadata.format.container || '';
    const codec = metadata.format.codec || '';
    if (!/ogg/i.test(container) || !/opus/i.test(codec)) {
      throw new Error('O som deve usar o codec Opus em contêiner Ogg.');
    }

    const duration = metadata.format.duration;
    if (!duration || !Number.isFinite(duration) || duration <= 0) {
      throw new Error('Não foi possível determinar a duração do som.');
    }
    const durationMs = Math.round(duration * 1000);
    if (durationMs > MAX_SOUND_DURATION_MS) throw new Error('O som deve durar no máximo 10 segundos.');
    return { durationMs };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('O som')) throw error;
    throw new Error('O arquivo não é um áudio Opus válido.');
  }
}
