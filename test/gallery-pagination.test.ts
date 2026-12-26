import assert from 'node:assert/strict';
import test from 'node:test';
import { galleryRange } from '../lib/server/stickers.ts';

test('a linha extra indica a próxima página sem pular figurinhas', () => {
  assert.deepEqual(galleryRange('1'), { first: 0, probe: 24 });
  assert.deepEqual(galleryRange('2'), { first: 24, probe: 48 });
  for (const page of ['0', '-1', '1.5', '10000000', '']) assert.throws(() => galleryRange(page));
});
