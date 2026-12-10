import test from 'node:test';
import assert from 'node:assert/strict';
import { isMediaContent, parseCookies, safeFileName } from '../lib.mjs';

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

test('lê o identificador anônimo e ignora cookies malformados', () => {
  assert.deepEqual(parseCookies('fig_visitor=abc; ruim=%E0%A4%A; tema=escuro'), { fig_visitor: 'abc', tema: 'escuro' });
});
