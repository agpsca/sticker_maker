import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { batchIds, batchUploads } from '../lib/server/sticker-batch.ts';
import { POST, DELETE } from '../app/api/admin/stickers/batch/route.ts';

test('lote rejeita UUID inválido, duplicado ou lista vazia antes de excluir', () => {
  const id = '2a17c49e-5f36-4d67-b8f1-9cbf750cf752';
  assert.deepEqual(batchIds({ ids: [id] }), [id]);
  for (const ids of [[], [id, '*'], [id, id.toUpperCase()], Array(31).fill(id)]) assert.throws(() => batchIds({ ids }));
});
test('lote associa os arquivos por posição e rejeita par incompleto', () => {
  const form = new FormData();
  for (const n of ['a','b']) {
    form.append('name', n); form.append('image', new File(['i'], `${n}.webp`)); form.append('sound', new File(['s'], `${n}.ogg`));
  }
  assert.deepEqual(batchUploads(form).map(x => [x.name,x.image.name,x.sound.name]), [['a','a.webp','a.ogg'],['b','b.webp','b.ogg']]);
  form.append('name','sem arquivos'); assert.throws(() => batchUploads(form));
});
test('operações em lote não aceitam requisição sem origem', async () => {
  for (const [method, handler] of [['POST', POST], ['DELETE', DELETE]] as const) {
    const res = await handler(new NextRequest('http://localhost/api/admin/stickers/batch',{ method }));
    assert.equal(res.status,403);
  }
});
