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
  MAX_SOURCE_SOUND_DURATION_MS,
  MAX_STATIC_STICKER_BYTES,
} from '@/lib/constants';
import {
  resolveImagePlacement,
  StickerEditValidationError,
  validateAudioEdit,
  validateImageEdit,
  type StickerAudioEdit,
  type StickerImageEdit,
} from '@/lib/sticker-edits';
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

function solidBackground(color: string): { r: number; g: number; b: number; alpha: number } {
  const value = Number.parseInt(color.slice(1), 16);
  return { r: value >> 16, g: (value >> 8) & 255, b: value & 255, alpha: 1 };
}

async function editedStaticImage(contents: Buffer, edit: StickerImageEdit): Promise<Buffer> {
  const oriented = await sharp(contents, {
    failOn: 'warning',
    limitInputPixels: MAX_IMAGE_PIXELS,
  }).rotate().toBuffer();
  const metadata = await sharp(oriented, { limitInputPixels: MAX_IMAGE_PIXELS }).metadata();
  const width = Number(metadata.width || 0);
  const height = Number(metadata.height || 0);
  const placement = resolveImagePlacement(width, height, edit);
  if (placement.width * placement.height > MAX_IMAGE_PIXELS) {
    throw new StickerEditValidationError('O formato da imagem e o zoom geram um recorte grande demais.');
  }
  const cropped = await sharp(oriented, { limitInputPixels: MAX_IMAGE_PIXELS })
    .resize(placement.width, placement.height, { fit: 'fill' })
    .extract({
      left: -placement.left,
      top: -placement.top,
      width: 512,
      height: 512,
    })
    .toBuffer();
  const background = edit.background === 'solid'
    ? solidBackground(edit.backgroundColor)
    : { r: 0, g: 0, b: 0, alpha: 0 };
  return sharp({
    create: { width: 512, height: 512, channels: 4, background },
  }).composite([{ input: cropped, left: 0, top: 0 }]).png().toBuffer();
}

