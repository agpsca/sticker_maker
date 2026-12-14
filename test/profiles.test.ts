import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeUsername, ProfileServiceError } from '../lib/server/profiles.ts';

test('normaliza nome de usuário para minúsculas', () => {
  assert.equal(normalizeUsername('  Agpsca  '), 'agpsca');
});

test('aceita números e sublinhado no nome de usuário', () => {
  assert.equal(normalizeUsername('agpsca_2'), 'agpsca_2');
});

test('rejeita espaços e caracteres fora do formato', () => {
  assert.throws(
    () => normalizeUsername('nome inválido'),
    (error: unknown) => error instanceof ProfileServiceError && error.code === 'INVALID_USERNAME',
  );
});

test('rejeita nome de usuário maior que vinte caracteres', () => {
  assert.throws(() => normalizeUsername('a'.repeat(21)), ProfileServiceError);
});
