import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { proxy } from '../proxy.ts';

async function withoutSupabaseConfig<T>(callback: () => Promise<T>): Promise<T> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  try {
    return await callback();
  } finally {
    if (url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = url;
    if (key === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = key;
  }
}

test('gera CSP com nonce único e sem unsafe-inline', async () => {
  const first = await withoutSupabaseConfig(() => proxy(new NextRequest('https://example.com/')));
  const second = await withoutSupabaseConfig(() => proxy(new NextRequest('https://example.com/')));
  const firstPolicy = first.headers.get('content-security-policy') || '';
  const secondPolicy = second.headers.get('content-security-policy') || '';
  assert.match(firstPolicy, /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  assert.doesNotMatch(firstPolicy, /unsafe-inline/);
  assert.notEqual(firstPolicy, secondPolicy);
});
