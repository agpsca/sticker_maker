import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import { parseBuffer } from 'music-metadata';
import sharp from 'sharp';

// O H.264 não tem canal alfa: o fundo transparente da figurinha vira esta cor no vídeo.
const BACKGROUND = { r: 255, g: 255, b: 255 };
const SIDE = 512;
const OUTPUT_FPS = 15;
const DEFAULT_FRAME_DELAY_MS = 100;
const FFMPEG_TIMEOUT_MS = 20_000;

export class StickerVideoError extends Error {}

interface DecodedFrames {
  raw: Buffer;
  frames: number;
  fps: number;
}

/**
 * O ffmpeg empacotado não decodifica WebP animado (erro "Invalid data found"),
 * então o sharp extrai os quadros e o ffmpeg recebe rawvideo rgb24.
 */
async function decodeFrames(image: Buffer): Promise<DecodedFrames> {
  const pipeline = sharp(image, { animated: true, limitInputPixels: 33_554_432 });
  const metadata = await pipeline.metadata();
  const frames = metadata.pages || 1;

  // O sharp empilha os quadros verticalmente, que é exatamente o layout sequencial do rawvideo.
  // Com `animated: true` o resize opera por página, então a altura pedida é a de um quadro.
  const { data, info } = await pipeline
    .resize(SIDE, SIDE, { fit: 'contain', background: BACKGROUND })
    .flatten({ background: BACKGROUND })
    .raw()
    .toBuffer({ resolveWithObject: true });

  if (info.channels !== 3) throw new StickerVideoError('O quadro decodificado não está em três canais.');
  if (data.length !== SIDE * SIDE * 3 * frames) throw new StickerVideoError('O tamanho dos quadros decodificados é inesperado.');

  const delays = metadata.delay?.filter((value) => value > 0) || [];
  const averageDelay = delays.length
    ? delays.reduce((total, value) => total + value, 0) / delays.length
    : DEFAULT_FRAME_DELAY_MS;

  return { raw: data, frames, fps: frames > 1 ? Math.min(50, Math.max(1, 1000 / averageDelay)) : 1 };
}

function runFfmpeg(rawFrames: Buffer, args: string[], signal?: AbortSignal): Promise<void> {
  const binary = ffmpegPath;
  if (!binary) throw new StickerVideoError('O conversor de vídeo não está disponível no servidor.');

  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { shell: false, stdio: ['pipe', 'ignore', 'pipe'] });
    let stderr = '';
    const timeout = setTimeout(() => child.kill('SIGKILL'), FFMPEG_TIMEOUT_MS);
    const abort = () => child.kill('SIGKILL');
    signal?.addEventListener('abort', abort, { once: true });
    const finish = (settle: () => void) => {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
      settle();
    };

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 4096) stderr += chunk.toString('utf8', 0, 4096 - stderr.length);
    });
    child.once('error', (error) => finish(() => reject(error)));
    child.once('close', (code) => finish(() => {
      if (code === 0) return resolve();
      console.error(JSON.stringify({ event: 'sticker_video_ffmpeg_failed', code, stderr: stderr.slice(0, 500) }));
      reject(new StickerVideoError('Não foi possível montar o vídeo da figurinha.'));
    }));
    child.stdin.on('error', () => undefined);
    child.stdin.end(rawFrames);
  });
}

/**
 * Monta um MP4 (H.264 + AAC) a partir do WebP e do Opus já armazenados.
 * O WhatsApp não aceita áudio em figurinha de terceiros, então o compartilhamento usa vídeo.
 */
export async function renderStickerVideo(
  image: Buffer,
  sound: Buffer,
  signal?: AbortSignal,
): Promise<Buffer> {
  const { raw, frames, fps } = await decodeFrames(image);

  // O `loop` gera quadros sem fim e o `-shortest` sozinho transborda ao esvaziar o buffer do
  // encoder, então a saída é limitada pela duração real do áudio, não pela registrada no banco.
  const metadata = await parseBuffer(sound, { mimeType: 'audio/ogg' }, { duration: true });
  const seconds = metadata.format.duration;
  if (!seconds || seconds <= 0) throw new StickerVideoError('Não foi possível medir a duração do áudio.');

  const directory = await mkdtemp(join(tmpdir(), 'sticker-video-'));
  const soundPath = join(directory, 'sound.ogg');
  const outputPath = join(directory, 'sticker.mp4');

  try {
    await writeFile(soundPath, sound);
    await runFfmpeg(raw, [
      '-nostdin', '-hide_banner', '-loglevel', 'error',
      '-protocol_whitelist', 'file,pipe',
      '-threads', '1', '-filter_threads', '1',
      '-f', 'rawvideo', '-pix_fmt', 'rgb24',
      '-s', `${SIDE}x${SIDE}`, '-framerate', fps.toFixed(3),
      '-i', 'pipe:0',
      '-i', soundPath,
      '-filter_complex', `[0:v]loop=loop=-1:size=${frames}:start=0,fps=${OUTPUT_FPS},format=yuv420p[v]`,
      '-map', '[v]', '-map', '1:a:0',
      '-map_metadata', '-1', '-map_chapters', '-1',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26',
      '-profile:v', 'baseline', '-level', '3.1',
      '-c:a', 'aac', '-b:a', '96k', '-ac', '1', '-ar', '44100',
      '-shortest', '-t', seconds.toFixed(3), '-movflags', '+faststart',
      '-f', 'mp4', '-y', outputPath,
    ], signal);
    return await readFile(outputPath);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
