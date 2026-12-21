import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import { parseBuffer } from 'music-metadata';
import sharp from 'sharp';
import {
  MAX_ANIMATED_STICKER_BYTES,
  MAX_SOUND_DURATION_MS,
  MAX_SOURCE_IMAGE_BYTES,
  MAX_SOURCE_SOUND_BYTES,
  MAX_STATIC_STICKER_BYTES,
} from '@/lib/constants';
import { validateStickerImage, validateStickerSound } from '@/lib/server/sticker-media';

const IMAGE_FORMATS = new Set(['jpeg', 'png', 'webp', 'gif']);
const IMAGE_QUALITY_STEPS = [80, 60, 40, 25];
const MAX_IMAGE_SIDE = 4096;
const MAX_IMAGE_PIXELS = 16_777_216;
const MAX_ANIMATION_PIXELS = 33_554_432;
const MAX_ANIMATION_FRAMES = 100;
const FFMPEG_TIMEOUT_MS = 15_000;
let audioConversionActive = false;

export class StickerConversionBusyError extends Error {}

export interface PreparedStickerImage {
  contents: Buffer;
  isAnimated: boolean;
  converted: boolean;
}

export interface PreparedStickerSound {
  contents: Buffer;
  durationMs: number;
  converted: boolean;
}

function conversionError(message: string): Error {
  return new Error(message);
}

export async function prepareStickerImage(contents: Buffer): Promise<PreparedStickerImage> {
  if (contents.length === 0) throw conversionError('O arquivo de imagem está vazio.');
  if (contents.length > MAX_SOURCE_IMAGE_BYTES) throw conversionError('A imagem de origem deve ter no máximo 3 MB.');

  try {
    const valid = await validateStickerImage(contents);
    return { contents, isAnimated: valid.isAnimated, converted: false };
  } catch {
    // Arquivos comuns seguem para a conversão; a saída ainda passa pelo validador canônico.
  }

  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    metadata = await sharp(contents, {
      animated: true,
      failOn: 'warning',
      limitInputPixels: MAX_ANIMATION_PIXELS,
    }).metadata();
  } catch {
    throw conversionError('A imagem está corrompida ou usa um formato incompatível.');
  }

  if (!metadata.format || !IMAGE_FORMATS.has(metadata.format)) {
    throw conversionError('Use uma imagem JPEG, PNG, WebP ou GIF.');
  }
  const pages = Number(metadata.pages || 1);
  const frameHeight = Number(metadata.pageHeight || metadata.height || 0);
  const width = Number(metadata.width || 0);
  if (!width || !frameHeight || width > MAX_IMAGE_SIDE || frameHeight > MAX_IMAGE_SIDE) {
    throw conversionError('A imagem deve ter no máximo 4096 × 4096 pixels.');
  }
  const isAnimated = pages > 1;
  const decodedPixels = width * frameHeight * pages;
  if ((!isAnimated && decodedPixels > MAX_IMAGE_PIXELS) || (isAnimated && decodedPixels > MAX_ANIMATION_PIXELS)) {
    throw conversionError('A imagem exige pixels demais para uma conversão segura.');
  }
  if (pages > MAX_ANIMATION_FRAMES) throw conversionError('A animação deve ter no máximo 100 quadros.');

  const delays = metadata.delay || [];
  if (isAnimated) {
    if (delays.length !== pages) throw conversionError('Não foi possível determinar o tempo dos quadros da animação.');
    if (delays.some((delay) => delay < 8)) throw conversionError('Cada quadro da animação deve durar pelo menos 8 ms.');
    if (delays.reduce((total, delay) => total + delay, 0) > MAX_SOUND_DURATION_MS) {
      throw conversionError('A animação deve durar no máximo 10 segundos.');
    }
  }

  for (const quality of IMAGE_QUALITY_STEPS) {
    try {
      const pipeline = sharp(contents, {
        animated: isAnimated,
        failOn: 'warning',
        limitInputPixels: isAnimated ? MAX_ANIMATION_PIXELS : MAX_IMAGE_PIXELS,
      });
      if (!isAnimated) pipeline.rotate();
      const output = await pipeline
        .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .webp({
          quality,
          alphaQuality: quality,
          effort: 5,
          loop: metadata.loop ?? 0,
          ...(isAnimated ? { delay: delays } : {}),
        })
        .toBuffer();
      const maximum = isAnimated ? MAX_ANIMATED_STICKER_BYTES : MAX_STATIC_STICKER_BYTES;
      if (output.length > maximum) continue;
      const valid = await validateStickerImage(output);
      return { contents: output, isAnimated: valid.isAnimated, converted: true };
    } catch {
      // Tenta outra qualidade antes de informar que a conversão não cabe no limite.
    }
  }

  throw conversionError(isAnimated
    ? 'A animação não coube no limite de 500 KB sem remover quadros.'
    : 'A imagem não coube no limite de 100 KB.');
}

