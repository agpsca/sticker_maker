import assert from 'node:assert/strict';
import test from 'node:test';
import { safeInternalPath } from '../lib/safe-path.ts';

test('aceita somente destinos internos conhecidos', () => {
  assert.equal(safeInternalPath('/'), '/');
  assert.equal(safeInternalPath('/profile'), '/profile');
  assert.equal(safeInternalPath('/admin'), '/admin');
  assert.equal(safeInternalPath('/reset-password'), '/reset-password');
});

test('rejeita destinos externos e separadores codificados', () => {
  assert.equal(safeInternalPath('//evil.example'), '/');
  assert.equal(safeInternalPath('/\\evil.example'), '/');
  assert.equal(safeInternalPath('/%5cevil.example'), '/');
  assert.equal(safeInternalPath('/%2fevil.example'), '/');
  assert.equal(safeInternalPath('/profile?next=https://evil.example'), '/');
  assert.equal(safeInternalPath('/unknown'), '/');
  assert.equal(safeInternalPath('/profile\n'), '/');
});

test('usa o fallback permitido quando o destino é inválido', () => {
  assert.equal(safeInternalPath('/\\evil.example', '/profile'), '/profile');
});
