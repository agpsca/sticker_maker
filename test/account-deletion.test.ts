import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanDeletedAccountMedia, hasRecentLogin } from '../lib/server/account-deletion.ts';

test('exclusão exige login recente desta sessão, inclusive após renovação do token', () => {
  assert.equal(hasRecentLogin([{ method: 'password', timestamp: 400 }], 1000), true);
  assert.equal(hasRecentLogin([{ method: 'oauth', timestamp: 990 }], 1000), true);
  assert.equal(hasRecentLogin([{ method: 'oauth', timestamp: 399 }], 1000), false);
  for (const timestamp of [399, 1001]) assert.equal(hasRecentLogin([{ method: 'password', timestamp }], 1000), false);
  assert.equal(hasRecentLogin([{ method: 'otp', timestamp: 990 }], 1000), false);
  assert.equal(hasRecentLogin(['password'], 1000), false);
});

test('worker mantém caminhos para nova tentativa até o Storage confirmar', async t => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.invalid';
  process.env.SUPABASE_SECRET_KEY = 'test-only';
  process.env.OWNER_HASH_SECRET = 'a'.repeat(64);
  let available = false;
  let acknowledgements = 0;
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.pathname.startsWith('/storage/')) {
      assert.equal(url.pathname, '/storage/v1/object/sticker-images');
      assert.deepEqual(JSON.parse(String(init?.body)), { prefixes: ['removed/sticker.webp'] });
      return Response.json(available ? [] : { message: 'Unavailable' }, { status: available ? 200 : 503 });
    }
    assert.equal(url.pathname, '/rest/v1/account_media_cleanup');
    if (init?.method === 'DELETE') {
      assert.equal(url.searchParams.get('bucket'), 'eq.sticker-images');
      assert.match(url.searchParams.get('path') ?? '', /removed\/sticker\.webp/);
      acknowledgements++;
      return new Response(null, { status: 204 });
    }
    return Response.json([{ bucket: 'sticker-images', path: 'removed/sticker.webp' }]);
  });
  await assert.rejects(cleanDeletedAccountMedia());
  assert.equal(acknowledgements, 0);
  available = true;
  await cleanDeletedAccountMedia();
  assert.equal(acknowledgements, 1);
});