async function inspectSourceSound(contents: Buffer): Promise<void> {
  try {
    const metadata = await parseBuffer(contents, undefined, { duration: true, skipCovers: true });
    const duration = metadata.format.duration;
    const channels = metadata.format.numberOfChannels;
    const sampleRate = metadata.format.sampleRate;
    if (!duration || !Number.isFinite(duration) || duration <= 0) throw new Error();
    if (duration * 1000 > MAX_SOUND_DURATION_MS) throw conversionError('O som deve durar no máximo 10 segundos.');
    if (channels && channels > 2) throw conversionError('O som deve ter no máximo dois canais.');
    if (sampleRate && sampleRate > 96_000) throw conversionError('O som deve usar frequência de até 96 kHz.');
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('O som')) throw error;
    throw conversionError('O áudio está corrompido ou usa um formato incompatível.');
  }
}

function runFfmpeg(inputPath: string, outputPath: string, signal?: AbortSignal): Promise<void> {
  const binary = ffmpegPath;
  if (!binary) throw new Error('O conversor de áudio não está disponível no servidor.');
  const args = [
    '-nostdin', '-hide_banner', '-loglevel', 'error',
    '-protocol_whitelist', 'file',
    '-probesize', '1000000', '-analyzeduration', '1000000',
    '-i', inputPath,
    '-map', '0:a:0', '-vn', '-sn', '-dn',
    '-threads', '1', '-filter_threads', '1',
    '-map_metadata', '-1', '-map_chapters', '-1',
    '-ac', '1', '-ar', '48000',
    '-c:a', 'libopus', '-b:a', '64k', '-vbr', 'on',
    '-compression_level', '5', '-application', 'audio',
    '-f', 'ogg', '-y', outputPath,
  ];

  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { shell: false, stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    const timeout = setTimeout(() => child.kill('SIGKILL'), FFMPEG_TIMEOUT_MS);
    const abort = () => child.kill('SIGKILL');
    signal?.addEventListener('abort', abort, { once: true });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 4096) stderr += chunk.toString('utf8', 0, 4096 - stderr.length);
    });
    child.once('error', (error) => {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
      reject(error);
    });
    child.once('close', (code) => {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
      if (signal?.aborted) return reject(new DOMException('A conversão foi cancelada.', 'AbortError'));
      if (code === 0) return resolve();
      reject(new Error(stderr || 'O FFmpeg não conseguiu converter o áudio.'));
    });
  });
}

export async function prepareStickerSound(contents: Buffer, signal?: AbortSignal): Promise<PreparedStickerSound> {
  if (contents.length === 0) throw conversionError('O arquivo de áudio está vazio.');
  if (contents.length > MAX_SOURCE_SOUND_BYTES) throw conversionError('O áudio de origem deve ter no máximo 3 MB.');

  try {
    const valid = await validateStickerSound(contents);
    return { contents, durationMs: valid.durationMs, converted: false };
  } catch {
    // Outros formatos de áudio seguem para o FFmpeg.
  }

  await inspectSourceSound(contents);
  if (audioConversionActive) throw new StickerConversionBusyError('O conversor de áudio está ocupado. Tente novamente em instantes.');
  audioConversionActive = true;
  const directory = await mkdtemp(join(tmpdir(), 'sticker-audio-'));
  const inputPath = join(directory, 'source');
  const outputPath = join(directory, 'sound.opus');
  try {
    await writeFile(inputPath, contents, { flag: 'wx' });
    await runFfmpeg(inputPath, outputPath, signal);
    const output = await readFile(outputPath);
    const valid = await validateStickerSound(output);
    return { contents: output, durationMs: valid.durationMs, converted: true };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    if (error instanceof Error && error.message.startsWith('O som')) throw error;
    throw conversionError('Não foi possível converter esse áudio para Opus.');
  } finally {
    audioConversionActive = false;
    await rm(directory, { recursive: true, force: true });
  }
}
