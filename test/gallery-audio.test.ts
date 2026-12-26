import assert from 'node:assert/strict';
import test from 'node:test';
import { toggleGalleryAudio } from '../lib/client/gallery-audio.ts';

test('ouve, pausa, retoma e troca de figurinha no mesmo player', async () => {
  const player = { src: '', paused: true, getAttribute() { return this.src; },
    async play() { this.paused = false; }, pause() { this.paused = true; } };
  const toggle = (url: string) => toggleGalleryAudio(player as unknown as HTMLAudioElement, url);
  await toggle('a'); assert.deepEqual([player.src, player.paused], ['a', false]);
  await toggle('a'); assert.equal(player.paused, true);
  await toggle('a'); assert.equal(player.paused, false);
  await toggle('b'); assert.deepEqual([player.src, player.paused], ['b', false]);
});
