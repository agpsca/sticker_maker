import assert from 'node:assert/strict';
import test from 'node:test';
import { isValidVisitorId } from '../lib/server/http.ts';
import { isMediaContent, safeFileName } from '../lib/server/media.ts';

test('limpa nomes de arquivos enviados', () => {
  assert.equal(safeFileName('../../vídeo teste.mp4'), 'video_teste.mp4');
  assert.equal(safeFileName(''), 'arquivo');
});

test('valida a assinatura real dos arquivos de mídia', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const webm = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);
  const mp4 = Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);

  assert.equal(isMediaContent(png, 'image/png'), true);
  assert.equal(isMediaContent(webm, 'video/webm'), true);
  assert.equal(isMediaContent(mp4, 'video/mp4'), true);
  assert.equal(isMediaContent(Buffer.from('<script>'), 'image/png'), false);
  assert.equal(isMediaContent(png, 'image/jpeg'), false);
});

test('valida o identificador anônimo', () => {
  assert.equal(isValidVisitorId('3b241101-e2bb-4255-8caf-4136c566a962'), true);
  assert.equal(isValidVisitorId('abc'), false);
  assert.equal(isValidVisitorId(undefined), false);
});
