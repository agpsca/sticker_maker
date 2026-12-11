import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { isValidVisitorId } from '../lib/server/http.ts';
import { validateStickerImage, validateStickerSound } from '../lib/server/sticker-media.ts';

test('aceita uma figurinha WebP estática de 512 por 512', async () => {
  const image = await sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: '#28c864cc',
    },
  }).webp({ quality: 70 }).toBuffer();

  assert.deepEqual(await validateStickerImage(image), { isAnimated: false });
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

test('rejeita conteúdo que não seja áudio Opus', async () => {
  await assert.rejects(validateStickerSound(Buffer.from('arquivo inválido')), /Opus/);
});

test('valida o identificador anônimo', () => {
  assert.equal(isValidVisitorId('3b241101-e2bb-4255-8caf-4136c566a962'), true);
  assert.equal(isValidVisitorId('abc'), false);
  assert.equal(isValidVisitorId(undefined), false);
});
