import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { getClientAddress, RateLimitError } from '../lib/server/rate-limit.ts';
import { rateLimitError } from '../lib/server/http.ts';

test('usa o endereço encaminhado pela Vercel', () => {
  const request = new NextRequest('https://example.com/api/auth/login', {
    headers: { 'x-vercel-forwarded-for': '203.0.113.10, 10.0.0.1' },
  });
  assert.equal(getClientAddress(request), '203.0.113.10');
});

test('usa o endereço informado pela Cloudflare quando há cf-ray', () => {
  const request = new NextRequest('https://example.com/api/auth/login', {
    headers: {
      'cf-ray': 'abc123-IAD',
      'cf-connecting-ip': '192.0.2.9',
      'x-vercel-forwarded-for': '198.51.100.8',
    },
  });
  assert.equal(getClientAddress(request), '192.0.2.9');
});

test('prefere x-real-ip quando outros proxies não fornecem endereço', () => {
  const request = new NextRequest('https://example.com/api/auth/login', {
    headers: {
      'x-real-ip': '198.51.100.4',
      'x-forwarded-for': '203.0.113.10',
    },
  });
  assert.equal(getClientAddress(request), '198.51.100.4');
});

test('retorna 429 com Retry-After para limite excedido', async () => {
  const response = rateLimitError(new RateLimitError('Aguarde.', 42));
  assert.ok(response);
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('retry-after'), '42');
  assert.deepEqual(await response.json(), { erro: 'Aguarde.', codigo: 'RATE_LIMITED' });
});
