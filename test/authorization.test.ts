import assert from 'node:assert/strict';
import test from 'node:test';
import { canDeleteSticker } from '../lib/server/stickers.ts';

const ownerId = '2a17c49e-5f36-4d67-b8f1-9cbf750cf752';
const otherUserId = '14e27d89-b0a7-498d-831d-4120c117700a';

test('permite que o proprietário exclua a própria figurinha', () => {
  assert.equal(canDeleteSticker(ownerId, ownerId, false), true);
});

test('impede que outro usuário exclua a figurinha', () => {
  assert.equal(canDeleteSticker(ownerId, otherUserId, false), false);
});

test('permite que um administrador exclua qualquer figurinha', () => {
  assert.equal(canDeleteSticker(ownerId, otherUserId, true), true);
});

test('não atribui figurinha sem proprietário a usuário autenticado', () => {
  assert.equal(canDeleteSticker(null, ownerId, false), false);
});

test('não permite exclusão sem usuário autenticado', () => {
  assert.equal(canDeleteSticker(ownerId, null, false), false);
});
