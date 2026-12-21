import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { prepareStickerImage, prepareStickerSound } from '../lib/server/sticker-conversion.ts';
import { validateStickerImage, validateStickerSound } from '../lib/server/sticker-media.ts';

function wav(durationSeconds: number): Buffer {
  const sampleRate = 48_000;
  const samples = Math.floor(sampleRate * durationSeconds);
  const dataSize = samples * 2;
  const output = Buffer.alloc(44 + dataSize);
  output.write('RIFF', 0);
  output.writeUInt32LE(36 + dataSize, 4);
  output.write('WAVEfmt ', 8);
  output.writeUInt32LE(16, 16);
  output.writeUInt16LE(1, 20);
  output.writeUInt16LE(1, 22);
  output.writeUInt32LE(sampleRate, 24);
  output.writeUInt32LE(sampleRate * 2, 28);
  output.writeUInt16LE(2, 32);
  output.writeUInt16LE(16, 34);
  output.write('data', 36);
  output.writeUInt32LE(dataSize, 40);
  for (let index = 0; index < samples; index += 1) {
    output.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * index / sampleRate) * 4000), 44 + index * 2);
  }
  return output;
}

async function compliantWebp(): Promise<Buffer> {
  return sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: '#28c864cc',
    },
  }).webp({ quality: 70 }).toBuffer();
}

test('aceita uma figurinha WebP estática de 512 por 512', async () => {
  assert.deepEqual(await validateStickerImage(await compliantWebp()), { isAnimated: false });
});

test('preserva um WebP que já atende aos limites', async () => {
  const source = await compliantWebp();
  const result = await prepareStickerImage(source);
  assert.equal(result.converted, false);
  assert.equal(result.contents, source);
});

test('converte PNG para WebP 512 por 512', async () => {
  const source = await sharp({
    create: { width: 800, height: 400, channels: 3, background: '#336699' },
  }).png().toBuffer();
  const result = await prepareStickerImage(source);
  const metadata = await sharp(result.contents).metadata();
  assert.equal(result.converted, true);
  assert.equal(metadata.format, 'webp');
  assert.equal(metadata.width, 512);
  assert.equal(metadata.height, 512);
  assert.ok(result.contents.length <= 100 * 1024);
});

test('rejeita uma figurinha com dimensões incompatíveis', async () => {
  const image = await sharp({
    create: {
      width: 256,
      height: 256,
      channels: 4,
      background: '#00000000',
    },
  }).webp().toBuffer();

  await assert.rejects(validateStickerImage(image), /512 × 512/);
});

test('rejeita SVG na conversão de imagem', async () => {
  await assert.rejects(
    prepareStickerImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>')),
    /JPEG, PNG, WebP ou GIF/,
  );
});

test('rejeita conteúdo que não seja áudio Opus', async () => {
  await assert.rejects(validateStickerSound(Buffer.from('arquivo inválido')), /Opus/);
});

test('converte WAV curto para Ogg Opus', async () => {
  const result = await prepareStickerSound(wav(0.25));
  assert.equal(result.converted, true);
  assert.equal(result.contents.toString('ascii', 0, 4), 'OggS');
  assert.ok(result.durationMs > 0 && result.durationMs <= 10_000);
  await validateStickerSound(result.contents);
});

test('rejeita áudio com mais de dez segundos antes da conversão', async () => {
  await assert.rejects(prepareStickerSound(wav(10.1)), /10 segundos/);
});