export async function prepareStickerImage(
  contents: Buffer,
  requestedEdit?: StickerImageEdit,
): Promise<PreparedStickerImage> {
  if (contents.length === 0) throw conversionError('O arquivo de imagem está vazio.');
  if (contents.length > MAX_SOURCE_IMAGE_BYTES) throw conversionError('A imagem de origem deve ter no máximo 3 MB.');

  const edit = requestedEdit ? validateImageEdit(requestedEdit) : undefined;
  try {
    const valid = await validateStickerImage(contents);
    if (!edit || valid.isAnimated) {
      return { contents, isAnimated: valid.isAnimated, converted: false };
    }
  } catch {
    // Outros arquivos aceitos seguem para a conversão e passam pelo validador canônico na saída.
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

  let staticEditedSource: Buffer | undefined;
  if (!isAnimated && edit) {
    try {
      staticEditedSource = await editedStaticImage(contents, edit);
    } catch (error) {
      if (error instanceof StickerEditValidationError) throw error;
      throw conversionError('Não foi possível aplicar o recorte à imagem.');
    }
  }

  for (const quality of IMAGE_QUALITY_STEPS) {
    try {
      const pipeline = sharp(staticEditedSource || contents, {
        animated: isAnimated,
        failOn: 'warning',
        limitInputPixels: isAnimated ? MAX_ANIMATION_PIXELS : MAX_IMAGE_PIXELS,
      });
      if (!isAnimated && !staticEditedSource) pipeline.rotate();
      if (!staticEditedSource) {
        pipeline.resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } });
      }
      const output = await pipeline.webp({
        quality,
        alphaQuality: quality,
        effort: 5,
        loop: metadata.loop ?? 0,
        ...(isAnimated ? { delay: delays } : {}),
      }).toBuffer();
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

interface SourceSoundMetadata {
  durationMs: number;
}

async function inspectSourceSound(contents: Buffer): Promise<SourceSoundMetadata> {
  try {
    const metadata = await parseBuffer(contents, undefined, { duration: true, skipCovers: true });
    const duration = metadata.format.duration;
    const channels = metadata.format.numberOfChannels;
    const sampleRate = metadata.format.sampleRate;
    if (!duration || !Number.isFinite(duration) || duration <= 0) throw new Error();
    const durationMs = Math.round(duration * 1000);
    if (durationMs > MAX_SOURCE_SOUND_DURATION_MS) throw conversionError('O áudio de origem deve durar no máximo 5 minutos.');
    if (channels && channels > 2) throw conversionError('O som deve ter no máximo dois canais.');
    if (sampleRate && sampleRate > 96_000) throw conversionError('O som deve usar frequência de até 96 kHz.');
    return { durationMs };
  } catch (error) {
    if (error instanceof Error && (error.message.startsWith('O som') || error.message.startsWith('O áudio'))) throw error;
    throw conversionError('O áudio está corrompido ou usa um formato incompatível.');
  }
}

function runFfmpeg(
  inputPath: string,
  outputPath: string,
  edit: StickerAudioEdit | undefined,
  signal?: AbortSignal,
): Promise<void> {
  const binary = ffmpegPath;
  if (!binary) throw new Error('O conversor de áudio não está disponível no servidor.');
  const args = [
    '-nostdin', '-hide_banner', '-loglevel', 'error',
    '-protocol_whitelist', 'file',
    '-probesize', '1000000', '-analyzeduration', '1000000',
    ...(edit ? ['-ss', (edit.startMs / 1000).toFixed(3)] : []),
    '-i', inputPath,
    ...(edit ? ['-t', ((edit.endMs - edit.startMs) / 1000).toFixed(3)] : []),
    '-map', '0:a:0', '-vn', '-sn', '-dn',
    '-threads', '1', '-filter_threads', '1',
    '-map_metadata', '-1', '-map_chapters', '-1',
    ...(edit ? ['-af', `volume=${edit.volume.toFixed(3)}`] : []),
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

export async function prepareStickerSound(
  contents: Buffer,
  requestedEdit?: StickerAudioEdit,
  signal?: AbortSignal,
): Promise<PreparedStickerSound> {
  if (contents.length === 0) throw conversionError('O arquivo de áudio está vazio.');
  if (contents.length > MAX_SOURCE_SOUND_BYTES) throw conversionError('O áudio de origem deve ter no máximo 3 MB.');

  if (!requestedEdit) {
    try {
      const valid = await validateStickerSound(contents);
      return { contents, durationMs: valid.durationMs, converted: false };
    } catch {
      // Outros formatos de áudio seguem para o FFmpeg.
    }
  }

  const source = await inspectSourceSound(contents);
  const edit = requestedEdit
    ? validateAudioEdit(requestedEdit, source.durationMs)
    : undefined;
  if (!edit && source.durationMs > MAX_SOUND_DURATION_MS) {
    throw conversionError('O som deve durar no máximo 10 segundos.');
  }
  if (audioConversionActive) throw new StickerConversionBusyError('O conversor de áudio está ocupado. Tente novamente em instantes.');
  audioConversionActive = true;
  const directory = await mkdtemp(join(tmpdir(), 'sticker-audio-'));
  const inputPath = join(directory, 'source');
  const outputPath = join(directory, 'sound.opus');
  try {
    await writeFile(inputPath, contents, { flag: 'wx' });
    await runFfmpeg(inputPath, outputPath, edit, signal);
    const output = await readFile(outputPath);
    const valid = await validateStickerSound(output);
    return { contents: output, durationMs: valid.durationMs, converted: true };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    if (error instanceof StickerEditValidationError) throw error;
    if (error instanceof Error && (error.message.startsWith('O som') || error.message.startsWith('O áudio'))) throw error;
    throw conversionError('Não foi possível converter esse áudio para Opus.');
  } finally {
    audioConversionActive = false;
    await rm(directory, { recursive: true, force: true });
  }
}
