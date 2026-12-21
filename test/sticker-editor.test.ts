import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import {
  resolveImagePlacement,
  validateAudioEdit,
  validateImageEdit,
  type StickerImageEdit,
} from '../lib/sticker-edits.ts';
import { prepareStickerImage, prepareStickerSound } from '../lib/server/sticker-conversion.ts';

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
    output.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * index / sampleRate) * 8000), 44 + index * 2);
  }
  return output;
}

const imageEdit: StickerImageEdit = {
  zoom: 1,
  positionX: 0,
  positionY: 0,
  background: 'solid',
  backgroundColor: '#1255cc',
};

test('valida limites dos ajustes de imagem e áudio', () => {
  assert.throws(() => validateImageEdit({ ...imageEdit, zoom: 3.01 }), /zoom/i);
  assert.throws(() => validateImageEdit({ ...imageEdit, backgroundColor: 'blue' }), /hexadecimal/i);
  assert.throws(
    () => validateAudioEdit({ startMs: 0, endMs: 10_001, volume: 1 }),
    /10 segundos/,
  );
  assert.throws(
    () => validateAudioEdit({ startMs: 100, endMs: 500, volume: 1.1 }),
    /volume/i,
  );
  assert.throws(
    () => validateAudioEdit({ startMs: 900, endMs: 1_100, volume: 1 }, 1_000),
    /duração/,
  );
});

test('calcula recorte quadrado com zoom e reposicionamento', () => {
  assert.deepEqual(resolveImagePlacement(800, 400, imageEdit), {
    width: 1024,
    height: 512,
    left: -256,
    top: 0,
  });
  assert.deepEqual(resolveImagePlacement(800, 400, { ...imageEdit, zoom: 2, positionX: 1 }), {
    width: 2048,
    height: 1024,
    left: 0,
    top: -256,
  });
});

test('gera WebP editado em 512 por 512 com fundo sólido', async () => {
  const source = await sharp({
    create: { width: 800, height: 400, channels: 4, background: '#00000000' },
  }).png().toBuffer();
  const result = await prepareStickerImage(source, imageEdit);
  const { data, info } = await sharp(result.contents).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(result.converted, true);
  assert.equal(result.isAnimated, false);
  assert.equal(info.width, 512);
  assert.equal(info.height, 512);
  assert.ok(result.contents.length <= 100 * 1024);
  assert.ok(data[2] > 150, 'o canal azul do fundo sólido deve permanecer visível');
  assert.equal(data[3], 255);
});

test('rejeita recorte com intermediário de pixels excessivo', async () => {
  const source = await sharp({
    create: { width: 4096, height: 1, channels: 3, background: '#ff0000' },
  }).png().toBuffer();
  await assert.rejects(
    prepareStickerImage(source, imageEdit),
    /recorte grande demais/,
  );
});

test('FFmpeg aplica o trecho de áudio validado', async () => {
  const result = await prepareStickerSound(wav(2), { startMs: 500, endMs: 1_250, volume: 0.5 });
  assert.equal(result.converted, true);
  assert.ok(result.durationMs >= 700 && result.durationMs <= 800, `duração recebida: ${result.durationMs} ms`);
});
