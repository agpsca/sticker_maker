import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import ffmpegPath from 'ffmpeg-static';
import sharp from 'sharp';
import { renderStickerVideo } from '../lib/server/sticker-video.ts';

function ffmpeg(args: string[], input?: Buffer): { status: number | null; stderr: string } {
  const result = spawnSync(ffmpegPath as string, ['-hide_banner', ...args], {
    encoding: 'utf8',
    timeout: 30_000,
    input,
  });
  return { status: result.status, stderr: result.stderr };
}

function animatedSticker(): Buffer {
  const result = spawnSync(ffmpegPath as string, [
    '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'testsrc=size=64x64:rate=10:duration=1',
    '-c:v', 'libwebp_anim', '-loop', '0', '-f', 'webp', 'pipe:1',
  ], { encoding: 'buffer', timeout: 30_000, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(result.status, 0, 'não foi possível gerar o WebP animado de teste');
  return result.stdout;
}

function staticSticker(): Promise<Buffer> {
  return sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 200, g: 30, b: 30, alpha: 0.5 } } })
    .webp()
    .toBuffer();
}

function sound(seconds: number): Buffer {
  const result = spawnSync(ffmpegPath as string, [
    '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', `sine=frequency=440:duration=${seconds}`,
    '-c:a', 'libopus', '-b:a', '64k', '-f', 'ogg', 'pipe:1',
  ], { encoding: 'buffer', timeout: 30_000, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(result.status, 0, 'não foi possível gerar o áudio Opus de teste');
  return result.stdout;
}

function isMp4(buffer: Buffer): boolean {
  // Caixa ftyp nos bytes 4..8 de todo MP4 válido.
  return buffer.length > 12 && buffer.toString('ascii', 4, 8) === 'ftyp';
}

/** Lê a duração que o container declara, em segundos. */
function durationSeconds(video: Buffer): number {
  const probe = ffmpeg(['-i', 'pipe:0', '-f', 'null', '-'], video);
  const match = probe.stderr.match(/Duration: (\d+):(\d+):(\d+\.\d+)/);
  assert.ok(match, `não foi possível ler a duração: ${probe.stderr}`);
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

test('monta MP4 com vídeo e áudio a partir de figurinha animada', async () => {
  const video = await renderStickerVideo(animatedSticker(), sound(1));
  assert.ok(isMp4(video), 'a saída não é um MP4');

  const probe = ffmpeg(['-i', 'pipe:0', '-f', 'null', '-'], video);
  assert.equal(probe.status, 0, `o MP4 gerado não decodifica: ${probe.stderr}`);
  assert.match(probe.stderr, /Stream #0:0.*Video: h264/, 'o MP4 não tem faixa de vídeo H.264');
  assert.match(probe.stderr, /Stream #0:1.*Audio: aac/, 'o MP4 não tem faixa de áudio AAC');
});

test('monta MP4 a partir de figurinha estática, repetindo o quadro durante o áudio', async () => {
  const video = await renderStickerVideo(await staticSticker(), sound(2));
  assert.ok(isMp4(video), 'a saída não é um MP4');
  assert.ok(video.length > 1024, 'o MP4 saiu pequeno demais para conter dois segundos');
});

test('não estica o vídeo além do áudio na duração máxima da figurinha', async () => {
  // O `loop` gera quadros sem fim: sem o `-t` o `-shortest` transbordava quase dois segundos.
  const video = await renderStickerVideo(await staticSticker(), sound(10));
  const duration = durationSeconds(video);
  assert.ok(
    Math.abs(duration - 10) < 0.3,
    `a duração ficou em ${duration}s em vez dos 10s do áudio`,
  );
});

test('rejeita imagem corrompida em vez de produzir vídeo vazio', async () => {
  await assert.rejects(() => renderStickerVideo(Buffer.from('não é uma imagem'), sound(1)));
});
